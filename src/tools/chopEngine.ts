import type { ChopMode, ChopOutputFormat } from './chop';
import type { ChopWorkerFile, ChopWorkerOptions, FromChopWorker, ToChopWorker } from './chop.worker';

export type ChopEngineStatus = 'loading' | 'ready' | 'failed';

export type ChopFileEvent =
  | {
      kind: 'done';
      fileId: string;
      sourceName: string;
      outputName: string;
      formatId: ChopOutputFormat;
      inputBytes: number;
      outputBytes: number;
      width: number;
      height: number;
      selectedMode: ChopMode;
      bytes: Uint8Array;
    }
  | {
      kind: 'skipped';
      fileId: string;
      sourceName: string;
      reason: string;
    }
  | {
      kind: 'error';
      fileId: string;
      sourceName: string;
      message: string;
    };

interface ActiveJob {
  onFile: (event: ChopFileEvent) => void;
  resolve: (completed: boolean) => void;
}

const DEFAULT_FORMATS: readonly ChopOutputFormat[] = ['webp', 'jpeg', 'png'];

let worker: Worker | null = null;
let status: ChopEngineStatus = 'loading';
let availableFormats: readonly ChopOutputFormat[] = DEFAULT_FORMATS;
let seq = 0;
const subs = new Set<() => void>();
const jobs = new Map<number, ActiveJob>();

const setStatus = (s: ChopEngineStatus) => {
  status = s;
  subs.forEach((f) => f());
};

const dropJobs = () => {
  jobs.forEach((job) => job.resolve(false));
  jobs.clear();
};

function start() {
  availableFormats = DEFAULT_FORMATS;
  setStatus('loading');
  const w = new Worker(new URL('./chop.worker.ts', import.meta.url), { type: 'module' });
  worker = w;
  w.onmessage = ({ data }: MessageEvent<FromChopWorker>) => {
    if (w !== worker) return; // worker lama sesudah retry
    if (data.type === 'ready') {
      availableFormats = data.availableFormats;
      setStatus('ready');
      return;
    }
    if (data.type === 'failed') {
      setStatus('failed');
      dropJobs();
      return;
    }
    const job = jobs.get(data.jobId);
    if (!job) return;
    if (data.type === 'file-done') {
      job.onFile({
        kind: 'done',
        fileId: data.fileId,
        sourceName: data.sourceName,
        outputName: data.outputName,
        formatId: data.formatId,
        inputBytes: data.inputBytes,
        outputBytes: data.outputBytes,
        width: data.width,
        height: data.height,
        selectedMode: data.selectedMode,
        bytes: new Uint8Array(data.bytes),
      });
    } else if (data.type === 'file-skipped') {
      job.onFile({
        kind: 'skipped',
        fileId: data.fileId,
        sourceName: data.sourceName,
        reason: data.reason,
      });
    } else if (data.type === 'file-error') {
      job.onFile({
        kind: 'error',
        fileId: data.fileId,
        sourceName: data.sourceName,
        message: data.message,
      });
    } else if (data.type === 'done') {
      jobs.delete(data.jobId);
      job.resolve(true);
    }
  };
  w.onerror = () => {
    if (w !== worker) return;
    setStatus('failed');
    dropJobs();
  };
  w.postMessage({ type: 'load' } satisfies ToChopWorker);
}

export function ensureChopEngine() {
  if (!worker) start();
}

export const subscribeChopEngine = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};

export const chopEngineStatus = () => status;
export const chopAvailableFormats = () => availableFormats;

export function processChopBatch(
  files: readonly ChopWorkerFile[],
  opts: ChopWorkerOptions,
  onFile: (event: ChopFileEvent) => void,
): Promise<boolean> {
  ensureChopEngine();
  const jobId = ++seq;
  // salin buffer watermark PNG agar buffer milik UI tidak terlepas (detached) saat ditransfer
  const wmCopy = opts.watermarkMode === 'png' && opts.watermarkPngBytes ? opts.watermarkPngBytes.slice(0) : null;
  const payloadFiles = files.map((f) => ({ fileId: f.fileId, name: f.name, bytes: f.bytes }));
  const transfers: Transferable[] = payloadFiles.map((f) => f.bytes);
  if (wmCopy) transfers.push(wmCopy);

  return new Promise((resolve) => {
    jobs.set(jobId, { onFile, resolve });
    worker!.postMessage(
      {
        type: 'process',
        jobId,
        files: payloadFiles,
        opts: { ...opts, watermarkPngBytes: wmCopy },
      } satisfies ToChopWorker,
      transfers,
    );
  });
}

export function retryChopEngine() {
  worker?.terminate();
  worker = null;
  dropJobs();
  start();
}
