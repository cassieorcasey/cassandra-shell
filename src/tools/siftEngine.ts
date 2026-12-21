import { buildStoredZip, type ZipEntry } from './chop';
import {
  computeAlbumFingerprint,
  detectImageExt,
  formatPhotoMemberName,
  imageMimeType,
  isRateLimitMessage,
  isRetryableStatus,
  looksLikeMedia,
  MAX_BYTES,
  MAX_IMAGE_PIXELS,
  MAX_PHOTOS,
  MIN_GAP_MS,
  normalizePhotoIndices,
  parseReply,
  resolveOutputFilename,
  retryDelayMs,
  sha256Hex,
  SiftFailure,
  tikwmUrl,
  TIKWM_TIMEOUT_MS,
  type SiftHistoryMember,
  type SiftImageExt,
  type SiftMediaType,
  type SiftOptions,
  type SiftPlan,
} from './sift';
import type { FromSiftWorker, ToSiftWorker } from './sift.worker';

export type SiftEngineStatus = 'loading' | 'ready' | 'failed';

export interface DownloadResult {
  blob: Blob;
  filename: string;
  withAudio: boolean;
  sha256: string;
  contentSha256: string;
  members: SiftHistoryMember[];
}

interface Pending {
  resolve: (json: string) => void;
  reject: (err: SiftFailure) => void;
}

let worker: Worker | null = null;
let status: SiftEngineStatus = 'loading';
let seq = 0;
let lastCall = 0;
const subs = new Set<() => void>();
const pending = new Map<number, Pending>();

const setStatus = (s: SiftEngineStatus) => {
  status = s;
  subs.forEach((f) => f());
};

const dropPending = () => {
  pending.forEach((p) => p.reject(new SiftFailure('E_PROVIDER')));
  pending.clear();
};

function start() {
  setStatus('loading');
  const w = new Worker(new URL('./sift.worker.ts', import.meta.url), { type: 'module' });
  worker = w;
  w.onmessage = ({ data }: MessageEvent<FromSiftWorker>) => {
    if (w !== worker) return; // worker lama sesudah retry
    if (data.type === 'ready') {
      setStatus('ready');
    } else if (data.type === 'failed') {
      setStatus('failed');
      dropPending();
    } else {
      const p = pending.get(data.id);
      pending.delete(data.id);
      p?.resolve(data.json);
    }
  };
  w.onerror = () => {
    if (w !== worker) return;
    setStatus('failed');
    dropPending();
  };
  w.postMessage({ type: 'load' } satisfies ToSiftWorker);
}

export function ensureSiftEngine() {
  if (!worker) start();
}

export const subscribeSiftEngine = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

export const siftEngineStatus = () => status;

export function retrySiftEngine() {
  worker?.terminate();
  worker = null;
  dropPending();
  start();
}

function call(message: DistributiveOmit<Extract<ToSiftWorker, { id: number }>, 'id'>): Promise<string> {
  ensureSiftEngine();
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker!.postMessage({ ...message, id } as ToSiftWorker);
  });
}

type DistributiveOmit<T, K extends keyof never> = T extends unknown ? Omit<T, K> : never;

const aborted = () => new SiftFailure('E_CANCELLED');

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(aborted());
    const t = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(t);
      reject(aborted());
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/** Satu permintaan TikWM: jeda antarpermintaan, timeout 60 dtk, ulang 1 dtk lalu 3 dtk. */
async function fetchTikwm(url: string, signal: AbortSignal): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const wait = lastCall + MIN_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait, signal);
    lastCall = Date.now();

    const timeout = new AbortController();
    const timer = window.setTimeout(() => timeout.abort(), TIKWM_TIMEOUT_MS);
    const onAbort = () => timeout.abort();
    signal.addEventListener('abort', onAbort, { once: true });
    let failure: SiftFailure | null = null;
    try {
      const res = await fetch(tikwmUrl(url), { signal: timeout.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (res.ok) {
        const text = await res.text();
        let limited = false;
        try {
          const body = JSON.parse(text) as { code?: number; msg?: unknown };
          limited = body.code !== 0 && isRateLimitMessage(body.msg);
        } catch {
          /* balasan non-JSON dinilai oleh inti Python */
        }
        if (!limited) return text;
        failure = new SiftFailure('E_RATE');
      } else {
        failure = new SiftFailure(isRetryableStatus(res.status) ? 'E_RATE' : 'E_PROVIDER');
        if (!isRetryableStatus(res.status)) throw failure;
      }
    } catch (err) {
      if (err instanceof SiftFailure && err.code !== 'E_RATE') throw err;
      if (signal.aborted) throw aborted();
      failure ??= new SiftFailure('E_NETWORK');
    } finally {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
    }
    const delay = retryDelayMs(attempt);
    if (delay === null) throw failure;
    await sleep(delay, signal);
  }
}

export async function resolveClip(input: string, opts: SiftOptions, signal: AbortSignal): Promise<SiftPlan> {
  const { url } = parseReply<{ url: string; video_id: string | null; media_type: SiftMediaType | null }>(
    await call({ type: 'canonical', input }),
  );
  const payload = await fetchTikwm(url, signal);
  if (signal.aborted) throw aborted();
  return parseReply<SiftPlan>(await call({ type: 'plan', url, payload, opts }));
}

function readHead(chunks: Uint8Array<ArrayBuffer>[], length = 32): Uint8Array {
  let needed = length;
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  needed = Math.min(length, total);
  const head = new Uint8Array(needed);
  for (let at = 0, i = 0; at < head.length; i++) {
    const part = chunks[i].subarray(0, head.length - at);
    head.set(part, at);
    at += part.length;
  }
  return head;
}

function concatBytes(chunks: Uint8Array<ArrayBuffer>[], size: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

async function fetchStream(
  url: string,
  maxBytes: number,
  onChunk: (loaded: number, total: number | null) => void,
  signal: AbortSignal,
): Promise<{ chunks: Uint8Array<ArrayBuffer>[]; size: number; total: number | null }> {
  let res: Response;
  try {
    res = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch {
    throw signal.aborted ? aborted() : new SiftFailure('E_NETWORK');
  }
  if (!res.ok || !res.body) throw new SiftFailure('E_IO');
  const header = res.headers.get('content-length');
  const total = header && /^\d{1,15}$/.test(header) ? Number(header) : null;
  if (total !== null && total > maxBytes) throw new SiftFailure('E_TOO_BIG');

  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  const reader = res.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new SiftFailure('E_TOO_BIG');
      chunks.push(value as Uint8Array<ArrayBuffer>);
      onChunk(size, total);
    }
  } catch (err) {
    void reader.cancel().catch(() => undefined);
    if (err instanceof SiftFailure) throw err;
    throw signal.aborted ? aborted() : new SiftFailure('E_IO');
  }
  if (!size || (total !== null && size !== total)) throw new SiftFailure('E_IO');
  return { chunks, size, total };
}

async function verifyImageBytes(bytes: Uint8Array<ArrayBuffer>, ext: SiftImageExt): Promise<void> {
  if (typeof createImageBitmap !== 'function') return;
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(new Blob([bytes], { type: imageMimeType(ext) }));
    if (bitmap.width <= 0 || bitmap.height <= 0 || bitmap.width * bitmap.height > MAX_IMAGE_PIXELS) {
      throw new SiftFailure('E_IO');
    }
  } catch (err) {
    if (err instanceof SiftFailure) throw err;
    throw new SiftFailure('E_IO');
  } finally {
    bitmap?.close();
  }
}

async function downloadAlbum(
  plan: SiftPlan,
  onProgress: (loaded: number, total: number | null) => void,
  signal: AbortSignal,
  selectedIndices?: readonly number[],
): Promise<DownloadResult> {
  if (!plan.photos.length || plan.photos.length > MAX_PHOTOS) throw new SiftFailure('E_IO');
  const chosenIndices = selectedIndices ? normalizePhotoIndices(selectedIndices, plan.photos.length) : plan.photos.map((p) => p.index);
  if (!chosenIndices.length) throw new SiftFailure('E_SELECTION');
  const chosenSet = new Set(chosenIndices);
  const chosenPhotos = plan.photos.filter((p) => chosenSet.has(p.index));
  if (!chosenPhotos.length) throw new SiftFailure('E_SELECTION');

  const entries: ZipEntry[] = [];
  const members: SiftHistoryMember[] = [];
  let remaining = MAX_BYTES;
  let doneBytes = 0;
  let firstExt: SiftImageExt | null = null;
  let firstBytes: Uint8Array<ArrayBuffer> | null = null;
  let firstHash = '';

  for (const photo of chosenPhotos) {
    const stream = await fetchStream(photo.url, remaining, (loaded) => onProgress(doneBytes + loaded, null), signal);
    const head = readHead(stream.chunks, 16);
    const ext = detectImageExt(head);
    if (!ext) throw new SiftFailure('E_IO');
    const bytes = concatBytes(stream.chunks, stream.size);
    await verifyImageBytes(bytes, ext);
    const hash = await sha256Hex(bytes);
    const name = formatPhotoMemberName(photo.index, ext);
    if (!firstExt) {
      firstExt = ext;
      firstBytes = bytes;
      firstHash = hash;
    }
    entries.push({ name, data: bytes });
    members.push({ name, role: 'photo', bytes: stream.size, sha256: hash });
    doneBytes += stream.size;
    remaining -= stream.size;
  }

  if (plan.with_audio && plan.audio_url) {
    const stream = await fetchStream(plan.audio_url, remaining, (loaded) => onProgress(doneBytes + loaded, null), signal);
    const head = readHead(stream.chunks, 32);
    if (!looksLikeMedia(head, true)) throw new SiftFailure('E_IO');
    const bytes = concatBytes(stream.chunks, stream.size);
    const hash = await sha256Hex(bytes);
    entries.push({ name: 'audio.mp3', data: bytes });
    members.push({ name: 'audio.mp3', role: 'audio', bytes: stream.size, sha256: hash });
    doneBytes += stream.size;
  }

  if (chosenPhotos.length === 1 && !plan.with_audio && firstExt && firstBytes) {
    const filename = resolveOutputFilename(plan, firstExt, chosenIndices);
    return {
      blob: new Blob([firstBytes], { type: imageMimeType(firstExt) }),
      filename,
      withAudio: false,
      sha256: firstHash,
      contentSha256: firstHash,
      members,
    };
  }

  const contentSha256 = await computeAlbumFingerprint(members);
  const zipBytes = buildStoredZip(entries);
  const zipHash = await sha256Hex(zipBytes);
  return {
    blob: new Blob([zipBytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' }),
    filename: plan.filename,
    withAudio: plan.with_audio,
    sha256: zipHash,
    contentSha256,
    members: [...members, { name: plan.filename, role: 'archive', bytes: zipBytes.byteLength, sha256: zipHash }],
  };
}

/** Unduh media (video/audio/album foto atau foto pilihan) dari CDN ke memori dengan progres; periksa ukuran, tanda tangan berkas, dan SHA-256. */
export async function downloadClip(
  plan: SiftPlan,
  onProgress: (loaded: number, total: number | null) => void,
  signal: AbortSignal,
  selectedIndices?: readonly number[],
): Promise<DownloadResult> {
  if (plan.format === 'photo') return downloadAlbum(plan, onProgress, signal, selectedIndices);

  const audio = plan.format === 'mp3';
  const { chunks, size } = await fetchStream(plan.media_url, MAX_BYTES, onProgress, signal);
  const head = readHead(chunks, 32);
  if (!looksLikeMedia(head, audio)) throw new SiftFailure('E_IO');
  const bytes = concatBytes(chunks, size);
  const hash = await sha256Hex(bytes);
  return {
    blob: new Blob([bytes], { type: audio ? 'audio/mpeg' : 'video/mp4' }),
    filename: plan.filename,
    withAudio: false,
    sha256: hash,
    contentSha256: hash,
    members: [{ name: plan.filename, role: audio ? 'audio' : 'video', bytes: size, sha256: hash }],
  };
}

export async function verifyBlobSha256(blob: Blob, expectedSha256: string): Promise<boolean> {
  const actual = await sha256Hex(await blob.arrayBuffer());
  return actual === expectedSha256.toLowerCase();
}
