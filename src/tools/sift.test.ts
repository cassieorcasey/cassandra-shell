import { expect, test } from 'vitest';
import {
  formatDuration,
  isRateLimitMessage,
  isRetryableStatus,
  looksLikeMedia,
  parseReply,
  retryDelayMs,
  siftErrorMessage,
  SiftFailure,
  tikwmUrl,
  variantLabel,
} from './sift';

const bytes = (...n: number[]) => new Uint8Array(n);
const MP4_HEAD = bytes(0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d);

test('looksLikeMedia accepts MP4 ftyp, and ID3 or MPEG frames only for audio', () => {
  expect(looksLikeMedia(MP4_HEAD, false)).toBe(true);
  expect(looksLikeMedia(MP4_HEAD, true)).toBe(true);
  expect(looksLikeMedia(bytes(0x49, 0x44, 0x33, 4, 0, 0, 0, 0), true)).toBe(true);
  expect(looksLikeMedia(bytes(0xff, 0xfb, 0x90, 0, 0, 0, 0, 0), true)).toBe(true);
  expect(looksLikeMedia(bytes(0x49, 0x44, 0x33, 4, 0, 0, 0, 0), false)).toBe(false);
  expect(looksLikeMedia(new TextEncoder().encode('<html><body>'), false)).toBe(false);
  expect(looksLikeMedia(bytes(), true)).toBe(false);
});

test('parseReply unwraps ok replies and throws typed failures', () => {
  expect(parseReply<{ a: number }>('{"ok":true,"value":{"a":1}}')).toEqual({ a: 1 });
  expect(() => parseReply('{"ok":false,"code":"E_PRIVATE","message":"x"}')).toThrowError(SiftFailure);
  try {
    parseReply('{"ok":false,"code":"E_PRIVATE","message":"x"}');
  } catch (err) {
    expect((err as SiftFailure).code).toBe('E_PRIVATE');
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
});

test('every error code has a message in English and Indonesian', () => {
  for (const code of ['E_INPUT', 'E_PRIVATE', 'E_GEO', 'E_NOT_FOUND', 'E_SLIDESHOW', 'E_NO_AUDIO', 'E_PROVIDER', 'E_NETWORK', 'E_RATE', 'E_IO', 'E_TOO_BIG', 'E_CANCELLED'] as const) {
    expect(siftErrorMessage(code, 'en').length).toBeGreaterThan(5);
    expect(siftErrorMessage(code, 'id').length).toBeGreaterThan(5);
  }
});
