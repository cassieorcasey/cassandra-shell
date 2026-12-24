import { expect, test } from 'vitest';
import {
  albumFingerprintPayload,
  avSyncLabel,
  candidateIdFromHash,
  compareFidelityInspections,
  COMPARISON_TTL_MS,
  computeAlbumFingerprint,
  computeAvSync,
  DEFAULTS,
  detectImageExt,
  explainFidelityChoice,
  filterHistory,
  formatDuration,
  formatFidelitySummary,
  formatPhotoMemberName,
  formatSelectionRange,
  formatShortHash,
  formatTransferSummary,
  GALLERY_TTL_MS,
  HISTORY_KEY,
  imageMimeType,
  inspectMp4,
  isComparisonExpired,
  isRateLimitMessage,
  isRetryableStatus,
  looksLikeMedia,
  matchesHistoryEntry,
  nextKeepFilename,
  normalizePhotoIndices,
  parseHistory,
  parseReply,
  previewOptionsKey,
  resolveOutputFilename,
  retryDelayMs,
  sameSelection,
  selectComparisonCandidate,
  sha256Hex,
  SIFT_VERSION,
  siftErrorMessage,
  SiftFailure,
  strongEtag,
  tikwmUrl,
  validContentRange,
  variantLabel,
  type SiftComparisonSession,
  type SiftHistoryEntry,
  type SiftPlan,
} from './sift';

const bytes = (...n: number[]) => new Uint8Array(n);
const MP4_HEAD = bytes(0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d);
const JPG_HEAD = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10);
const PNG_HEAD = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const WEBP_HEAD = bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50);

const sampleEntry = (over: Partial<SiftHistoryEntry> = {}): SiftHistoryEntry => ({
  id: 1,
  media_id: '123',
  canonical_url: 'https://www.tiktok.com/@alice/video/123',
  title: 'Hello world',
  author: 'alice',
  media_type: 'video',
  format: 'mp4',
  variant: 'mp4_nowm',
  filename: 'alice-123.mp4',
  bytes: 1024,
  sha256: 'abcdef0123456789abcdef0123456789',
  content_sha256: 'abcdef0123456789abcdef0123456789',
  photo_count: 0,
  with_audio: false,
  quality: 'nowm',
  naming: 'id',
  duration_s: 12,
  cover_url: null,
  created_at: '2026-12-21T09:00:00.000Z',
  files: [{ name: 'alice-123.mp4', role: 'video', bytes: 1024, sha256: 'abcdef0123456789abcdef0123456789' }],
  ...over,
});

test('SIFT_VERSION matches Basalt 1.5.0 and exposes scoped history key and TTLs', () => {
  expect(SIFT_VERSION).toBe('Basalt 1.5.0');
  expect(HISTORY_KEY).toBe('tools.sift.history');
  expect(GALLERY_TTL_MS).toBe(600_000);
  expect(COMPARISON_TTL_MS).toBe(1_800_000);
  expect(DEFAULTS.duplicate).toBe('auto');
  expect(DEFAULTS.resume).toBe(true);
});

test('looksLikeMedia accepts MP4 ftyp, and ID3 or MPEG frames only for audio', () => {
  expect(looksLikeMedia(MP4_HEAD, false)).toBe(true);
  expect(looksLikeMedia(MP4_HEAD, true)).toBe(true);
  expect(looksLikeMedia(bytes(0x49, 0x44, 0x33, 4, 0, 0, 0, 0), true)).toBe(true);
  expect(looksLikeMedia(bytes(0xff, 0xfb, 0x90, 0, 0, 0, 0, 0), true)).toBe(true);
  expect(looksLikeMedia(bytes(0x49, 0x44, 0x33, 4, 0, 0, 0, 0), false)).toBe(false);
  expect(looksLikeMedia(new TextEncoder().encode('<html><body>'), false)).toBe(false);
  expect(looksLikeMedia(bytes(), true)).toBe(false);
});

test('detectImageExt recognizes JPEG, PNG, and WebP magic bytes only', () => {
  expect(detectImageExt(JPG_HEAD)).toBe('jpg');
  expect(detectImageExt(PNG_HEAD)).toBe('png');
  expect(detectImageExt(WEBP_HEAD)).toBe('webp');
  expect(detectImageExt(MP4_HEAD)).toBeNull();
  expect(detectImageExt(new TextEncoder().encode('<html>'))).toBeNull();
  expect(imageMimeType('jpg')).toBe('image/jpeg');
  expect(imageMimeType('png')).toBe('image/png');
  expect(imageMimeType('webp')).toBe('image/webp');
  expect(formatPhotoMemberName(1, 'jpg')).toBe('001.jpg');
  expect(formatPhotoMemberName(12, 'webp')).toBe('012.webp');
});

test('normalizePhotoIndices, formatSelectionRange, and sameSelection handle subsets cleanly', () => {
  expect(normalizePhotoIndices([5, 1, 3, 1, 99, 0, 2.5], 7)).toEqual([1, 3, 5]);
  expect(formatSelectionRange([1, 3, 5, 6, 7])).toBe('1, 3, 5–7');
  expect(formatSelectionRange([4])).toBe('4');
  expect(formatSelectionRange([])).toBe('');
  expect(sameSelection([1, 3], [1, 3])).toBe(true);
  expect(sameSelection([1, 3], [1, 2])).toBe(false);
  expect(sameSelection([1, 3], undefined)).toBe(false);
});

test('resolveOutputFilename saves single photo or single subset slide directly as image', () => {
  const basePlan: SiftPlan = {
    canonical_url: 'https://www.tiktok.com/@a/photo/1',
    video_id: '1',
    provider: 'tikwm',
    media_type: 'photo',
    title: 'Single',
    author: 'a',
    duration_s: null,
    cover_url: null,
    variant: 'photo_album',
    format: 'photo',
    filename: 'a-1.zip',
    media_url: 'https://example.org/1.jpg',
    size: null,
    photos: [{ index: 1, url: 'https://example.org/1.jpg' }],
    audio_url: null,
    with_audio: false,
  };
  expect(resolveOutputFilename(basePlan, 'jpg')).toBe('a-1.jpg');
  expect(resolveOutputFilename({ ...basePlan, with_audio: true }, 'jpg')).toBe('a-1.zip');

  const multiPlan: SiftPlan = {
    ...basePlan,
    photos: [
      { index: 1, url: 'https://example.org/1' },
      { index: 2, url: 'https://example.org/2' },
      { index: 3, url: 'https://example.org/3' },
    ],
  };
  expect(resolveOutputFilename(multiPlan, 'png')).toBe('a-1.zip');
  expect(resolveOutputFilename(multiPlan, 'webp', [3])).toBe('a-1-003.webp');
  expect(resolveOutputFilename(multiPlan, 'jpg', [1, 3])).toBe('a-1.zip');
  expect(resolveOutputFilename({ ...multiPlan, with_audio: true }, 'jpg', [3])).toBe('a-1.zip');
});

test('nextKeepFilename adds numeric suffixes case-insensitively', () => {
  expect(nextKeepFilename('alice-123.mp4', [])).toBe('alice-123.mp4');
  expect(nextKeepFilename('alice-123.mp4', ['ALICE-123.mp4'])).toBe('alice-123-1.mp4');
  expect(nextKeepFilename('alice-123.mp4', ['alice-123.mp4', 'alice-123-1.mp4'])).toBe('alice-123-2.mp4');
});

test('sha256Hex and album fingerprint produce deterministic digests excluding archive member', async () => {
  const h = await sha256Hex(new TextEncoder().encode('abc'));
  expect(h).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

  const members = [
    { name: '001.jpg', role: 'photo' as const, bytes: 10, sha256: 'aa' },
    { name: 'album.zip', role: 'archive' as const, bytes: 99, sha256: 'zz' },
  ];
  expect(albumFingerprintPayload(members)).toBe('[{"bytes":10,"name":"001.jpg","role":"photo","sha256":"aa"}]');
  expect(await computeAlbumFingerprint(members)).toBe(await computeAlbumFingerprint([members[0]]));
});

test('matchesHistoryEntry distinguishes selected photo indices and legacy full albums', () => {
  const entry = sampleEntry();
  expect(matchesHistoryEntry(entry, '123', DEFAULTS, 'video')).toBe(true);
  expect(matchesHistoryEntry(entry, '123', { ...DEFAULTS, quality: 'hd' }, 'video')).toBe(false);
  expect(matchesHistoryEntry(entry, '123', { ...DEFAULTS, format: 'mp3' }, 'video')).toBe(false);
  expect(matchesHistoryEntry(entry, '999', DEFAULTS, 'video')).toBe(false);

  const subset = sampleEntry({
    id: 2,
    media_id: '456',
    media_type: 'photo',
    format: 'photo',
    title: 'Sunset',
    author: 'bob',
    with_audio: false,
    photo_count: 2,
    photo_total: 5,
    selected_photos: [1, 3],
  });
  expect(matchesHistoryEntry(subset, '456', { ...DEFAULTS, format: 'photo' }, 'photo', [1, 3])).toBe(true);
  expect(matchesHistoryEntry(subset, '456', { ...DEFAULTS, format: 'photo' }, 'photo', [1, 2])).toBe(false);
  expect(matchesHistoryEntry(subset, '456', { ...DEFAULTS, format: 'photo', withAudio: true }, 'photo', [1, 3])).toBe(false);

  // Legacy Basalt 1.2.0 full album without selected_photos still matches [1..photo_count]
  const legacyFull = sampleEntry({ id: 3, media_id: '789', media_type: 'photo', format: 'photo', photo_count: 3, with_audio: false });
  expect(matchesHistoryEntry(legacyFull, '789', { ...DEFAULTS, format: 'photo' }, 'photo', [1, 2, 3])).toBe(true);
  expect(matchesHistoryEntry(legacyFull, '789', { ...DEFAULTS, format: 'photo' }, 'photo', [1, 3])).toBe(false);

  expect(filterHistory([entry, subset], 'sunset', 'all').map((e) => e.id)).toEqual([2]);
  expect(filterHistory([entry, subset], '', 'mp4').map((e) => e.id)).toEqual([1]);
  expect(filterHistory([entry, subset], '456', 'photo').map((e) => e.id)).toEqual([2]);

  expect(parseHistory('not-json')).toEqual([]);
  const parsed = parseHistory(JSON.stringify([subset, { bad: true }]));
  expect(parsed).toHaveLength(1);
  expect(parsed[0].photo_total).toBe(5);
  expect(parsed[0].selected_photos).toEqual([1, 3]);

  expect(previewOptionsKey(' https://tiktok.com/@a/video/1 ', DEFAULTS)).toBe(
    previewOptionsKey('https://tiktok.com/@a/video/1', { ...DEFAULTS, duplicate: 'keep' }),
  );
  expect(previewOptionsKey('https://tiktok.com/@a/video/1', DEFAULTS)).not.toBe(
    previewOptionsKey('https://tiktok.com/@a/video/1', { ...DEFAULTS, quality: 'hd' }),
  );
  expect(formatShortHash('0123456789abcdef')).toBe('0123456789ab');
});

test('parseReply unwraps ok replies and throws typed failures', () => {
  expect(parseReply<{ a: number }>('{"ok":true,"value":{"a":1}}')).toEqual({ a: 1 });
  expect(() => parseReply('{"ok":false,"code":"E_PRIVATE","message":"x"}')).toThrowError(SiftFailure);
  try {
    parseReply('{"ok":false,"code":"E_SELECTION","message":"x"}');
  } catch (err) {
    expect((err as SiftFailure).code).toBe('E_SELECTION');
  }
  try {
    parseReply('{"ok":false,"code":"E_WHATEVER","message":"x"}');
  } catch (err) {
    expect((err as SiftFailure).code).toBe('E_PROVIDER');
  }
  try {
    parseReply('not json');
  } catch (err) {
    expect((err as SiftFailure).code).toBe('E_PROVIDER');
  }
});

test('tikwmUrl encodes the canonical link and asks for HD', () => {
  const u = new URL(tikwmUrl('https://www.tiktok.com/@a/video/1'));
  expect(u.origin + u.pathname).toBe('https://www.tikwm.com/api/');
  expect(u.searchParams.get('url')).toBe('https://www.tiktok.com/@a/video/1');
  expect(u.searchParams.get('hd')).toBe('1');
});

test('rate limit and retry rules follow the original provider behavior', () => {
  expect(isRateLimitMessage('Free Api Limit: 1 request/second.')).toBe(true);
  expect(isRateLimitMessage('Video is private')).toBe(false);
  expect(isRateLimitMessage(undefined)).toBe(false);
  expect([429, 500, 503].map(isRetryableStatus)).toEqual([true, true, true]);
  expect([200, 400, 404].map(isRetryableStatus)).toEqual([false, false, false]);
  expect([retryDelayMs(0), retryDelayMs(1), retryDelayMs(2)]).toEqual([1000, 3000, null]);
});

test('formatDuration and variantLabel read well in both languages', () => {
  expect(formatDuration(10)).toBe('0:10');
  expect(formatDuration(125)).toBe('2:05');
  expect(formatDuration(null)).toBe('');
  expect(variantLabel('mp4_hd', 'en')).toBe('HD');
  expect(variantLabel('mp4_nowm', 'id')).toBe('Tanpa watermark');
  expect(variantLabel('audio', 'en')).toBe('Original audio');
  expect(variantLabel('photo_album', 'en', 1)).toBe('1 photo');
  expect(variantLabel('photo_album', 'en', 4)).toBe('4 photos');
  expect(variantLabel('photo_album', 'id', 4)).toBe('4 foto');
});

test('every error code has a message in English and Indonesian', () => {
  for (const code of [
    'E_INPUT',
    'E_FORMAT',
    'E_SELECTION',
    'E_PRIVATE',
    'E_GEO',
    'E_NOT_FOUND',
    'E_SLIDESHOW',
    'E_NO_AUDIO',
    'E_QUALITY',
    'E_INTEGRITY',
    'E_COMPARISON_STALE',
    'E_BUSY',
    'E_PROVIDER',
    'E_NETWORK',
    'E_RATE',
    'E_IO',
    'E_TOO_BIG',
    'E_CANCELLED',
  ] as const) {
    expect(siftErrorMessage(code, 'en').length).toBeGreaterThan(5);
    expect(siftErrorMessage(code, 'id').length).toBeGreaterThan(5);
  }
});

function box(type: string, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + payload.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, out.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(payload, 8);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function u32(n: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, n, false);
  return out;
}

function makeSyntheticMp4(opts: {
  width: number;
  height: number;
  fps: number;
  frames: number;
  codec?: string;
  withAudio?: boolean;
  sampleBytes?: number;
}): Uint8Array {
  const timescale = 30000;
  const delta = Math.round(timescale / opts.fps);
  const totalTicks = delta * opts.frames;

  const ftyp = box('ftyp', new TextEncoder().encode('isom\x00\x00\x02\x00isommp41'));

  const mvhdPayload = new Uint8Array(100);
  const mvhdView = new DataView(mvhdPayload.buffer);
  mvhdView.setUint32(12, timescale, false);
  mvhdView.setUint32(16, totalTicks, false);
  const mvhd = box('mvhd', mvhdPayload);

  const tkhdPayload = new Uint8Array(84);
  const tkhdView = new DataView(tkhdPayload.buffer);
  tkhdView.setUint32(40, 0x00010000, false); // identity matrix a
  tkhdView.setUint32(76, opts.width << 16, false);
  tkhdView.setUint32(80, opts.height << 16, false);
  const tkhd = box('tkhd', tkhdPayload);

  const mdhdPayload = new Uint8Array(24);
  const mdhdView = new DataView(mdhdPayload.buffer);
  mdhdView.setUint32(12, timescale, false);
  mdhdView.setUint32(16, totalTicks, false);
  const mdhd = box('mdhd', mdhdPayload);

  const hdlrVidePayload = new Uint8Array(24);
  hdlrVidePayload.set(new TextEncoder().encode('vide'), 8);
  const hdlrVide = box('hdlr', hdlrVidePayload);

  const fourcc = (opts.codec ?? 'avc1').slice(0, 4).padEnd(4, ' ');
  const videEntry = new Uint8Array(86);
  const veView = new DataView(videEntry.buffer);
  veView.setUint32(0, videEntry.length, false);
  videEntry.set(new TextEncoder().encode(fourcc), 4);
  veView.setUint16(32, opts.width, false);
  veView.setUint16(34, opts.height, false);
  const stsdVide = box('stsd', concat(u32(0), u32(1), videEntry));

  const stts = box('stts', concat(u32(0), u32(1), u32(opts.frames), u32(delta)));
  const stsz = box('stsz', concat(u32(0), u32(opts.sampleBytes ?? 12000), u32(opts.frames)));

  const videTrak = box('trak', concat(tkhd, box('mdia', concat(mdhd, hdlrVide, box('minf', box('stbl', concat(stsdVide, stts, stsz)))))));

  const moovParts = [mvhd, videTrak];
  if (opts.withAudio) {
    const hdlrSounPayload = new Uint8Array(24);
    hdlrSounPayload.set(new TextEncoder().encode('soun'), 8);
    const sounEntry = new Uint8Array(36);
    const seView = new DataView(sounEntry.buffer);
    seView.setUint32(0, sounEntry.length, false);
    sounEntry.set(new TextEncoder().encode('mp4a'), 4);
    seView.setUint16(24, 2, false);
    seView.setUint32(32, 44100 << 16, false);
    const stsdSoun = box('stsd', concat(u32(0), u32(1), sounEntry));
    moovParts.push(box('trak', box('mdia', concat(mdhd, box('hdlr', hdlrSounPayload), box('minf', box('stbl', stsdSoun))))));
  }

  return concat(ftyp, box('moov', concat(...moovParts)));
}

test('inspectMp4 parses video/audio metadata and ranks candidates without FFmpeg', () => {
  const hd = makeSyntheticMp4({ width: 1080, height: 1920, fps: 30, frames: 90, codec: 'avc1', withAudio: true, sampleBytes: 24000 });
  const sd = makeSyntheticMp4({ width: 720, height: 1280, fps: 30, frames: 90, codec: 'avc1', withAudio: true, sampleBytes: 12000 });

  const ihd = inspectMp4(hd, 'AAAA');
  const isd = inspectMp4(sd, 'BBBB');

  expect(ihd.sha256).toBe('aaaa');
  expect(ihd.video.width).toBe(1080);
  expect(ihd.video.height).toBe(1920);
  expect(ihd.video.fps).toBe(30);
  expect(ihd.video.codec).toBe('h264');
  expect(ihd.video.cadence).toBe('cfr');
  expect(ihd.video.scanStatus).toBe('complete');
  expect(ihd.audioStatus).toBe('verified');
  expect(ihd.audioStreams[0]).toMatchObject({ codec: 'aac', channels: 2, sampleRateHz: 44100 });
  expect(formatFidelitySummary(ihd.video)).toBe('1080×1920 · 30 fps · CFR · H264');

  expect(compareFidelityInspections(ihd, isd)).toBeGreaterThan(0);
  expect(compareFidelityInspections(isd, ihd)).toBeLessThan(0);

  const reason = explainFidelityChoice(
    ihd,
    [
      { variant: 'mp4_hd', status: 'selected', width: 1080, height: 1920, fps: 30, codec: 'h264', scan: 'complete', audio: 'verified' },
      { variant: 'mp4_nowm', status: 'evaluated', width: 720, height: 1280, fps: 30, codec: 'h264', scan: 'complete', audio: 'verified' },
    ],
    'en',
  );
  expect(reason).toContain('resolution');

  expect(() => inspectMp4(new TextEncoder().encode('not-an-mp4'), '00')).toThrowError(SiftFailure);
  try {
    inspectMp4(MP4_HEAD, '00');
  } catch (err) {
    expect((err as SiftFailure).code).toBe('E_QUALITY');
  }
});

test('matchesHistoryEntry and parseHistory enforce source_verified for quality=source', () => {
  const sourceVerified = sampleEntry({
    id: 10,
    quality: 'source',
    quality_requested: 'source',
    quality_status: 'verified',
    integrity_status: 'source_verified',
    fidelity_scan_status: 'complete',
    original_status: 'not_checked',
  });
  const sourcePending = sampleEntry({
    id: 11,
    quality: 'source',
    integrity_status: 'pending',
  });
  const sourceFailed = sampleEntry({
    id: 12,
    quality: 'source',
    integrity_status: 'failed',
  });
  const sourceOpts = { ...DEFAULTS, quality: 'source' as const };

  expect(matchesHistoryEntry(sourceVerified, '123', sourceOpts, 'video')).toBe(true);
  expect(matchesHistoryEntry(sourcePending, '123', sourceOpts, 'video')).toBe(false);
  expect(matchesHistoryEntry(sourceFailed, '123', sourceOpts, 'video')).toBe(false);

  const parsed = parseHistory(JSON.stringify([sourceVerified, sourceFailed, { ...sourcePending, integrity_status: undefined }]));
  expect(parsed).toHaveLength(3);
  expect(parsed[0].quality).toBe('source');
  expect(parsed[0].integrity_status).toBe('source_verified');
  expect(parsed[1].integrity_status).toBe('failed');
  expect(parsed[2].integrity_status).toBe('pending');
});

test('computeAvSync classifies alignment thresholds and missing audio', () => {
  expect(computeAvSync({ durationS: 10 }, [], true).status).toBe('no_audio');
  expect(computeAvSync({ durationS: 10 }, [{ codec: 'aac', sampleRateHz: 44100, channels: 2, durationS: 10.05 }], true).status).toBe('aligned');
  expect(computeAvSync({ durationS: 10 }, [{ codec: 'aac', sampleRateHz: 44100, channels: 2, durationS: 10.15 }], true).status).toBe('offset_detected');
  expect(computeAvSync({ durationS: 10 }, [{ codec: 'aac', sampleRateHz: 44100, channels: 2, durationS: 10.3 }], true).status).toBe('large_offset');
  expect(computeAvSync({ durationS: 10 }, [{ codec: 'aac', sampleRateHz: 44100, channels: 2, durationS: 10 }], false).status).toBe('partial');
  expect(avSyncLabel('large_offset', 'en')).toBe('Large offset');
  expect(avSyncLabel('aligned', 'id')).toBe('Selaras');
});

test('strongEtag and validContentRange enforce RFC 9110 resume safety', () => {
  expect(strongEtag('"abc-123"')).toBe(true);
  expect(strongEtag('W/"abc-123"')).toBe(false);
  expect(strongEtag(null)).toBe(false);
  expect(validContentRange(206, 'bytes 100-999/1000', '"e1"', '"e1"', 100, 1000, 'identity', '900')).toBe(true);
  expect(validContentRange(206, 'bytes 100-999/1000', '"e1"', '"e1"', 100, 1000, null, null)).toBe(true);
  expect(validContentRange(200, 'bytes 100-999/1000', '"e1"', '"e1"', 100, 1000, 'identity', '900')).toBe(false);
  expect(validContentRange(206, 'bytes 0-999/1000', '"e1"', '"e1"', 100, 1000, 'identity', '900')).toBe(false);
  expect(validContentRange(206, 'bytes 100-999/1000', '"e2"', '"e1"', 100, 1000, 'identity', '900')).toBe(false);
  expect(validContentRange(206, 'bytes 100-999/1000', '"e1"', '"e1"', 100, 1000, 'gzip', '900')).toBe(false);
  expect(validContentRange(206, 'bytes 100-999/1000', '"e1"', '"e1"', 100, 1000, 'identity', '800')).toBe(false);
  expect(
    formatTransferSummary(
      { resume_enabled: true, resumed: true, bytes_resumed: 2048, network_bytes: 4096, range_attempts: 1, restart_count: 0 },
      (n) => `${n}B`,
      'en',
    ),
  ).toBe('Network 4096B · Resume 2048B');
});

test('comparison session selection enforces TTL, selectability, and candidate IDs', () => {
  const cid = candidateIdFromHash('ABCDEF0123456789ABCDEF0123456789');
  expect(cid).toBe('c-abcdef0123456789abcdef01');
  const session: SiftComparisonSession = {
    comparison_id: 'cmp-1',
    video_id: '123',
    canonical_url: 'https://www.tiktok.com/@a/video/123',
    created_at: 1000,
    expires_at: 5000,
    quality_status: 'verified',
    recommended_id: cid,
    recommendation_reason: 'Selected by resolution.',
    warnings: [],
    candidates: [
      {
        candidate_id: cid,
        variant: 'mp4_hd',
        aliases: [{ provider: 'tikwm', variant: 'mp4_hd' }],
        selectable: true,
        recommended: true,
        bytes: 1000,
        sha256: 'abcdef',
        warnings: [],
      },
      {
        candidate_id: 'fail-2',
        variant: 'mp4_nowm',
        aliases: [{ provider: 'tikwm', variant: 'mp4_nowm' }],
        selectable: false,
        recommended: false,
        bytes: 0,
        sha256: '',
        warnings: [],
        error: 'E_IO',
      },
    ],
  };
  expect(isComparisonExpired(session, 4999)).toBe(false);
  expect(isComparisonExpired(session, 5000)).toBe(true);
  expect(selectComparisonCandidate(session, cid, 2000).candidate_id).toBe(cid);
  expect(() => selectComparisonCandidate(session, 'fail-2', 2000)).toThrowError(SiftFailure);
  expect(() => selectComparisonCandidate(session, cid, 6000)).toThrowError(SiftFailure);
});

test('parseHistory preserves Basalt 1.5.0 fields while staying compatible with older entries', () => {
  const modern = sampleEntry({
    id: 20,
    quality: 'source',
    integrity_status: 'source_verified',
    selection_mode: 'manual',
    selected_candidate_id: 'c-1234',
    recommended_candidate_id: 'c-5678',
    aliases: [{ provider: 'tikwm', variant: 'mp4_hd' }],
    av_sync: { status: 'aligned', partial: false },
    frame_integrity: { status: 'not_run' },
    timeline: { gap_count: 0, max_gap_ms: null, sample_count: 90, cadence: 'cfr', duration_s: 3, missing_timestamp_count: 0 },
    transfer: { resume_enabled: true, resumed: true, bytes_resumed: 500, network_bytes: 1000, range_attempts: 1, restart_count: 0 },
    warnings: ['TIMELINE_GAP', 'AV_OFFSET_DETECTED'],
  });
  const legacy = sampleEntry({ id: 21 });
  const parsed = parseHistory(JSON.stringify([modern, legacy]));
  expect(parsed).toHaveLength(2);
  expect(parsed[0].selection_mode).toBe('manual');
  expect(parsed[0].selected_candidate_id).toBe('c-1234');
  expect(parsed[0].av_sync?.status).toBe('aligned');
  expect(parsed[0].frame_integrity?.status).toBe('not_run');
  expect(parsed[0].transfer?.bytes_resumed).toBe(500);
  expect(parsed[0].warnings).toEqual(['TIMELINE_GAP', 'AV_OFFSET_DETECTED']);
  expect(parsed[1].selection_mode).toBeUndefined();
});
