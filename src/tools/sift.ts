import type { HomeLang } from '../lib/homeCopy';

export const SIFT_VERSION = 'Basalt 1.0';
export const TIKWM_API = 'https://www.tikwm.com/api/';
/** Batas ukuran unduhan, sama dengan `max_bytes` bawaan di repo Sift. */
export const MAX_BYTES = 500_000_000;
/** TikWM membatasi satu permintaan per detik. */
export const MIN_GAP_MS = 1100;
export const RETRY_DELAYS_MS = [1000, 3000] as const;
export const TIKWM_TIMEOUT_MS = 60_000;

export type SiftFormat = 'mp4' | 'mp3';
export type SiftQuality = 'nowm' | 'hd' | 'wm';
export type SiftNaming = 'id' | 'title';

export interface SiftOptions {
  format: SiftFormat;
  quality: SiftQuality;
  naming: SiftNaming;
}

export const DEFAULTS: SiftOptions = { format: 'mp4', quality: 'nowm', naming: 'id' };

export interface SiftPlan {
  canonical_url: string;
  video_id: string;
  provider: 'tikwm';
  title: string;
  author: string;
  duration_s: number | null;
  cover_url: string | null;
  variant: 'audio' | 'mp4_nowm' | 'mp4_hd' | 'mp4_wm';
  format: SiftFormat;
  filename: string;
  media_url: string;
  size: number | null;
}

export type SiftErrorCode =
  | 'E_INPUT'
  | 'E_PRIVATE'
  | 'E_GEO'
  | 'E_NOT_FOUND'
  | 'E_SLIDESHOW'
  | 'E_NO_AUDIO'
  | 'E_PROVIDER'
  | 'E_NETWORK'
  | 'E_RATE'
  | 'E_IO'
  | 'E_TOO_BIG'
  | 'E_CANCELLED';

export class SiftFailure extends Error {
  readonly code: SiftErrorCode;
  constructor(code: SiftErrorCode, message: string = code) {
    super(message);
    this.code = code;
  }
}

export type PyReply<T> = { ok: true; value: T } | { ok: false; code: string; message: string };

const KNOWN_CODES: ReadonlySet<string> = new Set<SiftErrorCode>([
  'E_INPUT',
  'E_PRIVATE',
  'E_GEO',
  'E_NOT_FOUND',
  'E_SLIDESHOW',
  'E_NO_AUDIO',
  'E_PROVIDER',
  'E_NETWORK',
  'E_RATE',
  'E_IO',
  'E_TOO_BIG',
  'E_CANCELLED',
]);

/** Mengurai balasan JSON dari inti Python; balasan rusak dianggap galat provider. */
export function parseReply<T>(json: string): T {
  let reply: PyReply<T>;
  try {
    reply = JSON.parse(json) as PyReply<T>;
  } catch {
    throw new SiftFailure('E_PROVIDER');
  }
  if (reply.ok) return reply.value;
  throw new SiftFailure(KNOWN_CODES.has(reply.code) ? (reply.code as SiftErrorCode) : 'E_PROVIDER', reply.message);
}

export function tikwmUrl(canonicalUrl: string): string {
  return `${TIKWM_API}?${new URLSearchParams({ url: canonicalUrl, hd: '1' }).toString()}`;
}

/** TikWM menjawab HTTP 200 dengan `code: -1` saat kena batas kecepatan. */
export function isRateLimitMessage(message: unknown): boolean {
  return typeof message === 'string' && /limit|too many|1 request/i.test(message);
}

export function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

export const retryDelayMs = (attempt: number): number | null => RETRY_DELAYS_MS[attempt] ?? null;

/**
 * Cek tanda tangan berkas sebelum disimpan: MP4 punya `ftyp` di byte 4–8,
 * audio boleh juga berawalan `ID3` atau frame MP3 (0xFFE_). Sama dengan `transfer` di Sift asli.
 */
export function looksLikeMedia(head: Uint8Array, audio: boolean): boolean {
  const ftyp = head.length >= 8 && head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70;
  if (ftyp) return true;
  if (!audio) return false;
  const id3 = head.length >= 3 && head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33;
  const frame = head.length >= 2 && head[0] === 0xff && (head[1] & 0xe0) === 0xe0;
  return id3 || frame;
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '';
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function variantLabel(variant: SiftPlan['variant'], lang: HomeLang): string {
  const id = lang === 'id';
  switch (variant) {
    case 'audio':
      return id ? 'Audio asli' : 'Original audio';
    case 'mp4_hd':
      return 'HD';
    case 'mp4_wm':
      return id ? 'Dengan watermark' : 'With watermark';
    default:
      return id ? 'Tanpa watermark' : 'No watermark';
  }
}

const MESSAGES: Record<HomeLang, Record<SiftErrorCode, string>> = {
  en: {
    E_INPUT: 'Paste a full TikTok link like tiktok.com/@name/video/123, or a short vm.tiktok.com link.',
    E_PRIVATE: 'This video is private or has been removed.',
    E_GEO: 'This video is not available in the provider’s region.',
    E_NOT_FOUND: 'The provider could not find this video.',
    E_SLIDESHOW: 'Photo slideshows are not supported, only videos.',
    E_NO_AUDIO: 'No separate audio track for this video. Save the MP4 instead.',
    E_PROVIDER: 'The download service sent a reply Sift could not use. Try again in a moment.',
    E_NETWORK: 'Could not reach the download service. Check your connection and try again.',
    E_RATE: 'The download service is busy. Wait a few seconds and try again.',
    E_IO: 'The download was cut off or is not a valid media file. Try again.',
    E_TOO_BIG: 'This file is larger than the 500 MB limit.',
    E_CANCELLED: 'Cancelled.',
  },
  id: {
    E_INPUT: 'Tempel tautan TikTok lengkap seperti tiktok.com/@nama/video/123, atau tautan pendek vm.tiktok.com.',
    E_PRIVATE: 'Video ini privat atau sudah dihapus.',
    E_GEO: 'Video ini tidak tersedia di wilayah penyedia layanan.',
    E_NOT_FOUND: 'Penyedia layanan tidak menemukan video ini.',
    E_SLIDESHOW: 'Slideshow foto belum didukung, hanya video.',
    E_NO_AUDIO: 'Video ini tidak punya trek audio terpisah. Simpan MP4-nya saja.',
    E_PROVIDER: 'Layanan unduh mengirim balasan yang tidak bisa dipakai Sift. Coba lagi sebentar lagi.',
    E_NETWORK: 'Tidak bisa menjangkau layanan unduh. Periksa koneksi lalu coba lagi.',
    E_RATE: 'Layanan unduh sedang sibuk. Tunggu beberapa detik lalu coba lagi.',
    E_IO: 'Unduhan terputus atau bukan berkas media yang valid. Coba lagi.',
    E_TOO_BIG: 'Berkas ini lebih besar dari batas 500 MB.',
    E_CANCELLED: 'Dibatalkan.',
  },
};

export const siftErrorMessage = (code: SiftErrorCode, lang: HomeLang): string => MESSAGES[lang][code];
