import { PYODIDE_URL } from './localkey';
import coreSource from './sift/core.py?raw';
import type { SiftOptions } from './sift';

interface PyBridge {
  canonical_json(input: string): string;
  plan_json(url: string, payload: string, fmt: string, quality: string, naming: string, withAudio: boolean): string;
}

interface Pyodide {
  FS: {
    mkdirTree(path: string): void;
    writeFile(path: string, data: string): void;
  };
  runPython(code: string): unknown;
  pyimport(name: string): PyBridge;
}

export type ToSiftWorker =
  | { type: 'load' }
  | { type: 'canonical'; id: number; input: string }
  | { type: 'plan'; id: number; url: string; payload: string; opts: SiftOptions };

export type FromSiftWorker = { type: 'ready' } | { type: 'failed' } | { type: 'reply'; id: number; json: string };

const ctx = self as unknown as {
  postMessage(m: FromSiftWorker): void;
  onmessage: ((e: MessageEvent<ToSiftWorker>) => void) | null;
};

const ROOT = '/sift_core';

let runtime: Promise<PyBridge> | null = null;

async function load(): Promise<PyBridge> {
  const { loadPyodide } = (await import(/* @vite-ignore */ `${PYODIDE_URL}pyodide.mjs`)) as {
    loadPyodide(o: { indexURL: string }): Promise<Pyodide>;
  };
  const py = await loadPyodide({ indexURL: PYODIDE_URL });
  py.FS.mkdirTree(ROOT);
  py.FS.writeFile(`${ROOT}/sift_core.py`, coreSource);
  py.runPython(`import sys\nif "${ROOT}" not in sys.path:\n    sys.path.insert(0, "${ROOT}")`);
  return py.pyimport('sift_core');
}

ctx.onmessage = async ({ data }) => {
  if (data.type === 'load') {
    runtime ??= load();
    try {
      await runtime;
      ctx.postMessage({ type: 'ready' });
    } catch (err) {
      console.error(err);
      runtime = null;
      ctx.postMessage({ type: 'failed' });
    }
    return;
  }

  let bridge: PyBridge;
  try {
    bridge = await (runtime ??= load());
  } catch (err) {
    console.error(err);
    runtime = null;
    ctx.postMessage({ type: 'failed' });
    return;
  }
  const json =
    data.type === 'canonical'
      ? bridge.canonical_json(data.input)
      : bridge.plan_json(data.url, data.payload, data.opts.format, data.opts.quality, data.opts.naming, data.opts.withAudio);
  ctx.postMessage({ type: 'reply', id: data.id, json });
};
