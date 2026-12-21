import type { HomeLang } from '../lib/homeCopy';
import { toolStorageKey } from './storage';

export const SIFT_VERSION = 'Basalt 1.3.0';
export const TIKWM_API = 'https://www.tikwm.com/api/';
/** Batas ukuran unduhan, sama dengan `max_bytes` bawaan di repo Sift. */
export const MAX_BYTES = 500_000_000;
/** Batas jumlah foto per album, sama dengan `max_photos` bawaan di repo Sift. */
export const MAX_PHOTOS = 100;
/** Batas piksel per gambar, sama dengan `max_image_pixels` bawaan di repo Sift. */
export const MAX_IMAGE_PIXELS = 50_000_000;
/** Batas riwayat metadata permanen di browser. */
export const MAX_HISTORY = 50;
/** Masa berlaku snapshot galeri foto (10 menit, sama dengan Basalt 1.3.0). */
export const GALLERY_TTL_MS = 10 * 60 * 1000;
/** TikWM membatasi satu permintaan per detik. */
export const MIN_GAP_MS = 1100;
export const RETRY_DELAYS_MS = [1000, 3000] as const;
export const TIKWM_TIMEOUT_MS = 60_000;

export const HISTORY_KEY = toolStorageKey('sift', 'history');

export type SiftMediaType = 'video' | 'photo';
export type SiftFormat = 'auto' | 'mp4' | 'mp3' | 'photo';
export type SiftFormatFilter = 'all' | 'mp4' | 'mp3' | 'photo';
export type SiftQuality = 'nowm' | 'hd' | 'wm';
export type SiftNaming = 'id' | 'title';
export type SiftDuplicatePolicy = 'auto' | 'reuse' | 'keep';
export type SiftDownloadStatus = 'downloaded' | 'reused';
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
  duplicate: SiftDuplicatePolicy;
}

export const DEFAULTS: SiftOptions = {
  format: 'auto',
  quality: 'nowm',
  naming: 'id',
  withAudio: false,
  duplicate: 'auto',
};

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
  formats_available?: ('mp4' | 'mp3' | 'photo')[];
  audio_available?: boolean;
  photo_count?: number;
  photo_total?: number;
  selected_photos?: number[];
  quality_status?: 'pending' | 'standard';
}

export interface SiftHistoryMember {
  name: string;
  role: 'video' | 'audio' | 'photo' | 'archive';
  bytes: number;
  sha256: string;
}

export interface SiftHistoryEntry {
  id: number;
  media_id: string;
  canonical_url: string;
  title: string;
  author: string;
  media_type: SiftMediaType;
  format: 'mp4' | 'mp3' | 'photo';
  variant: SiftPlan['variant'];
  filename: string;
  bytes: number;
  sha256: string;
  content_sha256: string;
  photo_count: number;
  photo_total?: number;
  selected_photos?: number[];
  with_audio: boolean;
  quality: SiftQuality;
  naming: SiftNaming;
  duration_s: number | null;
  cover_url: string | null;
  created_at: string;
  files: SiftHistoryMember[];
}

export type SiftErrorCode =
  | 'E_INPUT'
  | 'E_FORMAT'
  | 'E_SELECTION'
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
  'E_SELECTION',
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
 * Sama dengan `FORMATS` di `tkdl/photos.py` pada Sift Basalt 1.1.0+.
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

export function normalizePhotoIndices(indices: readonly number[], total: number): number[] {
  const unique = new Set<number>();
  for (const idx of indices) {
    if (Number.isInteger(idx) && idx >= 1 && idx <= total) unique.add(idx);
  }
  return Array.from(unique).sort((a, b) => a - b);
}

export function formatSelectionRange(indices: readonly number[]): string {
  const sorted = Array.from(new Set(indices.filter((n) => Number.isInteger(n) && n >= 1))).sort((a, b) => a - b);
  if (!sorted.length) return '';
  const ranges: string[] = [];
  let start = sorted[0];
  let end = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      ranges.push(start === end ? String(start) : `${start}–${end}`);
      start = sorted[i];
      end = sorted[i];
    }
  }
  ranges.push(start === end ? String(start) : `${start}–${end}`);
  return ranges.join(', ');
}

export function sameSelection(a: readonly number[] | undefined, b: readonly number[] | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export function resolveOutputFilename(plan: SiftPlan, singleExt?: SiftImageExt, selectedIndices?: readonly number[]): string {
  const count = selectedIndices ? selectedIndices.length : plan.photos.length;
  if (plan.format === 'photo' && count === 1 && !plan.with_audio && singleExt) {
    const isSubset = plan.photos.length > 1 && !!selectedIndices;
    if (isSubset) {
      const idx = String(selectedIndices[0]).padStart(3, '0');
      return plan.filename.replace(/\.zip$/i, `-${idx}.${singleExt}`);
    }
    return plan.filename.replace(/\.zip$/i, `.${singleExt}`);
  }
  return plan.filename;
}

/** Hitung SHA-256 hex (huruf kecil) memakai Web Crypto API. */
export async function sha256Hex(data: Uint8Array | ArrayBuffer): Promise<string> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  const view = new Uint8Array(digest);
  let out = '';
  for (let i = 0; i < view.length; i++) out += view[i].toString(16).padStart(2, '0');
  return out;
}

/** Canonical payload JSON untuk fingerprint album, selaras dengan `duplicates.album_fingerprint`. */
export function albumFingerprintPayload(members: readonly SiftHistoryMember[]): string {
  const normalized = members
    .filter((m) => m.role === 'photo' || m.role === 'audio')
    .map((m) => ({
      bytes: m.bytes,
      name: m.name,
      role: m.role,
      sha256: m.sha256,
    }));
  return JSON.stringify(normalized);
}

export async function computeAlbumFingerprint(members: readonly SiftHistoryMember[]): Promise<string> {
  return sha256Hex(new TextEncoder().encode(albumFingerprintPayload(members)));
}

/** Tambahkan suffix `-1`, `-2`, … untuk kebijakan duplicate `keep` (selaras dengan `same_name`). */
export function nextKeepFilename(filename: string, existingNames: Iterable<string>): string {
  const taken = new Set<string>();
  for (const name of existingNames) taken.add(name.toLowerCase());
  if (!taken.has(filename.toLowerCase())) return filename;
  const dot = filename.lastIndexOf('.');
  const base = dot > 0 ? filename.slice(0, dot) : filename;
  const ext = dot > 0 ? filename.slice(dot) : '';
  for (let i = 1; i < 10_000; i++) {
    const candidate = `${base}-${i}${ext}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `${base}-${Date.now()}${ext}`;
}

/** Cocokkan entri riwayat dengan permintaan saat ini (format, kualitas, audio, penamaan, indeks foto). */
export function matchesHistoryEntry(
  entry: SiftHistoryEntry,
  mediaId: string,
  opts: SiftOptions,
  mediaType?: SiftMediaType,
  selectedPhotos?: readonly number[],
): boolean {
  if (entry.media_id !== mediaId) return false;
  if (mediaType && entry.media_type !== mediaType) return false;
  const wantedFormat = opts.format === 'auto' ? (entry.media_type === 'photo' ? 'photo' : 'mp4') : opts.format;
  if (entry.format !== wantedFormat) return false;
  if (entry.naming !== opts.naming) return false;
  if (wantedFormat === 'mp4' && entry.quality !== opts.quality) return false;
  if (wantedFormat === 'photo') {
    if (entry.with_audio !== opts.withAudio) return false;
    if (selectedPhotos && selectedPhotos.length > 0) {
      const entrySelection =
        entry.selected_photos && entry.selected_photos.length > 0
          ? entry.selected_photos
          : entry.photo_count > 0
            ? Array.from({ length: entry.photo_count }, (_, i) => i + 1)
            : undefined;
      if (!sameSelection(entrySelection, selectedPhotos)) return false;
    }
  }
  return true;
}

export function previewOptionsKey(input: string, opts: SiftOptions): string {
  return JSON.stringify([input.trim(), opts.format, opts.quality, opts.naming, opts.withAudio]);
}

export function filterHistory(entries: readonly SiftHistoryEntry[], search: string, format: SiftFormatFilter): SiftHistoryEntry[] {
  const q = search.trim().toLowerCase();
  return entries.filter((entry) => {
    if (format !== 'all' && entry.format !== format) return false;
    if (!q) return true;
    return (
      entry.title.toLowerCase().includes(q) ||
      entry.author.toLowerCase().includes(q) ||
      entry.filename.toLowerCase().includes(q) ||
      entry.media_id.toLowerCase().includes(q)
    );
  });
}

export const formatShortHash = (hash: string): string => (hash.length > 12 ? hash.slice(0, 12) : hash);

export function formatHistoryDate(iso: string, lang: HomeLang): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function parseHistory(raw: string | null): SiftHistoryEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: SiftHistoryEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const e = item as Partial<SiftHistoryEntry>;
      if (
        typeof e.id !== 'number' ||
        typeof e.media_id !== 'string' ||
        typeof e.canonical_url !== 'string' ||
        typeof e.filename !== 'string' ||
        typeof e.sha256 !== 'string' ||
        (e.format !== 'mp4' && e.format !== 'mp3' && e.format !== 'photo')
      ) {
        continue;
      }
      const selected = Array.isArray(e.selected_photos)
        ? e.selected_photos.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1)
        : undefined;
      out.push({
        id: e.id,
        media_id: e.media_id,
        canonical_url: e.canonical_url,
        title: typeof e.title === 'string' ? e.title : '',
        author: typeof e.author === 'string' ? e.author : '',
        media_type: e.media_type === 'photo' ? 'photo' : 'video',
        format: e.format,
        variant: e.variant ?? (e.format === 'photo' ? 'photo_album' : e.format === 'mp3' ? 'audio' : 'mp4_nowm'),
        filename: e.filename,
        bytes: typeof e.bytes === 'number' && Number.isFinite(e.bytes) ? e.bytes : 0,
        sha256: e.sha256,
        content_sha256: typeof e.content_sha256 === 'string' ? e.content_sha256 : e.sha256,
        photo_count: typeof e.photo_count === 'number' ? e.photo_count : 0,
        ...(typeof e.photo_total === 'number' && Number.isInteger(e.photo_total) ? { photo_total: e.photo_total } : {}),
        ...(selected && selected.length > 0 ? { selected_photos: selected } : {}),
        with_audio: Boolean(e.with_audio),
        quality: e.quality === 'hd' || e.quality === 'wm' ? e.quality : 'nowm',
        naming: e.naming === 'title' ? 'title' : 'id',
        duration_s: typeof e.duration_s === 'number' ? e.duration_s : null,
        cover_url: typeof e.cover_url === 'string' ? e.cover_url : null,
        created_at: typeof e.created_at === 'string' ? e.created_at : new Date(0).toISOString(),
        files: Array.isArray(e.files)
          ? e.files.filter(
              (f): f is SiftHistoryMember =>
                !!f &&
                typeof f === 'object' &&
                typeof (f as SiftHistoryMember).name === 'string' &&
                typeof (f as SiftHistoryMember).bytes === 'number' &&
                typeof (f as SiftHistoryMember).sha256 === 'string' &&
                ((f as SiftHistoryMember).role === 'video' ||
                  (f as SiftHistoryMember).role === 'audio' ||
                  (f as SiftHistoryMember).role === 'photo' ||
                  (f as SiftHistoryMember).role === 'archive'),
            )
          : [],
      });
      if (out.length >= MAX_HISTORY) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function readHistory(): SiftHistoryEntry[] {
  try {
    return parseHistory(localStorage.getItem(HISTORY_KEY));
  } catch {
    return [];
  }
}

export function writeHistory(entries: readonly SiftHistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, MAX_HISTORY)));
  } catch {
    /* mode privat / kuota penuh: riwayat sesi tetap berjalan di memori */
  }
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
    E_SELECTION: 'Select at least one valid photo.',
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
    E_SELECTION: 'Pilih minimal satu foto yang valid.',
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
