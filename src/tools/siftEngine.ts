import {
  isRateLimitMessage,
  isRetryableStatus,
  looksLikeMedia,
  MAX_BYTES,
  MIN_GAP_MS,
  parseReply,
  retryDelayMs,
  SiftFailure,
  tikwmUrl,
  TIKWM_TIMEOUT_MS,
  type SiftOptions,
  type SiftPlan,
} from './sift';
import type { FromSiftWorker, ToSiftWorker } from './sift.worker';

export type SiftEngineStatus = 'loading' | 'ready' | 'failed';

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
  const { url } = parseReply<{ url: string; video_id: string | null }>(await call({ type: 'canonical', input }));
  const payload = await fetchTikwm(url, signal);
  if (signal.aborted) throw aborted();
  return parseReply<SiftPlan>(await call({ type: 'plan', url, payload, opts }));
}

/** Unduh media dari CDN ke memori dengan progres; periksa ukuran dan tanda tangan berkas. */
export async function downloadClip(
  plan: SiftPlan,
  onProgress: (loaded: number, total: number | null) => void,
  signal: AbortSignal,
): Promise<Blob> {
  const audio = plan.format === 'mp3';
  let res: Response;
  try {
    res = await fetch(plan.media_url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch {
    throw signal.aborted ? aborted() : new SiftFailure('E_NETWORK');
  }
  if (!res.ok || !res.body) throw new SiftFailure('E_IO');
  const header = res.headers.get('content-length');
  const total = header && /^\d{1,15}$/.test(header) ? Number(header) : null;
  if (total !== null && total > MAX_BYTES) throw new SiftFailure('E_TOO_BIG');

  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  const reader = res.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) throw new SiftFailure('E_TOO_BIG');
      chunks.push(value as Uint8Array<ArrayBuffer>);
      onProgress(size, total);
    }
  } catch (err) {
    void reader.cancel().catch(() => undefined);
    if (err instanceof SiftFailure) throw err;
    throw signal.aborted ? aborted() : new SiftFailure('E_IO');
  }
  const head = new Uint8Array(Math.min(32, size));
  for (let at = 0, i = 0; at < head.length; i++) {
    const part = chunks[i].subarray(0, head.length - at);
    head.set(part, at);
    at += part.length;
  }
  if (!size || (total !== null && size !== total) || !looksLikeMedia(head, audio)) throw new SiftFailure('E_IO');
  return new Blob(chunks, { type: audio ? 'audio/mpeg' : 'video/mp4' });
}
