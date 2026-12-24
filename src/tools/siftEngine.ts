import type { HomeLang } from '../lib/homeCopy';
import { buildStoredZip, type ZipEntry } from './chop';
import {
  candidateIdFromHash,
  compareFidelityInspections,
  COMPARISON_MAX_CANDIDATES,
  COMPARISON_TTL_MS,
  computeAlbumFingerprint,
  detectImageExt,
  explainFidelityChoice,
  formatPhotoMemberName,
  imageMimeType,
  inspectMp4,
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
  RESUME_MAX_ATTEMPTS,
  retryDelayMs,
  selectComparisonCandidate,
  sha256Hex,
  SiftFailure,
  strongEtag,
  tikwmUrl,
  TIKWM_TIMEOUT_MS,
  validContentRange,
  type SiftAvSync,
  type SiftCandidate,
  type SiftCandidateAlias,
  type SiftCandidateRow,
  type SiftComparisonCandidate,
  type SiftComparisonSession,
  type SiftFidelityInspection,
  type SiftFidelityReport,
  type SiftFrameIntegrity,
  type SiftHistoryMember,
  type SiftImageExt,
  type SiftIntegrityStatus,
  type SiftMediaType,
  type SiftOptions,
  type SiftOriginalStatus,
  type SiftPlan,
  type SiftQualityStatus,
  type SiftScanStatus,
  type SiftSelectionMode,
  type SiftTimeline,
  type SiftTransferStats,
  type SiftWarning,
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
  selectedVariant?: SiftPlan['variant'];
  qualityStatus?: SiftQualityStatus;
  integrityStatus?: SiftIntegrityStatus;
  fidelityScanStatus?: SiftScanStatus;
  originalStatus?: SiftOriginalStatus;
  selectionMode?: SiftSelectionMode;
  selectedCandidateId?: string;
  recommendedCandidateId?: string;
  aliases?: SiftCandidateAlias[];
  avSync?: SiftAvSync;
  frameIntegrity?: SiftFrameIntegrity;
  timeline?: SiftTimeline;
  transfer?: SiftTransferStats;
  warnings?: SiftWarning[];
  fidelity?: SiftFidelityReport;
}

export interface ComparisonSessionHandle {
  session: SiftComparisonSession;
  plan: SiftPlan;
  blobs: Map<string, Blob>;
  rows: SiftCandidateRow[];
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

function emptyTransfer(resumeEnabled: boolean): SiftTransferStats {
  return {
    resume_enabled: resumeEnabled,
    resumed: false,
    bytes_resumed: 0,
    network_bytes: 0,
    range_attempts: 0,
    restart_count: 0,
  };
}

/**
 * Unduhan MP4 dengan resume HTTP Range/ETag opsional (Basalt 1.5.0).
 * Hanya menyambung byte jika server mengembalikan strong ETag, HTTP 206,
 * `Content-Range` tepat, `Content-Encoding: identity`, dan `Content-Length` cocok.
 */
async function fetchResumableStream(
  url: string,
  maxBytes: number,
  resumeEnabled: boolean,
  onChunk: (loaded: number, total: number | null) => void,
  signal: AbortSignal,
): Promise<{ chunks: Uint8Array<ArrayBuffer>[]; size: number; total: number | null; transfer: SiftTransferStats }> {
  const transfer = emptyTransfer(resumeEnabled);
  let chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  let total: number | null = null;
  let etag: string | null = null;
  let rangeAttempts = 0;

  for (;;) {
    const canRange = resumeEnabled && size > 0 && total !== null && size < total && strongEtag(etag) && rangeAttempts < RESUME_MAX_ATTEMPTS;
    const headers: HeadersInit = canRange ? { Range: `bytes=${size}-${total! - 1}`, 'If-Range': etag! } : {};
    if (canRange) {
      rangeAttempts += 1;
      transfer.range_attempts += 1;
    }

    let res: Response;
    try {
      res = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers });
    } catch {
      throw signal.aborted ? aborted() : new SiftFailure('E_NETWORK');
    }
    if (!res.ok || !res.body) throw new SiftFailure('E_IO');

    const resEtag = res.headers.get('etag');
    const encoding = res.headers.get('content-encoding');
    const lengthHeader = res.headers.get('content-length');
    const contentRange = res.headers.get('content-range');

    if (canRange) {
      if (validContentRange(res.status, contentRange, resEtag, etag!, size, total!, encoding, lengthHeader)) {
        transfer.resumed = true;
        transfer.bytes_resumed = Math.max(transfer.bytes_resumed, size);
      } else {
        // Fallback aman: mulai ulang dari byte 0 jika 200 atau balasan 206 tidak valid.
        chunks = [];
        size = 0;
        transfer.restart_count += 1;
        const freshTotal = lengthHeader && /^\d{1,15}$/.test(lengthHeader) ? Number(lengthHeader) : null;
        if (freshTotal !== null && freshTotal > maxBytes) throw new SiftFailure('E_TOO_BIG');
        total = freshTotal;
        etag = strongEtag(resEtag) ? resEtag : null;
      }
    } else {
      const freshTotal = lengthHeader && /^\d{1,15}$/.test(lengthHeader) ? Number(lengthHeader) : null;
      if (freshTotal !== null && freshTotal > maxBytes) throw new SiftFailure('E_TOO_BIG');
      total = freshTotal;
      etag = strongEtag(resEtag) ? resEtag : null;
    }

    const reader = res.body.getReader();
    let interrupted = false;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        transfer.network_bytes += value.byteLength;
        if (size > maxBytes) throw new SiftFailure('E_TOO_BIG');
        chunks.push(value as Uint8Array<ArrayBuffer>);
        onChunk(size, total);
      }
    } catch (err) {
      void reader.cancel().catch(() => undefined);
      if (err instanceof SiftFailure) throw err;
      if (signal.aborted) throw aborted();
      interrupted = true;
    }

    if (!interrupted && size > 0 && (total === null || size === total)) {
      return { chunks, size, total, transfer };
    }
    const canRetry =
      resumeEnabled &&
      size > 0 &&
      total !== null &&
      size < total &&
      strongEtag(etag) &&
      rangeAttempts < RESUME_MAX_ATTEMPTS;
    if (!canRetry) throw new SiftFailure('E_IO');
  }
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

function collectFidelityWarnings(
  winner: SiftFidelityInspection,
  others: readonly SiftFidelityInspection[],
  durationHint: number | null,
  hasPartial: boolean,
): SiftWarning[] {
  const warnings: SiftWarning[] = [...winner.warnings];
  const add = (w: SiftWarning) => {
    if (!warnings.includes(w)) warnings.push(w);
  };
  if (hasPartial) add('FIDELITY_PARTIAL');
  const wv = winner.video;
  const winnerArea = wv.width * wv.height;
  const winnerFps = wv.fps ?? 0;
  if (
    others.some(
      (ins) =>
        ins.video.width * ins.video.height < winnerArea &&
        ins.video.fps !== null &&
        winnerFps > 0 &&
        ins.video.fps > winnerFps,
    )
  ) {
    add('RESOLUTION_FPS_TRADEOFF');
  }
  if (
    durationHint !== null &&
    durationHint > 0 &&
    winner.containerDurationS !== null &&
    Math.abs(winner.containerDurationS - durationHint) > Math.max(1, durationHint * 0.02)
  ) {
    add('DURATION_MISMATCH');
  }
  return warnings;
}

/**
 * Source Fidelity Engine (Basalt 1.5.0): mengunduh dengan resume opsional, menginspeksi
 * kontainer MP4 murni (+ timeline & AV alignment), memeringkatkan seluruh kandidat TikWM
 * tanpa watermark, menyusun peringatan kualitas, lalu memverifikasi ulang SHA-256 Blob hasil.
 */
export async function downloadSourceFidelity(
  plan: SiftPlan,
  onProgress: (loaded: number, total: number | null) => void,
  signal: AbortSignal,
  lang: HomeLang = 'en',
  resumeEnabled = true,
): Promise<DownloadResult> {
  const rawCandidates: SiftCandidate[] =
    plan.candidates && plan.candidates.length > 0
      ? plan.candidates
      : [{ kind: plan.variant === 'mp4_hd' ? 'mp4_hd' : 'mp4_nowm', url: plan.media_url, size: plan.size }];
  const candidates = rawCandidates.filter((c) => c.kind === 'mp4_hd' || c.kind === 'mp4_nowm');
  if (candidates.length === 0) throw new SiftFailure('E_QUALITY');

  interface Evaluated {
    candidate: SiftCandidate;
    bytes: Uint8Array<ArrayBuffer>;
    inspection: SiftFidelityInspection;
    transfer: SiftTransferStats;
    row: SiftCandidateRow;
  }

  const inspectionsByHash = new Map<string, SiftFidelityInspection>();
  const rows: SiftCandidateRow[] = [];
  const evaluated: Evaluated[] = [];
  let failures = 0;
  let lastError: SiftFailure | null = null;

  for (const candidate of candidates) {
    if (signal.aborted) throw aborted();
    try {
      const { chunks, size, transfer } = await fetchResumableStream(candidate.url, MAX_BYTES, resumeEnabled, onProgress, signal);
      const head = readHead(chunks, 32);
      if (!looksLikeMedia(head, false)) throw new SiftFailure('E_IO');
      const bytes = concatBytes(chunks, size);
      const sha256 = await sha256Hex(bytes);
      let inspection = inspectionsByHash.get(sha256);
      if (!inspection) {
        inspection = inspectMp4(bytes, sha256);
        inspectionsByHash.set(sha256, inspection);
      }
      const v = inspection.video;
      const row: SiftCandidateRow = {
        variant: candidate.kind,
        status: 'evaluated',
        width: v.width,
        height: v.height,
        fps: v.fps,
        codec: v.codec,
        bitrate_bps: v.bitrateBps,
        cadence: v.cadence,
        scan: v.scanStatus,
        audio: inspection.audioStatus,
        warnings: [...inspection.warnings],
      };
      rows.push(row);
      evaluated.push({ candidate, bytes, inspection, transfer, row });
    } catch (err) {
      if (signal.aborted || (err instanceof SiftFailure && err.code === 'E_CANCELLED')) {
        throw aborted();
      }
      failures += 1;
      const failure = err instanceof SiftFailure ? err : new SiftFailure('E_QUALITY');
      lastError = failure;
      rows.push({
        variant: candidate.kind,
        status: 'excluded',
        error: failure.code,
      });
    }
  }

  if (evaluated.length === 0) {
    throw lastError ?? new SiftFailure('E_QUALITY');
  }

  let best = evaluated[0];
  for (let i = 1; i < evaluated.length; i++) {
    if (compareFidelityInspections(evaluated[i].inspection, best.inspection) > 0) {
      best = evaluated[i];
    }
  }
  best.row.status = 'selected';

  const winner = best.inspection;
  const wv = winner.video;
  const hasPartial = failures > 0 || evaluated.some((ev) => ev.inspection.video.scanStatus !== 'complete');
  const warnings = collectFidelityWarnings(
    winner,
    evaluated.filter((ev) => ev !== best).map((ev) => ev.inspection),
    plan.duration_s,
    hasPartial,
  );

  const blob = new Blob([best.bytes], { type: 'video/mp4' });
  const ok = await verifyBlobSha256(blob, winner.sha256);
  if (!ok) throw new SiftFailure('E_INTEGRITY');

  const fidelity: SiftFidelityReport = {
    policy_version: 1,
    scan_completed: winner.scanCompleted,
    source_sha256: winner.sha256,
    output_sha256: winner.sha256,
    video: wv,
    audio_streams: winner.audioStreams,
    audio_status: winner.audioStatus,
    container_duration_s: winner.containerDurationS,
    selection_reason: explainFidelityChoice(winner, rows, lang),
    candidates: rows,
  };

  return {
    blob,
    filename: plan.filename,
    withAudio: false,
    sha256: winner.sha256,
    contentSha256: winner.sha256,
    members: [{ name: plan.filename, role: 'video', bytes: best.bytes.byteLength, sha256: winner.sha256 }],
    selectedVariant: best.candidate.kind,
    qualityStatus: hasPartial ? 'partial' : 'verified',
    integrityStatus: 'source_verified',
    fidelityScanStatus: wv.scanStatus,
    originalStatus: 'not_checked',
    selectionMode: 'auto',
    avSync: winner.avSync,
    frameIntegrity: { status: 'not_run' },
    timeline: winner.timeline,
    transfer: best.transfer,
    warnings,
    fidelity,
  };
}

/**
 * Manual Advanced Quality Comparison (Basalt 1.5.0): mengunduh & menginspeksi kandidat
 * MP4 unik tanpa watermark, menggabungkan URL / SHA-256 identik sebagai `aliases`,
 * menyimpan Blob di memori sesi (TTL 30 mnt), dan merekomendasikan sumber terbaik.
 */
export async function buildComparisonSession(
  plan: SiftPlan,
  onProgress: (loaded: number, total: number | null) => void,
  signal: AbortSignal,
  opts: SiftOptions,
  lang: HomeLang = 'en',
): Promise<ComparisonSessionHandle> {
  if (plan.format !== 'mp4') throw new SiftFailure('E_FORMAT');
  const rawCandidates: SiftCandidate[] =
    plan.candidates && plan.candidates.length > 0
      ? plan.candidates
      : [{ kind: plan.variant === 'mp4_hd' ? 'mp4_hd' : 'mp4_nowm', url: plan.media_url, size: plan.size }];
  const watermarkFree = rawCandidates.filter((c) => c.kind === 'mp4_hd' || c.kind === 'mp4_nowm');
  if (watermarkFree.length === 0) throw new SiftFailure('E_QUALITY');

  const resumeEnabled = opts.resume ?? true;
  const seenUrls = new Map<string, SiftComparisonCandidate | null>();
  const uniqueByHash = new Map<string, SiftComparisonCandidate>();
  const blobs = new Map<string, Blob>();
  const candidates: SiftComparisonCandidate[] = [];
  const rows: SiftCandidateRow[] = [];
  let failures = 0;
  let lastError: SiftFailure | null = null;

  for (const cand of watermarkFree) {
    if (signal.aborted) throw aborted();
    const alias: SiftCandidateAlias = { provider: 'tikwm', variant: cand.kind };
    if (seenUrls.has(cand.url)) {
      const existing = seenUrls.get(cand.url);
      if (existing && !existing.aliases.some((a) => a.variant === alias.variant)) {
        existing.aliases.push(alias);
      }
      continue;
    }
    if (uniqueByHash.size >= COMPARISON_MAX_CANDIDATES) {
      failures += 1;
      rows.push({ variant: cand.kind, status: 'excluded', error: 'E_BUSY' });
      candidates.push({
        candidate_id: `skip-${candidates.length + 1}`,
        variant: cand.kind,
        aliases: [alias],
        selectable: false,
        recommended: false,
        bytes: 0,
        sha256: '',
        warnings: [],
        error: 'E_BUSY',
      });
      continue;
    }
    seenUrls.set(cand.url, null);
    try {
      const { chunks, size, transfer } = await fetchResumableStream(cand.url, MAX_BYTES, resumeEnabled, onProgress, signal);
      const head = readHead(chunks, 32);
      if (!looksLikeMedia(head, false)) throw new SiftFailure('E_IO');
      const bytes = concatBytes(chunks, size);
      const sha256 = await sha256Hex(bytes);
      const existingByHash = uniqueByHash.get(sha256);
      if (existingByHash) {
        if (!existingByHash.aliases.some((a) => a.variant === alias.variant)) {
          existingByHash.aliases.push(alias);
        }
        seenUrls.set(cand.url, existingByHash);
        continue;
      }
      const inspection = inspectMp4(bytes, sha256);
      const cid = candidateIdFromHash(sha256);
      const entry: SiftComparisonCandidate = {
        candidate_id: cid,
        variant: cand.kind,
        aliases: [alias],
        selectable: true,
        recommended: false,
        bytes: bytes.byteLength,
        sha256,
        inspection,
        av_sync: inspection.avSync,
        frame_integrity: { status: 'not_run' },
        timeline: inspection.timeline,
        transfer,
        warnings: [...inspection.warnings],
      };
      uniqueByHash.set(sha256, entry);
      seenUrls.set(cand.url, entry);
      blobs.set(cid, new Blob([bytes], { type: 'video/mp4' }));
      candidates.push(entry);
      const v = inspection.video;
      rows.push({
        variant: cand.kind,
        status: 'evaluated',
        width: v.width,
        height: v.height,
        fps: v.fps,
        codec: v.codec,
        bitrate_bps: v.bitrateBps,
        cadence: v.cadence,
        scan: v.scanStatus,
        audio: inspection.audioStatus,
        warnings: [...inspection.warnings],
      });
    } catch (err) {
      if (signal.aborted || (err instanceof SiftFailure && err.code === 'E_CANCELLED')) throw aborted();
      failures += 1;
      const failure = err instanceof SiftFailure ? err : new SiftFailure('E_QUALITY');
      lastError = failure;
      rows.push({ variant: cand.kind, status: 'excluded', error: failure.code });
      candidates.push({
        candidate_id: `fail-${candidates.length + 1}`,
        variant: cand.kind,
        aliases: [alias],
        selectable: false,
        recommended: false,
        bytes: 0,
        sha256: '',
        warnings: [],
        error: failure.code,
      });
    }
  }

  const valid = candidates.filter((c) => c.selectable && c.inspection);
  if (valid.length === 0) throw lastError ?? new SiftFailure('E_QUALITY');

  let best = valid[0];
  for (let i = 1; i < valid.length; i++) {
    if (compareFidelityInspections(valid[i].inspection!, best.inspection!) > 0) {
      best = valid[i];
    }
  }
  best.recommended = true;
  const bestRow = rows.find((r) => r.status === 'evaluated' && r.variant === best.variant);
  if (bestRow) bestRow.status = 'selected';

  const hasPartial = failures > 0 || valid.some((c) => c.inspection!.video.scanStatus !== 'complete');
  const warnings = collectFidelityWarnings(
    best.inspection!,
    valid.filter((c) => c !== best).map((c) => c.inspection!),
    plan.duration_s,
    hasPartial,
  );
  const now = Date.now();
  const idBytes = new Uint8Array(12);
  crypto.getRandomValues(idBytes);
  const comparisonId = Array.from(idBytes, (b) => b.toString(16).padStart(2, '0')).join('');

  const session: SiftComparisonSession = {
    comparison_id: comparisonId,
    video_id: plan.video_id,
    canonical_url: plan.canonical_url,
    created_at: now,
    expires_at: now + COMPARISON_TTL_MS,
    quality_status: hasPartial ? 'partial' : 'verified',
    recommended_id: best.candidate_id,
    recommendation_reason: explainFidelityChoice(best.inspection!, rows, lang),
    warnings,
    candidates,
  };
  return { session, plan, blobs, rows };
}

/**
 * Terbitkan pilihan manual dari sesi comparison tanpa permintaan jaringan tambahan.
 * Memeriksa TTL sesi (`E_COMPARISON_STALE`) dan memverifikasi ulang SHA-256 Blob (`E_INTEGRITY`).
 */
export async function finalizeComparisonSelection(
  handle: ComparisonSessionHandle,
  candidateId: string,
  lang: HomeLang = 'en',
  now: number = Date.now(),
): Promise<DownloadResult> {
  const chosen = selectComparisonCandidate(handle.session, candidateId, now);
  const blob = handle.blobs.get(chosen.candidate_id);
  const ins = chosen.inspection;
  if (!blob || !ins) throw new SiftFailure('E_COMPARISON_STALE');
  const ok = await verifyBlobSha256(blob, chosen.sha256);
  if (!ok) throw new SiftFailure('E_INTEGRITY');

  const updatedRows = handle.rows.map((r) =>
    r.status === 'excluded'
      ? r
      : {
          ...r,
          status: r.variant === chosen.variant ? ('selected' as const) : ('evaluated' as const),
        },
  );
  const reason = lang === 'id' ? 'Pilihan manual dari kandidat terinspeksi.' : 'Manual selection from inspected candidates.';
  const fidelity: SiftFidelityReport = {
    policy_version: 1,
    scan_completed: ins.scanCompleted,
    source_sha256: chosen.sha256,
    output_sha256: chosen.sha256,
    video: ins.video,
    audio_streams: ins.audioStreams,
    audio_status: ins.audioStatus,
    container_duration_s: ins.containerDurationS,
    selection_reason: reason,
    candidates: updatedRows,
  };

  return {
    blob,
    filename: handle.plan.filename,
    withAudio: false,
    sha256: chosen.sha256,
    contentSha256: chosen.sha256,
    members: [{ name: handle.plan.filename, role: 'video', bytes: blob.size, sha256: chosen.sha256 }],
    selectedVariant: chosen.variant,
    qualityStatus: handle.session.quality_status,
    integrityStatus: 'source_verified',
    fidelityScanStatus: ins.video.scanStatus,
    originalStatus: 'not_checked',
    selectionMode: 'manual',
    selectedCandidateId: chosen.candidate_id,
    recommendedCandidateId: handle.session.recommended_id,
    aliases: chosen.aliases,
    avSync: ins.avSync,
    frameIntegrity: { status: 'not_run' },
    timeline: ins.timeline,
    transfer: chosen.transfer,
    warnings: [...handle.session.warnings],
    fidelity,
  };
}

/** Unduh media (video/audio/album foto atau foto pilihan) dari CDN ke memori dengan progres; periksa ukuran, tanda tangan berkas, dan SHA-256. */
export async function downloadClip(
  plan: SiftPlan,
  onProgress: (loaded: number, total: number | null) => void,
  signal: AbortSignal,
  selectedIndices?: readonly number[],
  resumeEnabled = true,
): Promise<DownloadResult> {
  if (plan.format === 'photo') return downloadAlbum(plan, onProgress, signal, selectedIndices);

  const audio = plan.format === 'mp3';
  const fetched = audio
    ? { ...(await fetchStream(plan.media_url, MAX_BYTES, onProgress, signal)), transfer: emptyTransfer(false) }
    : await fetchResumableStream(plan.media_url, MAX_BYTES, resumeEnabled, onProgress, signal);
  const head = readHead(fetched.chunks, 32);
  if (!looksLikeMedia(head, audio)) throw new SiftFailure('E_IO');
  const bytes = concatBytes(fetched.chunks, fetched.size);
  const hash = await sha256Hex(bytes);
  return {
    blob: new Blob([bytes], { type: audio ? 'audio/mpeg' : 'video/mp4' }),
    filename: plan.filename,
    withAudio: false,
    sha256: hash,
    contentSha256: hash,
    members: [{ name: plan.filename, role: audio ? 'audio' : 'video', bytes: fetched.size, sha256: hash }],
    transfer: fetched.transfer,
  };
}

export async function verifyBlobSha256(blob: Blob, expectedSha256: string): Promise<boolean> {
  const actual = await sha256Hex(await blob.arrayBuffer());
  return actual === expectedSha256.toLowerCase();
}
