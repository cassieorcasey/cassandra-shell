import type { KeyResult, Options } from './localkey';
import type { FromWorker, ToWorker } from './localkey.worker';

export type EngineStatus = 'loading' | 'ready' | 'failed';

let worker: Worker | null = null;
let status: EngineStatus = 'loading';
let seq = 0;
let planInFlightId: number | null = null;
let queuedPlan: { opts: Options; resolve: (r: KeyResult | null) => void } | null = null;
const subs = new Set<() => void>();
const pending = new Map<number, (r: KeyResult | null) => void>();

const setStatus = (s: EngineStatus) => {
  status = s;
  subs.forEach((f) => f());
};
const dropPending = () => {
  planInFlightId = null;
  if (queuedPlan) {
    const { resolve } = queuedPlan;
    queuedPlan = null;
    resolve(null);
  }
  pending.forEach((resolve) => resolve(null));
  pending.clear();
};

function flushQueuedPlan() {
  if (planInFlightId !== null || !queuedPlan || !worker) return;
  const next = queuedPlan;
  queuedPlan = null;
  const id = ++seq;
  planInFlightId = id;
  pending.set(id, next.resolve);
  worker.postMessage({ type: 'plan', id, opts: next.opts } satisfies ToWorker);
}

function start() {
  setStatus('loading');
  const w = new Worker(new URL('./localkey.worker.ts', import.meta.url), { type: 'module' });
  worker = w;
  w.onmessage = ({ data }: MessageEvent<FromWorker>) => {
    if (w !== worker) return; // worker lama sesudah retry
    if (data.type === 'ready') setStatus('ready');
    else if (data.type === 'failed') {
      setStatus('failed');
      dropPending();
    } else {
      const resolve = pending.get(data.id);
      pending.delete(data.id);
      if (data.id === planInFlightId) {
        planInFlightId = null;
        flushQueuedPlan();
      }
      resolve?.(data.type === 'result' ? data.result : null);
    }
  };
  w.onerror = () => {
    if (w !== worker) return;
    setStatus('failed');
    dropPending();
  };
  w.postMessage({ type: 'load' } satisfies ToWorker);
}

export function ensureEngine() {
  if (!worker) start();
}

export const subscribeEngine = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
export const engineStatus = () => status;

export function planKey(opts: Options): Promise<KeyResult | null> {
  ensureEngine();
  if (planInFlightId !== null) {
    if (queuedPlan) queuedPlan.resolve(null);
    return new Promise((resolve) => {
      queuedPlan = { opts, resolve };
    });
  }
  const id = ++seq;
  planInFlightId = id;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    worker!.postMessage({ type: 'plan', id, opts } satisfies ToWorker);
  });
}

export function generateKey(opts: Options): Promise<KeyResult | null> {
  ensureEngine();
  const id = ++seq;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    worker!.postMessage({ type: 'gen', id, opts } satisfies ToWorker);
  });
}

export function retryEngine() {
  worker?.terminate();
  worker = null;
  dropPending();
  start();
}
