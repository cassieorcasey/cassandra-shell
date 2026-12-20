import type { HomeLang } from '../lib/homeCopy';

export const SIFT_VERSION = 'Basalt 1.1.0';
export const TIKWM_API = 'https://www.tikwm.com/api/';
/** Batas ukuran unduhan, sama dengan `max_bytes` bawaan di repo Sift. */
export const MAX_BYTES = 500_000_000;
/** Batas jumlah foto per album, sama dengan `max_photos` bawaan di repo Sift. */
export const MAX_PHOTOS = 100;
/** Batas piksel per gambar, sama dengan `max_image_pixels` bawaan di repo Sift. */
export const MAX_IMAGE_PIXELS = 50_000_000;
/** TikWM membatasi satu permintaan per detik. */
export const MIN_GAP_MS = 1100;
export const RETRY_DELAYS_MS = [1000, 3000] as const;
export const TIKWM_TIMEOUT_MS = 60_000;

export type SiftMediaType = 'video' | 'photo';
export type SiftFormat = 'auto' | 'mp4' | 'mp3' | 'photo';
export type SiftQuality = 'nowm' | 'hd' | 'wm';
export type SiftNaming = 'id' | 'title';
export type SiftImageExt = 'jpg' | 'png' | 'webp';

export interface SiftPhoto {
  index: number;
  url: string;
}

export interface SiftOptions {
  format: SiftFormat;
  quality: SiftQuality;
  naming: SiftNaming;
  withAudio: boolean;
}

export const DEFAULTS: SiftOptions = { format: 'auto', quality: 'nowm', naming: 'id', withAudio: false };

export interface SiftPlan {
  canonical_url: string;
  video_id: string;
  provider: 'tikwm';
  media_type: SiftMediaType;
  title: string;
  author: string;
  duration_s: number | null;
  cover_url: string | null;
  variant: 'audio' | 'mp4_nowm' | 'mp4_hd' | 'mp4_wm' | 'photo_album';
  format: 'mp4' | 'mp3' | 'photo';
  filename: string;
  media_url: string;
  size: number | null;
  photos: SiftPhoto[];
  audio_url: string | null;
  with_audio: boolean;
}

export type SiftErrorCode =
  | 'E_INPUT'
  | 'E_FORMAT'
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
  'E_FORMAT',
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

/**
 * Deteksi format foto (JPEG, PNG, WebP) dari magic bytes.
 * Sama dengan `FORMATS` di `tkdl/photos.py` pada Sift Basalt 1.1.0.
 */
export function detectImageExt(head: Uint8Array): SiftImageExt | null {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpg';
  if (
    head.length >= 8 &&
    head[0] === 0x89 &&
    head[1] === 0x50 &&
    head[2] === 0x4e &&
    head[3] === 0x47 &&
    head[4] === 0x0d &&
    head[5] === 0x0a &&
    head[6] === 0x1a &&
    head[7] === 0x0a
  ) {
    return 'png';
  }
  if (
    head.length >= 12 &&
    head[0] === 0x52 &&
    head[1] === 0x49 &&
    head[2] === 0x46 &&
    head[3] === 0x46 &&
    head[8] === 0x57 &&
    head[9] === 0x45 &&
    head[10] === 0x42 &&
    head[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

export function imageMimeType(ext: SiftImageExt): string {
  switch (ext) {
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    default:
      return 'image/jpeg';
  }
}

export function formatPhotoMemberName(index: number, ext: SiftImageExt): string {
  return `${String(index).padStart(3, '0')}.${ext}`;
}

export function resolveOutputFilename(plan: SiftPlan, singleExt?: SiftImageExt): string {
  if (plan.format === 'photo' && plan.photos.length === 1 && !plan.with_audio && singleExt) {
    return plan.filename.replace(/\.zip$/i, `.${singleExt}`);
  }
  return plan.filename;
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '';
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function variantLabel(variant: SiftPlan['variant'], lang: HomeLang, photoCount?: number): string {
  const id = lang === 'id';
  switch (variant) {
    case 'audio':
      return id ? 'Audio asli' : 'Original audio';
    case 'photo_album': {
      const n = photoCount ?? 0;
      if (n <= 1) return id ? '1 foto' : '1 photo';
      return id ? `${n} foto` : `${n} photos`;
    }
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
    E_INPUT: 'Paste a TikTok /video/ or /photo/ link, or a short vm.tiktok.com link.',
    E_FORMAT: 'That format does not match this post. Pick Auto to detect it.',
    E_PRIVATE: 'This post is private or has been removed.',
    E_GEO: 'This post is not available in the provider’s region.',
    E_NOT_FOUND: 'The provider could not find this post.',
    E_SLIDESHOW: 'Photo slideshows are not supported in this mode.',
    E_NO_AUDIO: 'No separate audio track for this post.',
    E_PROVIDER: 'Provider returned an unusable reply. Try again shortly.',
    E_NETWORK: 'Could not reach the download service. Check your connection.',
    E_RATE: 'Provider is busy. Wait a few seconds and try again.',
    E_IO: 'Download was cut off or invalid. Try again.',
    E_TOO_BIG: 'This download exceeds the 500 MB limit.',
    E_CANCELLED: 'Cancelled.',
  },
  id: {
    E_INPUT: 'Tempel tautan TikTok /video/, /photo/, atau vm.tiktok.com.',
    E_FORMAT: 'Format tidak cocok dengan postingan ini. Pilih Otomatis.',
    E_PRIVATE: 'Postingan ini privat atau sudah dihapus.',
    E_GEO: 'Postingan ini tidak tersedia di wilayah penyedia.',
    E_NOT_FOUND: 'Penyedia tidak menemukan postingan ini.',
    E_SLIDESHOW: 'Slideshow foto tidak didukung pada mode ini.',
    E_NO_AUDIO: 'Postingan ini tidak punya trek audio terpisah.',
    E_PROVIDER: 'Balasan penyedia tidak bisa dipakai. Coba lagi sebentar.',
    E_NETWORK: 'Tidak bisa menjangkau layanan unduh. Periksa koneksi.',
    E_RATE: 'Penyedia sedang sibuk. Tunggu beberapa detik lalu coba lagi.',
    E_IO: 'Unduhan terputus atau tidak valid. Coba lagi.',
    E_TOO_BIG: 'Unduhan melebihi batas 500 MB.',
    E_CANCELLED: 'Dibatalkan.',
  },
};

export const siftErrorMessage = (code: SiftErrorCode, lang: HomeLang): string => MESSAGES[lang][code];
