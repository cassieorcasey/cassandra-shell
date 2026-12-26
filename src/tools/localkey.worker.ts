import { PYODIDE_URL, toChipperRequest, type KeyResult, type Options } from './localkey';
import initSource from './localkey/__init__.py?raw';
import browserSource from './localkey/browser.py?raw';
import constraintsSource from './localkey/constraints.py?raw';
import effSource from './localkey/data/wordlists/eff.txt?raw';
import effLicenseSource from './localkey/data/wordlists/LICENSES/EFF.txt?raw';
import effMetaSource from './localkey/data/wordlists/metadata.json?raw';
import engineSource from './localkey/engine.py?raw';
import entropySource from './localkey/entropy.py?raw';
import errorsSource from './localkey/errors.py?raw';
import generatorsSource from './localkey/generators.py?raw';
import modelsSource from './localkey/models.py?raw';
import plannerSource from './localkey/planner.py?raw';
import policySource from './localkey/policy.py?raw';
import wordlistsSource from './localkey/wordlists.py?raw';

interface PyDict {
  toJs(opts: { dict_converter: typeof Object.fromEntries; create_pyproxies: boolean }): KeyResult;
  destroy(): void;
}
type DispatchFn = (payload: string, issue: boolean) => PyDict;

interface Pyodide {
  FS: { mkdirTree(path: string): void; writeFile(path: string, data: string): void };
  runPython(code: string): unknown;
  globals: { get(name: string): DispatchFn };
}

export type ToWorker =
  | { type: 'load' }
  | { type: 'plan'; id: number; opts: Options }
  | { type: 'gen'; id: number; opts: Options };

export type FromWorker =
  | { type: 'ready' }
  | { type: 'failed' }
  | { type: 'result'; id: number; issue: boolean; result: KeyResult }
  | { type: 'error'; id: number; issue: boolean };

const ctx = self as unknown as { postMessage(m: FromWorker): void; onmessage: ((e: MessageEvent<ToWorker>) => void) | null };
const ROOT = '/localkey_core';

const BUNDLED_FILES: readonly (readonly [string, string])[] = [
  ['__init__.py', initSource],
  ['browser.py', browserSource],
  ['constraints.py', constraintsSource],
  ['engine.py', engineSource],
  ['entropy.py', entropySource],
  ['errors.py', errorsSource],
  ['generators.py', generatorsSource],
  ['models.py', modelsSource],
  ['planner.py', plannerSource],
  ['policy.py', policySource],
  ['wordlists.py', wordlistsSource],
  ['data/wordlists/eff.txt', effSource],
  ['data/wordlists/metadata.json', effMetaSource],
  ['data/wordlists/LICENSES/EFF.txt', effLicenseSource],
];

let dispatchPromise: Promise<DispatchFn> | null = null;

async function load(): Promise<DispatchFn> {
  const { loadPyodide } = (await import(/* @vite-ignore */ `${PYODIDE_URL}pyodide.mjs`)) as {
    loadPyodide(o: { indexURL: string; stdout?: () => void; stderr?: () => void }): Promise<Pyodide>;
  };
  const py = await loadPyodide({ indexURL: PYODIDE_URL, stdout: () => {}, stderr: () => {} });
  py.FS.mkdirTree(`${ROOT}/localkey/data/wordlists/LICENSES`);
  for (const [rel, text] of BUNDLED_FILES) {
    py.FS.writeFile(`${ROOT}/localkey/${rel}`, text);
  }
  py.runPython(`import sys
if "${ROOT}" not in sys.path:
    sys.path.insert(0, "${ROOT}")
import localkey
from localkey.browser import dispatch
from localkey.wordlists import load_words
if localkey.__version__ != "1.1.0" or len(load_words()) != 7776:
    raise ImportError("Chipper 1.1 verification failed")
import secrets
_ = secrets.SystemRandom().getrandbits(32)
del _`);
  return py.globals.get('dispatch');
}

ctx.onmessage = async ({ data }) => {
  if (data.type === 'load') {
    dispatchPromise ??= load();
    try {
      await dispatchPromise;
      ctx.postMessage({ type: 'ready' });
    } catch (err) {
      console.error(err);
      dispatchPromise = null;
      ctx.postMessage({ type: 'failed' });
    }
    return;
  }
  const issue = data.type === 'gen';
  try {
    const dispatch = await (dispatchPromise ??= load());
    const payload = JSON.stringify(toChipperRequest(data.opts));
    const pyRes = dispatch(payload, issue);
    try {
      const result = pyRes.toJs({ dict_converter: Object.fromEntries, create_pyproxies: false });
      ctx.postMessage({ type: 'result', id: data.id, issue, result });
    } finally {
      pyRes.destroy();
    }
  } catch (err) {
    console.error(err);
    ctx.postMessage({ type: 'error', id: data.id, issue });
  }
};
