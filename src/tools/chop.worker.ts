import {
  outputWebpName,
  type ChopEffort,
  type ChopMode,
  type IfNotSmallerPolicy,
  type MetadataPolicy,
  type WatermarkMode,
} from './chop';
import encoderSource from './chop/encoder.py?raw';
import optimizerSource from './chop/optimizer.py?raw';
import fontUrl from './chop/PlusJakartaSans-SemiBold.ttf?url';
import processorSource from './chop/processor.py?raw';
import qualitySource from './chop/quality.py?raw';
import { PYODIDE_URL } from './localkey';

interface PyBridgeResult {
  ok: boolean;
  skipped: boolean;
  reason: string;
  selected_mode: string;
  input_bytes: number;
  output_bytes: number;
  width: number;
  height: number;
  error: string;
  destroy(): void;
}

interface PyBridge {
  run_one(
    src: string,
    dst: string,
    maxWidth: number,
    quality: number,
    watermarkMode: string,
    watermarkText: string,
    watermarkPngPath: string,
    opacity: number,
    mode: string,
    effort: string,
    metadata: string,
    ifNotSmaller: string,
  ): PyBridgeResult;
}

interface Pyodide {
  FS: {
    mkdirTree(path: string): void;
    writeFile(path: string, data: string | Uint8Array): void;
    readFile(path: string): Uint8Array;
    unlink(path: string): void;
  };
  loadPackage(names: string | string[]): Promise<void>;
  runPython(code: string): unknown;
  pyimport(name: string): PyBridge;
}

export interface ChopWorkerFile {
  fileId: string;
  name: string;
  bytes: ArrayBuffer;
}

export interface ChopWorkerOptions {
  mode: ChopMode;
  effort: ChopEffort;
  metadata: MetadataPolicy;
  ifNotSmaller: IfNotSmallerPolicy;
  maxWidth: number;
  quality: number;
  watermarkMode: WatermarkMode;
  watermarkText: string;
  watermarkPngBytes: ArrayBuffer | null;
  opacity: number;
}

export type ToChopWorker =
  | { type: 'load' }
  | { type: 'process'; jobId: number; files: ChopWorkerFile[]; opts: ChopWorkerOptions };

export type FromChopWorker =
  | { type: 'ready' }
  | { type: 'failed' }
  | {
      type: 'file-done';
      jobId: number;
      fileId: string;
      sourceName: string;
      outputName: string;
      inputBytes: number;
      outputBytes: number;
      width: number;
      height: number;
      selectedMode: ChopMode;
      bytes: ArrayBuffer;
    }
  | {
      type: 'file-skipped';
      jobId: number;
      fileId: string;
      sourceName: string;
      reason: string;
    }
  | {
      type: 'file-error';
      jobId: number;
      fileId: string;
      sourceName: string;
      message: string;
    }
  | { type: 'done'; jobId: number };

const ctx = self as unknown as {
  postMessage(m: FromChopWorker, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent<ToChopWorker>) => void) | null;
};

const ROOT = '/chop_core';
const IN_DIR = '/tmp/chop_in';
const OUT_DIR = '/tmp/chop_out';

const BRIDGE_PY = `from pathlib import Path
from types import SimpleNamespace
from PIL import features
from src.processor import ProcessingOptions, process_image


def run_one(
    src,
    dst,
    max_width,
    quality,
    wm_mode,
    wm_text,
    wm_png_path,
    opacity,
    mode,
    effort,
    metadata,
    if_not_smaller,
):
    try:
        if not features.check("webp"):
            raise OSError("This Pillow build lacks WebP support")
        if wm_mode == "text":
            watermark = wm_text
        elif wm_mode == "png" and wm_png_path:
            watermark = Path(wm_png_path)
        else:
            watermark = None
        options = ProcessingOptions(
            max_width=int(max_width),
            quality=int(quality),
            watermark=watermark,
            opacity=float(opacity),
            mode=str(mode),
            effort=str(effort),
            metadata=str(metadata),
            if_not_smaller=str(if_not_smaller),
        )
        res = process_image(Path(src), Path(dst), options)
        selected_mode = str(mode)
        for attempt in res.attempts:
            if attempt.get("selected"):
                selected_mode = str(attempt.get("mode") or mode)
                break
        return SimpleNamespace(
            ok=True,
            skipped=False,
            reason="",
            selected_mode=selected_mode,
            input_bytes=int(res.input_bytes),
            output_bytes=int(res.output_bytes),
            width=int(res.width),
            height=int(res.height),
            error="",
        )
    except Exception as exc:
        msg = str(exc).strip() or type(exc).__name__
        if msg == "not_smaller":
            return SimpleNamespace(
                ok=False,
                skipped=True,
                reason="not_smaller",
                selected_mode="",
                input_bytes=0,
                output_bytes=0,
                width=0,
                height=0,
                error="",
            )
        return SimpleNamespace(
            ok=False,
            skipped=False,
            reason="",
            selected_mode="",
            input_bytes=0,
            output_bytes=0,
            width=0,
            height=0,
            error=msg,
        )
`;

interface LoadedRuntime {
  py: Pyodide;
  bridge: PyBridge;
  numpyLoaded: boolean;
}

let runtime: Promise<LoadedRuntime> | null = null;

function safeUnlink(py: Pyodide, path: string | null) {
  if (!path) return;
  try {
    py.FS.unlink(path);
  } catch {
    /* file sementara sudah hilang atau belum sempat terbuat */
  }
}

function safeExt(filename: string): string {
  const m = /\.[a-z0-9]{1,8}$/i.exec(filename.trim());
  return m ? m[0].toLowerCase() : '.bin';
}

function parseSelectedMode(raw: string, fallback: ChopMode): ChopMode {
  return raw === 'visual' || raw === 'lossless' || raw === 'legacy' ? raw : fallback;
}

async function load(): Promise<LoadedRuntime> {
  const [{ loadPyodide }, fontBytes] = await Promise.all([
    import(/* @vite-ignore */ `${PYODIDE_URL}pyodide.mjs`) as Promise<{
      loadPyodide(o: { indexURL: string }): Promise<Pyodide>;
    }>,
    fetch(fontUrl)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((buf) => (buf ? new Uint8Array(buf) : null))
      .catch(() => null),
  ]);
  const py = await loadPyodide({ indexURL: PYODIDE_URL });
  await py.loadPackage('pillow');
  const srcDir = `${ROOT}/src`;
  py.FS.mkdirTree(srcDir);
  py.FS.mkdirTree(IN_DIR);
  py.FS.mkdirTree(OUT_DIR);
  if (fontBytes) {
    const fontDir = `${ROOT}/assets/fonts`;
    py.FS.mkdirTree(fontDir);
    py.FS.writeFile(`${fontDir}/PlusJakartaSans-SemiBold.ttf`, fontBytes);
  }
  py.FS.writeFile(`${srcDir}/__init__.py`, '');
  py.FS.writeFile(`${srcDir}/processor.py`, processorSource);
  py.FS.writeFile(`${srcDir}/encoder.py`, encoderSource);
  py.FS.writeFile(`${srcDir}/quality.py`, qualitySource);
  py.FS.writeFile(`${srcDir}/optimizer.py`, optimizerSource);
  py.FS.writeFile(`${ROOT}/_chop_bridge.py`, BRIDGE_PY);
  py.runPython(`import sys\nif "${ROOT}" not in sys.path:\n    sys.path.insert(0, "${ROOT}")`);
  const bridge = py.pyimport('_chop_bridge');
  return { py, bridge, numpyLoaded: false };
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

  let loaded: LoadedRuntime;
  try {
    loaded = await (runtime ??= load());
  } catch (err) {
    console.error(err);
    runtime = null;
    ctx.postMessage({ type: 'failed' });
    for (const file of data.files) {
      ctx.postMessage({
        type: 'file-error',
        jobId: data.jobId,
        fileId: file.fileId,
        sourceName: file.name,
        message: 'Could not load Python and Pillow.',
      });
    }
    ctx.postMessage({ type: 'done', jobId: data.jobId });
    return;
  }

  const { py, bridge } = loaded;
  const { opts } = data;
  let wmPath: string | null = null;

  if (opts.mode !== 'legacy' && !loaded.numpyLoaded) {
    try {
      await py.loadPackage('numpy');
      loaded.numpyLoaded = true;
    } catch (err) {
      console.error(err);
      for (const file of data.files) {
        ctx.postMessage({
          type: 'file-error',
          jobId: data.jobId,
          fileId: file.fileId,
          sourceName: file.name,
          message: 'Could not load NumPy for adaptive mode.',
        });
      }
      ctx.postMessage({ type: 'done', jobId: data.jobId });
      return;
    }
  }

  try {
    py.FS.mkdirTree(IN_DIR);
    py.FS.mkdirTree(OUT_DIR);
    if (opts.watermarkMode === 'png' && opts.watermarkPngBytes) {
      wmPath = `${IN_DIR}/wm_${data.jobId}.png`;
      py.FS.writeFile(wmPath, new Uint8Array(opts.watermarkPngBytes));
    }

    for (let i = 0; i < data.files.length; i++) {
      const file = data.files[i];
      const srcPath = `${IN_DIR}/job_${data.jobId}_${i}${safeExt(file.name)}`;
      const dstPath = `${OUT_DIR}/job_${data.jobId}_${i}.webp`;
      try {
        py.FS.writeFile(srcPath, new Uint8Array(file.bytes));
        const res = bridge.run_one(
          srcPath,
          dstPath,
          opts.maxWidth,
          opts.quality,
          opts.watermarkMode,
          opts.watermarkText,
          wmPath ?? '',
          opts.opacity,
          opts.mode,
          opts.effort,
          opts.metadata,
          opts.ifNotSmaller,
        );
        try {
          if (res.skipped) {
            ctx.postMessage({
              type: 'file-skipped',
              jobId: data.jobId,
              fileId: file.fileId,
              sourceName: file.name,
              reason: res.reason || 'not_smaller',
            });
          } else if (!res.ok) {
            ctx.postMessage({
              type: 'file-error',
              jobId: data.jobId,
              fileId: file.fileId,
              sourceName: file.name,
              message: res.error || 'Failed to process image.',
            });
          } else {
            const raw = py.FS.readFile(dstPath);
            // salinan ketat agar buffer yang ditransfer mandiri dan tidak melepas memori Emscripten
            const copy = new Uint8Array(raw.byteLength);
            copy.set(raw);
            ctx.postMessage(
              {
                type: 'file-done',
                jobId: data.jobId,
                fileId: file.fileId,
                sourceName: file.name,
                outputName: outputWebpName(file.name),
                inputBytes: res.input_bytes,
                outputBytes: res.output_bytes,
                width: res.width,
                height: res.height,
                selectedMode: parseSelectedMode(res.selected_mode, opts.mode),
                bytes: copy.buffer,
              },
              [copy.buffer],
            );
          }
        } finally {
          res.destroy();
        }
      } catch (err) {
        const message = err instanceof Error && err.message ? err.message : 'Failed to process image.';
        ctx.postMessage({
          type: 'file-error',
          jobId: data.jobId,
          fileId: file.fileId,
          sourceName: file.name,
          message,
        });
      } finally {
        safeUnlink(py, srcPath);
        safeUnlink(py, dstPath);
      }
    }
  } finally {
    safeUnlink(py, wmPath);
    ctx.postMessage({ type: 'done', jobId: data.jobId });
  }
};
