export type WatermarkMode = 'none' | 'text' | 'png';
export type ExistingPolicy = 'replace' | 'skip' | 'error';
export type PlanStatus = 'planned' | 'skipped' | 'conflict';
export type ChopMode = 'visual' | 'lossless' | 'legacy';
export type ChopEffort = 'fast' | 'balanced' | 'max';
export type MetadataPolicy = 'preserve' | 'strip';
export type IfNotSmallerPolicy = 'skip' | 'keep';
export type ChopOutputFormat = 'webp' | 'jpeg' | 'png' | 'avif';
export type ChopFormat = 'auto' | ChopOutputFormat;
export type ChopCompatibility = 'universal' | 'web' | 'archive';
export type ChopStrategy = 'exhaustive' | 'adaptive';

export const CHOP_VERSION = 'Slice 2.0-beta.1';
export const ACCEPTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.bmp', '.webp'] as const;
export const ACCEPT_ATTR = '.jpg,.jpeg,.png,.bmp,.webp,image/jpeg,image/png,image/bmp,image/webp';
export const WIDTH_PRESETS = [1280, 1920, 2560] as const;

export const FORMAT_EXTENSIONS: Record<ChopOutputFormat, string> = {
  webp: '.webp',
  jpeg: '.jpg',
  png: '.png',
  avif: '.avif',
};

export const FORMAT_MIME: Record<ChopOutputFormat, string> = {
  webp: 'image/webp',
  jpeg: 'image/jpeg',
  png: 'image/png',
  avif: 'image/avif',
};

export const FORMAT_LABELS: Record<ChopOutputFormat, string> = {
  webp: 'WebP',
  jpeg: 'JPG',
  png: 'PNG',
  avif: 'AVIF',
};

export const WIDTH_MIN = 1;
export const WIDTH_MAX = 16383;
export const QUALITY_MIN = 1;
export const QUALITY_MAX = 100;
export const OPACITY_MIN = 0;
export const OPACITY_MAX = 1;

export interface ChopOptions {
  format: ChopFormat;
  compatibility: ChopCompatibility;
  strategy: ChopStrategy;
  mode: ChopMode;
  effort: ChopEffort;
  metadata: MetadataPolicy;
  ifNotSmaller: IfNotSmallerPolicy;
  maxWidth: number;
  quality: number;
  watermarkMode: WatermarkMode;
  watermarkText: string;
  watermarkPngName: string | null;
  opacity: number;
  existingPolicy: ExistingPolicy;
}

export const DEFAULTS: ChopOptions = {
  format: 'webp',
  compatibility: 'universal',
  strategy: 'exhaustive',
  mode: 'visual',
  effort: 'balanced',
  metadata: 'preserve',
  ifNotSmaller: 'skip',
  maxWidth: 1920,
  quality: 82,
  watermarkMode: 'none',
  watermarkText: '',
  watermarkPngName: null,
  opacity: 0.35,
  existingPolicy: 'replace',
};

export type ChopOptionError =
  | 'widthInvalid'
  | 'qualityInvalid'
  | 'opacityInvalid'
  | 'watermarkTextEmpty'
  | 'watermarkPngMissing'
  | 'legacyFormatInvalid'
  | 'losslessFormatInvalid'
  | 'strategyFormatInvalid';

export const OPTION_ERROR_MESSAGES: Record<ChopOptionError, string> = {
  widthInvalid: `Max width must be between ${WIDTH_MIN} and ${WIDTH_MAX} px.`,
  qualityInvalid: `Quality must be between ${QUALITY_MIN} and ${QUALITY_MAX}.`,
  opacityInvalid: 'Opacity must be between 0% and 100%.',
  watermarkTextEmpty: 'Type watermark text or switch watermark off.',
  watermarkPngMissing: 'Pick a transparent PNG or switch watermark off.',
  legacyFormatInvalid: 'Manual mode supports WebP only.',
  losslessFormatInvalid: 'Lossless mode supports WebP, PNG, or Auto.',
  strategyFormatInvalid: 'Adaptive strategy works with Auto format only.',
};

export const OPTION_ERROR_MESSAGES_ID: Record<ChopOptionError, string> = {
  widthInvalid: `Lebar maksimum harus antara ${WIDTH_MIN} dan ${WIDTH_MAX} px.`,
  qualityInvalid: `Kualitas harus antara ${QUALITY_MIN} dan ${QUALITY_MAX}.`,
  opacityInvalid: 'Opasitas harus antara 0% dan 100%.',
  watermarkTextEmpty: 'Isi teks tanda air atau matikan tanda air.',
  watermarkPngMissing: 'Pilih file PNG transparan atau matikan tanda air.',
  legacyFormatInvalid: 'Mode Manual hanya mendukung WebP.',
  losslessFormatInvalid: 'Mode Lossless hanya mendukung WebP, PNG, atau Auto.',
  strategyFormatInvalid: 'Strategi adaptif hanya untuk format Auto.',
};

export const chopErrorMessages = (lang: 'en' | 'id'): Record<ChopOptionError, string> =>
  lang === 'id' ? OPTION_ERROR_MESSAGES_ID : OPTION_ERROR_MESSAGES;

export interface ChopOutcome {
  ok: boolean;
  skipped?: boolean;
  inputBytes: number;
  outputBytes: number;
}

export interface ChopSummary {
  succeeded: number;
  failed: number;
  skipped: number;
  inputBytes: number;
  outputBytes: number;
  savedBytes: number;
  savingsPercent: number;
  elapsedMs: number;
}

export interface PlanInput {
  fileId: string;
  name: string;
  hasOutput: boolean;
}

export interface PlannedFile {
  fileId: string;
  sourceName: string;
  outputName: string;
  status: PlanStatus;
  reason?: string;
}

export interface ChopPlan {
  items: readonly PlannedFile[];
  planned: number;
  skipped: number;
  conflicts: number;
}

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

function baseNameOf(raw: string): string {
  const parts = raw.trim().split(/[/\\]/);
  return parts[parts.length - 1] ?? '';
}

function stemOf(inputName: string): string {
  const base = baseNameOf(inputName);
  if (!base) return 'image';
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  return stem || 'image';
}

export function isSupportedImage(filename: string): boolean {
  const base = baseNameOf(filename).toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => base.length > ext.length && base.endsWith(ext));
}

export const formatExtension = (format: ChopOutputFormat): string => FORMAT_EXTENSIONS[format];
export const formatMime = (format: ChopOutputFormat): string => FORMAT_MIME[format];
export const formatLabel = (format: ChopOutputFormat): string => FORMAT_LABELS[format];

export const parseOutputFormat = (raw: string, fallback: ChopOutputFormat = 'webp'): ChopOutputFormat => {
  const norm = raw.toLowerCase();
  if (norm === 'webp' || norm === 'jpeg' || norm === 'png' || norm === 'avif') return norm;
  if (norm === 'jpg') return 'jpeg';
  return fallback;
};

export const clampWidth = (n: number): number =>
  Number.isFinite(n) ? Math.min(WIDTH_MAX, Math.max(WIDTH_MIN, Math.trunc(n))) : DEFAULTS.maxWidth;

export const clampQuality = (n: number): number =>
  Number.isFinite(n) ? Math.min(QUALITY_MAX, Math.max(QUALITY_MIN, Math.trunc(n))) : DEFAULTS.quality;

export const clampOpacity = (n: number): number =>
  Number.isFinite(n) ? Math.round(Math.min(OPACITY_MAX, Math.max(OPACITY_MIN, n)) * 100) / 100 : DEFAULTS.opacity;

export function validateChopOptions(opts: ChopOptions): ChopOptionError | null {
  if (opts.mode === 'legacy' && opts.format !== 'webp') return 'legacyFormatInvalid';
  if (opts.mode === 'lossless' && (opts.format === 'jpeg' || opts.format === 'avif')) return 'losslessFormatInvalid';
  if (opts.strategy === 'adaptive' && opts.format !== 'auto') return 'strategyFormatInvalid';
  if (!Number.isInteger(opts.maxWidth) || opts.maxWidth < WIDTH_MIN || opts.maxWidth > WIDTH_MAX) return 'widthInvalid';
  if (!Number.isInteger(opts.quality) || opts.quality < QUALITY_MIN || opts.quality > QUALITY_MAX) return 'qualityInvalid';
  if (!Number.isFinite(opts.opacity) || opts.opacity < OPACITY_MIN || opts.opacity > OPACITY_MAX) return 'opacityInvalid';
  if (opts.watermarkMode === 'text' && !opts.watermarkText.trim()) return 'watermarkTextEmpty';
  if (opts.watermarkMode === 'png' && !opts.watermarkPngName) return 'watermarkPngMissing';
  return null;
}

export function outputNameForFormat(inputName: string, format: ChopOutputFormat): string {
  return `${stemOf(inputName)}${FORMAT_EXTENSIONS[format]}`;
}

export function outputWebpName(inputName: string): string {
  return outputNameForFormat(inputName, 'webp');
}

export function outputDisplayName(inputName: string, format: ChopFormat): string {
  return format === 'auto' ? `${stemOf(inputName)}.*` : outputNameForFormat(inputName, format);
}

export function candidateFormatsFor(
  format: ChopFormat,
  compatibility: ChopCompatibility = 'universal',
): readonly ChopOutputFormat[] {
  if (format !== 'auto') return [format];
  return compatibility === 'universal' ? ['jpeg', 'png', 'webp'] : ['jpeg', 'png', 'webp', 'avif'];
}

export function planChopBatch(
  files: readonly PlanInput[],
  existing: ExistingPolicy = 'replace',
  format: ChopFormat = 'webp',
  compatibility: ChopCompatibility = 'universal',
): ChopPlan {
  const counts = new Map<string, number>();
  const formats = candidateFormatsFor(format, compatibility);
  const outputs = files.map((f) => outputDisplayName(f.name, format));
  const candidateSets = files.map((f) => formats.map((fmt) => outputNameForFormat(f.name, fmt)));

  for (const names of candidateSets) {
    for (const out of names) {
      const key = out.toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  let planned = 0;
  let skipped = 0;
  let conflicts = 0;

  const items: PlannedFile[] = files.map((file, i) => {
    const outputName = outputs[i];
    const colliding = candidateSets[i].find((name) => (counts.get(name.toLowerCase()) ?? 0) > 1);
    if (colliding) {
      conflicts += 1;
      return {
        fileId: file.fileId,
        sourceName: file.name,
        outputName,
        status: 'conflict',
        reason: `Name collision on ${colliding}`,
      };
    }
    if (file.hasOutput) {
      if (existing === 'skip') {
        skipped += 1;
        return {
          fileId: file.fileId,
          sourceName: file.name,
          outputName,
          status: 'skipped',
          reason: 'Output already exists',
        };
      }
      if (existing === 'error') {
        conflicts += 1;
        return {
          fileId: file.fileId,
          sourceName: file.name,
          outputName,
          status: 'conflict',
          reason: 'Output already exists',
        };
      }
    }
    planned += 1;
    return {
      fileId: file.fileId,
      sourceName: file.name,
      outputName,
      status: 'planned',
    };
  });

  return { items, planned, skipped, conflicts };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes)) return '0 B';
  const neg = bytes < 0;
  const abs = Math.abs(bytes);
  const prefix = neg ? '-' : '';
  if (abs < 1000) return `${prefix}${Math.round(abs)} B`;
  if (abs < 1_000_000) return `${prefix}${(abs / 1000).toFixed(1)} KB`;
  if (abs < 1_000_000_000) return `${prefix}${(abs / 1_000_000).toFixed(2)} MB`;
  return `${prefix}${(abs / 1_000_000_000).toFixed(2)} GB`;
}

export function savingsPercent(inBytes: number, outBytes: number): number {
  if (!Number.isFinite(inBytes) || !Number.isFinite(outBytes) || inBytes <= 0) return 0;
  return ((inBytes - outBytes) / inBytes) * 100;
}

export function summarizeResults(results: readonly ChopOutcome[], elapsedMs: number): ChopSummary {
  let succeeded = 0;
  let failed = 0;
  let skipped = 0;
  let inputBytes = 0;
  let outputBytes = 0;
  for (const r of results) {
    if (r.skipped) {
      skipped += 1;
    } else if (r.ok) {
      succeeded += 1;
      inputBytes += Math.max(0, r.inputBytes);
      outputBytes += Math.max(0, r.outputBytes);
    } else {
      failed += 1;
    }
  }
  const savedBytes = inputBytes - outputBytes;
  return {
    succeeded,
    failed,
    skipped,
    inputBytes,
    outputBytes,
    savedBytes,
    savingsPercent: savingsPercent(inputBytes, outputBytes),
    elapsedMs: Math.max(0, elapsedMs),
  };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function uniqueZipName(rawName: string, usedLower: Set<string>): string {
  const clean = baseNameOf(rawName) || 'image.webp';
  if (!usedLower.has(clean.toLowerCase())) {
    usedLower.add(clean.toLowerCase());
    return clean;
  }
  const dot = clean.lastIndexOf('.');
  const stem = dot > 0 ? clean.slice(0, dot) : clean;
  const ext = dot > 0 ? clean.slice(dot) : '';
  let n = 1;
  while (usedLower.has(`${stem} (${n})${ext}`.toLowerCase())) n += 1;
  const next = `${stem} (${n})${ext}`;
  usedLower.add(next.toLowerCase());
  return next;
}

const UTF8_FLAG = 0x0800;
const DOS_DATE_1980 = 0x0021;

export function buildStoredZip(entries: readonly ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const usedNames = new Set<string>();
  const prepared = entries.map((entry) => {
    const name = uniqueZipName(entry.name, usedNames);
    const nameBytes = encoder.encode(name);
    const crc = crc32(entry.data);
    return { nameBytes, data: entry.data, crc };
  });

  let localTotal = 0;
  let centralTotal = 0;
  for (const p of prepared) {
    localTotal += 30 + p.nameBytes.length + p.data.length;
    centralTotal += 46 + p.nameBytes.length;
  }

  const out = new Uint8Array(localTotal + centralTotal + 22);
  const view = new DataView(out.buffer);
  const offsets: number[] = [];

  let pos = 0;
  for (const p of prepared) {
    offsets.push(pos);
    view.setUint32(pos, 0x04034b50, true);
    view.setUint16(pos + 4, 20, true);
    view.setUint16(pos + 6, UTF8_FLAG, true);
    view.setUint16(pos + 8, 0, true);
    view.setUint16(pos + 10, 0, true);
    view.setUint16(pos + 12, DOS_DATE_1980, true);
    view.setUint32(pos + 14, p.crc, true);
    view.setUint32(pos + 18, p.data.length, true);
    view.setUint32(pos + 22, p.data.length, true);
    view.setUint16(pos + 26, p.nameBytes.length, true);
    view.setUint16(pos + 28, 0, true);
    pos += 30;
    out.set(p.nameBytes, pos);
    pos += p.nameBytes.length;
    out.set(p.data, pos);
    pos += p.data.length;
  }

  const centralOffset = pos;
  for (let i = 0; i < prepared.length; i++) {
    const p = prepared[i];
    view.setUint32(pos, 0x02014b50, true);
    view.setUint16(pos + 4, 20, true);
    view.setUint16(pos + 6, 20, true);
    view.setUint16(pos + 8, UTF8_FLAG, true);
    view.setUint16(pos + 10, 0, true);
    view.setUint16(pos + 12, 0, true);
    view.setUint16(pos + 14, DOS_DATE_1980, true);
    view.setUint32(pos + 16, p.crc, true);
    view.setUint32(pos + 20, p.data.length, true);
    view.setUint32(pos + 24, p.data.length, true);
    view.setUint16(pos + 28, p.nameBytes.length, true);
    view.setUint16(pos + 30, 0, true);
    view.setUint16(pos + 32, 0, true);
    view.setUint16(pos + 34, 0, true);
    view.setUint16(pos + 36, 0, true);
    view.setUint32(pos + 38, 0, true);
    view.setUint32(pos + 42, offsets[i], true);
    pos += 46;
    out.set(p.nameBytes, pos);
    pos += p.nameBytes.length;
  }

  view.setUint32(pos, 0x06054b50, true);
  view.setUint16(pos + 4, 0, true);
  view.setUint16(pos + 6, 0, true);
  view.setUint16(pos + 8, prepared.length, true);
  view.setUint16(pos + 10, prepared.length, true);
  view.setUint32(pos + 12, centralTotal, true);
  view.setUint32(pos + 16, centralOffset, true);
  view.setUint16(pos + 20, 0, true);

  return out;
}
