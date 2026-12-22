import { describe, expect, test } from 'vitest';
import {
  buildStoredZip,
  CHOP_VERSION,
  clampOpacity,
  clampQuality,
  clampWidth,
  crc32,
  DEFAULTS,
  formatBytes,
  isSupportedImage,
  outputDisplayName,
  outputNameForFormat,
  outputWebpName,
  parseOutputFormat,
  planChopBatch,
  savingsPercent,
  summarizeResults,
  validateChopOptions,
  WIDTH_MAX,
  WIDTH_MIN,
} from './chop';

describe('isSupportedImage', () => {
  test('accepts jpg, jpeg, png, bmp, and webp regardless of case or path prefix', () => {
    expect(isSupportedImage('photo.jpg')).toBe(true);
    expect(isSupportedImage('PHOTO.JPEG')).toBe(true);
    expect(isSupportedImage('folder/sub/banner.Png')).toBe(true);
    expect(isSupportedImage('C:\\raw\\scan.BMP')).toBe(true);
    expect(isSupportedImage('photo.webp')).toBe(true);
    expect(isSupportedImage('HERO.WEBP')).toBe(true);
  });

  test('rejects unsupported extensions and bare extension names', () => {
    expect(isSupportedImage('notes.txt')).toBe(false);
    expect(isSupportedImage('vector.svg')).toBe(false);
    expect(isSupportedImage('.jpg')).toBe(false);
    expect(isSupportedImage('.webp')).toBe(false);
    expect(isSupportedImage('')).toBe(false);
  });
});

describe('clamping and option validation', () => {
  test('clamps width, quality, and opacity within valid bounds', () => {
    expect(clampWidth(0)).toBe(WIDTH_MIN);
    expect(clampWidth(99999)).toBe(WIDTH_MAX);
    expect(clampWidth(1280.9)).toBe(1280);
    expect(clampWidth(Number.NaN)).toBe(DEFAULTS.maxWidth);

    expect(clampQuality(-5)).toBe(1);
    expect(clampQuality(150)).toBe(100);
    expect(clampQuality(82.7)).toBe(82);
    expect(clampQuality(Number.POSITIVE_INFINITY)).toBe(DEFAULTS.quality);

    expect(clampOpacity(-0.2)).toBe(0);
    expect(clampOpacity(1.4)).toBe(1);
    expect(clampOpacity(0.354)).toBe(0.35);
    expect(clampOpacity(Number.NaN)).toBe(DEFAULTS.opacity);
  });

  test('validates defaults and reports specific option errors', () => {
    expect(CHOP_VERSION).toBe('Slice 2.0-beta.1');
    expect(DEFAULTS.format).toBe('webp');
    expect(DEFAULTS.compatibility).toBe('universal');
    expect(DEFAULTS.strategy).toBe('exhaustive');
    expect(DEFAULTS.mode).toBe('visual');
    expect(DEFAULTS.effort).toBe('balanced');
    expect(DEFAULTS.metadata).toBe('preserve');
    expect(DEFAULTS.ifNotSmaller).toBe('skip');
    expect(validateChopOptions(DEFAULTS)).toBeNull();
    expect(validateChopOptions({ ...DEFAULTS, format: 'auto', strategy: 'adaptive' })).toBeNull();
    expect(validateChopOptions({ ...DEFAULTS, mode: 'legacy', format: 'jpeg' })).toBe('legacyFormatInvalid');
    expect(validateChopOptions({ ...DEFAULTS, mode: 'legacy', format: 'auto' })).toBe('legacyFormatInvalid');
    expect(validateChopOptions({ ...DEFAULTS, mode: 'lossless', format: 'jpeg' })).toBe('losslessFormatInvalid');
    expect(validateChopOptions({ ...DEFAULTS, mode: 'lossless', format: 'avif' })).toBe('losslessFormatInvalid');
    expect(validateChopOptions({ ...DEFAULTS, mode: 'lossless', format: 'png' })).toBeNull();
    expect(validateChopOptions({ ...DEFAULTS, format: 'webp', strategy: 'adaptive' })).toBe('strategyFormatInvalid');
    expect(validateChopOptions({ ...DEFAULTS, maxWidth: 0 })).toBe('widthInvalid');
    expect(validateChopOptions({ ...DEFAULTS, maxWidth: 1920.5 })).toBe('widthInvalid');
    expect(validateChopOptions({ ...DEFAULTS, quality: 0 })).toBe('qualityInvalid');
    expect(validateChopOptions({ ...DEFAULTS, quality: 101 })).toBe('qualityInvalid');
    expect(validateChopOptions({ ...DEFAULTS, opacity: -0.1 })).toBe('opacityInvalid');
    expect(validateChopOptions({ ...DEFAULTS, opacity: 1.1 })).toBe('opacityInvalid');
    expect(validateChopOptions({ ...DEFAULTS, watermarkMode: 'text', watermarkText: '   ' })).toBe('watermarkTextEmpty');
    expect(validateChopOptions({ ...DEFAULTS, watermarkMode: 'text', watermarkText: 'Cassandra' })).toBeNull();
    expect(validateChopOptions({ ...DEFAULTS, watermarkMode: 'png', watermarkPngName: null })).toBe('watermarkPngMissing');
    expect(validateChopOptions({ ...DEFAULTS, watermarkMode: 'png', watermarkPngName: 'logo.png' })).toBeNull();
  });
});

describe('planChopBatch', () => {
  test('flags case-insensitive target collisions as conflict under every policy', () => {
    const files = [
      { fileId: '1', name: 'photo.jpg', hasOutput: false },
      { fileId: '2', name: 'PHOTO.png', hasOutput: true },
      { fileId: '3', name: 'banner.png', hasOutput: false },
    ];
    for (const policy of ['replace', 'skip', 'error'] as const) {
      const plan = planChopBatch(files, policy);
      expect(plan.conflicts).toBe(2);
      expect(plan.planned).toBe(1);
      expect(plan.skipped).toBe(0);
      expect(plan.items.map((it) => it.status)).toEqual(['conflict', 'conflict', 'planned']);
    }
  });

  test('detects collisions across candidate extensions in auto mode', () => {
    const files = [
      { fileId: '1', name: 'hero.png', hasOutput: false },
      { fileId: '2', name: 'HERO.jpg', hasOutput: false },
      { fileId: '3', name: 'other.png', hasOutput: false },
    ];
    const plan = planChopBatch(files, 'replace', 'auto', 'universal');
    expect(plan.conflicts).toBe(2);
    expect(plan.planned).toBe(1);
    expect(plan.items[0].outputName).toBe('hero.*');
    expect(plan.items[2].outputName).toBe('other.*');
  });

  test('applies replace, skip, and error policies to files that already have output', () => {
    const files = [
      { fileId: '1', name: 'done.png', hasOutput: true },
      { fileId: '2', name: 'fresh.jpg', hasOutput: false },
    ];
    expect(planChopBatch(files, 'replace').items.map((it) => it.status)).toEqual(['planned', 'planned']);
    const skipped = planChopBatch(files, 'skip');
    expect(skipped.skipped).toBe(1);
    expect(skipped.planned).toBe(1);
    expect(skipped.items.map((it) => it.status)).toEqual(['skipped', 'planned']);

    const errored = planChopBatch(files, 'error');
    expect(errored.conflicts).toBe(1);
    expect(errored.planned).toBe(1);
    expect(errored.items.map((it) => it.status)).toEqual(['conflict', 'planned']);
  });
});

describe('naming, sizing, and batch summary', () => {
  test('converts filenames to target format extensions and strips directory prefixes', () => {
    expect(outputWebpName('photo.JPG')).toBe('photo.webp');
    expect(outputWebpName('dir/nested/hero.final.png')).toBe('hero.final.webp');
    expect(outputWebpName('C:\\images\\scan.bmp')).toBe('scan.webp');
    expect(outputWebpName('noext')).toBe('noext.webp');
    expect(outputWebpName('')).toBe('image.webp');
    expect(outputNameForFormat('photo.png', 'jpeg')).toBe('photo.jpg');
    expect(outputNameForFormat('photo.jpg', 'png')).toBe('photo.png');
    expect(outputNameForFormat('photo.png', 'avif')).toBe('photo.avif');
    expect(outputDisplayName('photo.png', 'auto')).toBe('photo.*');
    expect(parseOutputFormat('jpg')).toBe('jpeg');
    expect(parseOutputFormat('AVIF')).toBe('avif');
    expect(parseOutputFormat('unknown', 'png')).toBe('png');
  });

  test('formats byte counts using decimal SI units', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(12_500)).toBe('12.5 KB');
    expect(formatBytes(1_000_000)).toBe('1.00 MB');
    expect(formatBytes(-250_000)).toBe('-250.0 KB');
  });

  test('computes savings percentage including negative growth and zero input', () => {
    expect(savingsPercent(1000, 400)).toBeCloseTo(60);
    expect(savingsPercent(1000, 1250)).toBeCloseTo(-25);
    expect(savingsPercent(0, 100)).toBe(0);
  });

  test('summarizes only successful pairs and excludes skipped and failed items from savings', () => {
    const summary = summarizeResults(
      [
        { ok: true, inputBytes: 500_000, outputBytes: 150_000 },
        { ok: false, inputBytes: 900_000, outputBytes: 0 },
        { ok: true, skipped: true, inputBytes: 700_000, outputBytes: 100_000 },
        { ok: true, inputBytes: 500_000, outputBytes: 250_000 },
      ],
      420,
    );
    expect(summary.succeeded).toBe(2);
    expect(summary.failed).toBe(1);
    expect(summary.skipped).toBe(1);
    expect(summary.inputBytes).toBe(1_000_000);
    expect(summary.outputBytes).toBe(400_000);
    expect(summary.savedBytes).toBe(600_000);
    expect(summary.savingsPercent).toBeCloseTo(60);
    expect(summary.elapsedMs).toBe(420);
  });
});

describe('crc32 and buildStoredZip', () => {
  test('computes standard IEEE CRC-32 check value for 123456789', () => {
    const bytes = new TextEncoder().encode('123456789');
    expect(crc32(bytes)).toBe(0xcbf43926);
  });

  test('builds a valid STORE ZIP archive and deduplicates colliding filenames', () => {
    const enc = new TextEncoder();
    const a = enc.encode('RIFF-a');
    const b = enc.encode('RIFF-second');
    const zip = buildStoredZip([
      { name: 'photo.webp', data: a },
      { name: 'PHOTO.webp', data: b },
    ]);

    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    const dec = new TextDecoder();

    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint16(8, true)).toBe(0);
    expect(view.getUint32(14, true)).toBe(crc32(a));
    expect(view.getUint32(18, true)).toBe(a.length);
    const name1Len = view.getUint16(26, true);
    const name1 = dec.decode(zip.subarray(30, 30 + name1Len));
    expect(name1).toBe('photo.webp');
    const data1Start = 30 + name1Len;
    expect(dec.decode(zip.subarray(data1Start, data1Start + a.length))).toBe('RIFF-a');

    const secondOffset = data1Start + a.length;
    expect(view.getUint32(secondOffset, true)).toBe(0x04034b50);
    expect(view.getUint32(secondOffset + 14, true)).toBe(crc32(b));
    const name2Len = view.getUint16(secondOffset + 26, true);
    const name2 = dec.decode(zip.subarray(secondOffset + 30, secondOffset + 30 + name2Len));
    expect(name2).toBe('PHOTO (1).webp');

    const eocdOffset = zip.length - 22;
    expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
    expect(view.getUint16(eocdOffset + 8, true)).toBe(2);
    expect(view.getUint16(eocdOffset + 10, true)).toBe(2);
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    expect(view.getUint32(cdOffset, true)).toBe(0x02014b50);
  });
});
