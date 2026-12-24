import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Icon } from '../components/ui/Icon';
import type { HomeLang } from '../lib/homeCopy';
import { formatBytes } from './chop';
import {
  avSyncLabel,
  DEFAULTS,
  filterHistory,
  formatDuration,
  formatFidelitySummary,
  formatHistoryDate,
  formatSelectionRange,
  formatShortHash,
  formatTransferSummary,
  GALLERY_TTL_MS,
  matchesHistoryEntry,
  MAX_HISTORY,
  nextKeepFilename,
  normalizePhotoIndices,
  previewOptionsKey,
  readHistory,
  sameSelection,
  siftErrorMessage,
  SiftFailure,
  variantLabel,
  writeHistory,
  type SiftAvSync,
  type SiftCandidateAlias,
  type SiftDownloadStatus,
  type SiftDuplicatePolicy,
  type SiftErrorCode,
  type SiftFidelityReport,
  type SiftFormatFilter,
  type SiftFrameIntegrity,
  type SiftHistoryEntry,
  type SiftIntegrityStatus,
  type SiftNaming,
  type SiftOptions,
  type SiftPlan,
  type SiftQuality,
  type SiftQualityStatus,
  type SiftSelectionMode,
  type SiftTimeline,
  type SiftTransferStats,
  type SiftWarning,
} from './sift';
import {
  buildComparisonSession,
  downloadClip,
  downloadSourceFidelity,
  ensureSiftEngine,
  finalizeComparisonSelection,
  resolveClip,
  retrySiftEngine,
  siftEngineStatus,
  subscribeSiftEngine,
  verifyBlobSha256,
  type ComparisonSessionHandle,
} from './siftEngine';
import { useReportWorkerStatus } from './workerStatusBus';

// Memakai kelas `chop-*` karena Sift satu keluarga dengan Chop (Media Tools): kartu, segmen, dan daftar yang sama.

interface SavedItem {
  id: number;
  historyId: number;
  plan: SiftPlan;
  blob: Blob;
  filename: string;
  sha256: string;
  contentSha256: string;
  status: SiftDownloadStatus;
  opts: SiftOptions;
  selectedPhotos?: number[];
  qualityStatus?: SiftQualityStatus;
  integrityStatus?: SiftIntegrityStatus;
  selectionMode?: SiftSelectionMode;
  selectedCandidateId?: string;
  recommendedCandidateId?: string;
  aliases?: SiftCandidateAlias[];
  avSync?: SiftAvSync;
  frameIntegrity?: SiftFrameIntegrity;
  timeline?: SiftTimeline;
  transfer?: SiftTransferStats;
  warnings?: SiftWarning[];
  fidelity?: SiftFidelityReport;
}

interface PreviewState {
  plan: SiftPlan;
  key: string;
  createdAt: number;
}

type Phase = 'idle' | 'lookup' | 'preview' | 'download' | 'compare';
type View = 'download' | 'history';
type VerifyState = 'checking' | 'ok' | 'mismatch';

const SESSION_LIMIT = 8;

const COPY = {
  en: {
    loadFailed: 'Could not load the Sift engine.',
    tryAgain: 'Try again',
    viewAria: 'Sift views',
    tabDownload: 'Download',
    tabHistory: (n: number) => `History (${n})`,
    areaAria: 'TikTok link',
    title: 'Save a TikTok',
    sub: 'Public videos & photo posts',
    linkLabel: 'TikTok link',
    placeholder: 'tiktok.com/@name/video/…',
    paste: 'Paste',
    pasteAria: 'Paste a link from the clipboard',
    settingsAria: 'Download settings',
    format: 'Format',
    formats: [
      { id: 'auto', label: 'Auto' },
      { id: 'mp4', label: 'MP4' },
      { id: 'mp3', label: 'MP3' },
      { id: 'photo', label: 'Photos' },
    ],
    quality: 'Quality',
    qualities: [
      { id: 'nowm', label: 'Standard' },
      { id: 'hd', label: 'HD' },
      { id: 'source', label: 'Source' },
      { id: 'wm', label: 'WM' },
    ],
    includeAudio: 'Include audio',
    withAudioMeta: '+ audio',
    moreOptions: 'More options',
    naming: 'File name',
    namings: [
      { id: 'id', label: 'Author + ID' },
      { id: 'title', label: 'Video title' },
    ],
    duplicate: 'Duplicates',
    duplicates: [
      { id: 'auto', label: 'Auto' },
      { id: 'reuse', label: 'Reuse' },
      { id: 'keep', label: 'Keep' },
    ],
    save: { auto: 'Save', mp4: 'Save video', mp3: 'Save audio', photo: 'Save photos' },
    saveSelected: (n: number) => (n === 0 ? 'Select photos' : n === 1 ? 'Save 1 photo' : `Save ${n} photos`),
    preview: 'Preview',
    previewing: 'Loading…',
    lookup: 'Looking up…',
    inspecting: 'Checking source…',
    downloading: (pct: number | null, loaded: string) => (pct === null ? `Downloading ${loaded}…` : `Downloading ${pct}%`),
    cancel: 'Cancel',
    progressAria: 'Download progress',
    previewTitle: 'Preview',
    galleryAria: 'Select photos',
    selectAll: 'Select all',
    clearSelection: 'Clear',
    photoAlt: (n: number) => `Photo ${n}`,
    stale: 'Outdated',
    pendingQuality: 'Quality pending',
    sourceVerified: 'Source Verified',
    integrityFailed: 'Integrity failed',
    qualityDetails: 'Quality details',
    sourceReused: 'SOURCE_REUSED',
    sourceReusedNote: 'SOURCE_REUSED · Verified copy reused without re-downloading.',
    candidatesChecked: (n: number) => `Candidates: ${n}`,
    resumeLabel: 'Resume MP4 transfers',
    compare: 'Compare',
    comparing: 'Comparing…',
    compareTitle: 'Compare quality',
    compareMeta: (id: string, mins: number) => `Post ${id} · ${mins} min`,
    recommended: 'Recommended',
    saveSelectedCandidate: 'Save selected',
    manualSelection: 'Manual selection',
    avTimingLabel: 'AV timing',
    frameAuditLabel: 'Frame audit',
    timelineGaps: (gaps: number, maxMs: number | null) =>
      maxMs !== null ? `Gaps: ${gaps} (max ${maxMs} ms)` : `Gaps: ${gaps}`,
    aliasLabel: 'Aliases',
    previouslySaved: 'Saved before',
    reused: 'Reused',
    saved: 'Saved',
    listAria: 'Saved this session',
    savedTitle: 'Saved this session',
    saveAgain: 'Save again',
    saveAgainAria: (name: string) => `Save ${name} again`,
    downloadAgain: 'Download again',
    reuse: 'Reuse',
    coverAlt: (name: string) => `Cover of ${name}`,
    note: 'Original audio · metadata saved locally',
    untitled: 'Untitled post',
    searchPlaceholder: 'Search title, author, ID…',
    filterAria: 'Filter history format',
    filters: [
      { id: 'all', label: 'All' },
      { id: 'mp4', label: 'MP4' },
      { id: 'mp3', label: 'MP3' },
      { id: 'photo', label: 'Photos' },
    ],
    emptyHistory: 'No downloads yet.',
    inSession: 'In session',
    earlier: 'Earlier',
    details: 'Details',
    hide: 'Hide',
    loadLink: 'Load link',
    verify: 'Verify SHA-256',
    verifying: 'Checking…',
    verified: 'SHA-256 verified',
    mismatch: 'Hash mismatch',
    clearHistory: 'Clear',
  },
  id: {
    loadFailed: 'Gagal memuat mesin Sift.',
    tryAgain: 'Coba lagi',
    viewAria: 'Tampilan Sift',
    tabDownload: 'Unduh',
    tabHistory: (n: number) => `Riwayat (${n})`,
    areaAria: 'Tautan TikTok',
    title: 'Simpan TikTok',
    sub: 'Video & postingan foto publik',
    linkLabel: 'Tautan TikTok',
    placeholder: 'tiktok.com/@nama/video/…',
    paste: 'Tempel',
    pasteAria: 'Tempel tautan dari papan klip',
    settingsAria: 'Pengaturan unduhan',
    format: 'Format',
    formats: [
      { id: 'auto', label: 'Otomatis' },
      { id: 'mp4', label: 'MP4' },
      { id: 'mp3', label: 'MP3' },
      { id: 'photo', label: 'Foto' },
    ],
    quality: 'Kualitas',
    qualities: [
      { id: 'nowm', label: 'Standar' },
      { id: 'hd', label: 'HD' },
      { id: 'source', label: 'Source' },
      { id: 'wm', label: 'WM' },
    ],
    includeAudio: 'Sertakan audio',
    withAudioMeta: '+ audio',
    moreOptions: 'Opsi lain',
    naming: 'Nama berkas',
    namings: [
      { id: 'id', label: 'Kreator + ID' },
      { id: 'title', label: 'Judul video' },
    ],
    duplicate: 'Duplikat',
    duplicates: [
      { id: 'auto', label: 'Otomatis' },
      { id: 'reuse', label: 'Ulang' },
      { id: 'keep', label: 'Baru' },
    ],
    save: { auto: 'Simpan', mp4: 'Simpan video', mp3: 'Simpan audio', photo: 'Simpan foto' },
    saveSelected: (n: number) => (n === 0 ? 'Pilih foto' : n === 1 ? 'Simpan 1 foto' : `Simpan ${n} foto`),
    preview: 'Pratinjau',
    previewing: 'Memuat…',
    lookup: 'Mencari…',
    inspecting: 'Memeriksa sumber…',
    downloading: (pct: number | null, loaded: string) => (pct === null ? `Mengunduh ${loaded}…` : `Mengunduh ${pct}%`),
    cancel: 'Batal',
    progressAria: 'Progres unduhan',
    previewTitle: 'Pratinjau',
    galleryAria: 'Pilih foto',
    selectAll: 'Pilih semua',
    clearSelection: 'Hapus',
    photoAlt: (n: number) => `Foto ${n}`,
    stale: 'Kedaluwarsa',
    pendingQuality: 'Kualitas pending',
    sourceVerified: 'Source Verified',
    integrityFailed: 'Integritas gagal',
    qualityDetails: 'Detail kualitas',
    sourceReused: 'SOURCE_REUSED',
    sourceReusedNote: 'SOURCE_REUSED · Salinan terverifikasi dipakai ulang tanpa unduh ulang.',
    candidatesChecked: (n: number) => `Kandidat: ${n}`,
    resumeLabel: 'Resume transfer MP4',
    compare: 'Bandingkan',
    comparing: 'Membandingkan…',
    compareTitle: 'Bandingkan kualitas',
    compareMeta: (id: string, mins: number) => `Postingan ${id} · ${mins} mnt`,
    recommended: 'Rekomendasi',
    saveSelectedCandidate: 'Simpan pilihan',
    manualSelection: 'Pilihan manual',
    avTimingLabel: 'Timing AV',
    frameAuditLabel: 'Audit frame',
    timelineGaps: (gaps: number, maxMs: number | null) =>
      maxMs !== null ? `Gap: ${gaps} (maks ${maxMs} ms)` : `Gap: ${gaps}`,
    aliasLabel: 'Alias',
    previouslySaved: 'Pernah disimpan',
    reused: 'Digunakan ulang',
    saved: 'Tersimpan',
    listAria: 'Tersimpan sesi ini',
    savedTitle: 'Tersimpan sesi ini',
    saveAgain: 'Simpan lagi',
    saveAgainAria: (name: string) => `Simpan ${name} lagi`,
    downloadAgain: 'Unduh ulang',
    reuse: 'Pakai ulang',
    coverAlt: (name: string) => `Sampul ${name}`,
    note: 'Audio asli · metadata tersimpan lokal',
    untitled: 'Postingan tanpa judul',
    searchPlaceholder: 'Cari judul, kreator, ID…',
    filterAria: 'Filter format riwayat',
    filters: [
      { id: 'all', label: 'Semua' },
      { id: 'mp4', label: 'MP4' },
      { id: 'mp3', label: 'MP3' },
      { id: 'photo', label: 'Foto' },
    ],
    emptyHistory: 'Belum ada riwayat.',
    inSession: 'Di sesi ini',
    earlier: 'Sebelumnya',
    details: 'Detail',
    hide: 'Tutup',
    loadLink: 'Muat tautan',
    verify: 'Verifikasi SHA-256',
    verifying: 'Memeriksa…',
    verified: 'SHA-256 cocok',
    mismatch: 'Hash tidak cocok',
    clearHistory: 'Hapus',
  },
} as const;

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function nextHistoryId(entries: readonly SiftHistoryEntry[]): number {
  let max = 0;
  for (const e of entries) if (e.id > max) max = e.id;
  return max + 1;
}

const nowMs = () => Date.now();

export function SiftTool({ lang = 'en' }: { lang?: HomeLang } = {}) {
  const status = useSyncExternalStore(subscribeSiftEngine, siftEngineStatus);
  useReportWorkerStatus('sift', status, retrySiftEngine);
  const copy = COPY[lang];
  const uid = useId();
  const [view, setView] = useState<View>('download');
  const [input, setInput] = useState('');
  const [opts, setOpts] = useState<SiftOptions>(DEFAULTS);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<{ loaded: number; total: number | null }>({ loaded: 0, total: null });
  const [error, setError] = useState<SiftErrorCode | null>(null);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [selectedPhotos, setSelectedPhotos] = useState<number[]>([]);
  const [comparison, setComparison] = useState<{ handle: ComparisonSessionHandle; key: string } | null>(null);
  const [chosenCandidate, setChosenCandidate] = useState('');
  const [items, setItems] = useState<SavedItem[]>([]);
  const [history, setHistory] = useState<SiftHistoryEntry[]>(() => readHistory());
  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState<SiftFormatFilter>('all');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [verifyMap, setVerifyMap] = useState<Record<number, VerifyState>>({});
  const abortRef = useRef<AbortController | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    ensureSiftEngine();
    return () => abortRef.current?.abort();
  }, []);

  const persistHistory = (next: SiftHistoryEntry[]) => {
    const trimmed = next.slice(0, MAX_HISTORY);
    setHistory(trimmed);
    writeHistory(trimmed);
  };

  const sessionByHistoryId = new Map<number, SavedItem>();
  for (const item of items) sessionByHistoryId.set(item.historyId, item);

  const running = phase !== 'idle';
  const currentKey = previewOptionsKey(input, opts);
  const compareKey = `${input.trim()}|${opts.format}|${opts.naming}`;
  const comparisonActive = !!comparison && comparison.key === compareKey;
  const previewStale = !!preview && preview.key !== currentKey;
  const galleryActive = !!preview && !previewStale && preview.plan.format === 'photo' && preview.plan.photos.length > 1;
  const normalizedSelection = galleryActive ? normalizePhotoIndices(selectedPhotos, preview!.plan.photos.length) : [];
  const selectionEmpty = galleryActive && normalizedSelection.length === 0;
  const canRun = !running && input.trim().length > 0 && status !== 'failed';
  const canSave = canRun && !selectionEmpty;

  const findReusableSessionItem = (
    mediaId: string,
    mediaType: SiftPlan['media_type'],
    effectiveOpts: SiftOptions,
    chosenIndices?: readonly number[],
  ): SavedItem | undefined => {
    for (const entry of history) {
      if (!matchesHistoryEntry(entry, mediaId, effectiveOpts, mediaType, chosenIndices)) continue;
      const live = sessionByHistoryId.get(entry.id);
      if (live) return live;
    }
    return undefined;
  };

  const togglePhoto = (idx: number) => {
    setSelectedPhotos((prev) => (prev.includes(idx) ? prev.filter((n) => n !== idx) : [...prev, idx].sort((a, b) => a - b)));
  };

  const runPreview = async () => {
    if (!canRun) return;
    const ctl = new AbortController();
    abortRef.current = ctl;
    setError(null);
    setPhase('preview');
    try {
      const plan = await resolveClip(input, opts, ctl.signal);
      setPreview({ plan, key: previewOptionsKey(input, opts), createdAt: nowMs() });
      setSelectedPhotos(plan.format === 'photo' ? plan.photos.map((p) => p.index) : []);
    } catch (err) {
      const code = err instanceof SiftFailure ? err.code : 'E_PROVIDER';
      if (code !== 'E_CANCELLED') setError(code);
    } finally {
      if (abortRef.current === ctl) abortRef.current = null;
      setPhase('idle');
    }
  };

  const runDownload = async (overrideOpts?: SiftOptions, overrideInput?: string, overrideSelection?: readonly number[]) => {
    const targetInput = overrideInput ?? input;
    const activeOpts = overrideOpts ?? opts;
    if (running || !targetInput.trim() || status === 'failed') return;

    const ctl = new AbortController();
    abortRef.current = ctl;
    setError(null);
    setPhase('lookup');
    setProgress({ loaded: 0, total: null });
    try {
      const key = previewOptionsKey(targetInput, activeOpts);
      const snapshotFresh = !!preview && preview.key === key && nowMs() - preview.createdAt < GALLERY_TTL_MS;
      const plan = snapshotFresh ? preview.plan : await resolveClip(targetInput, activeOpts, ctl.signal);
      const isDirectRetry = !!overrideSelection || !!overrideInput;

      // Basalt 1.4.0: membuka galeri dulu saat pengguna langsung klik Simpan pada postingan multi-foto
      if (!isDirectRetry && !snapshotFresh && plan.format === 'photo' && plan.photos.length > 1) {
        setPreview({ plan, key, createdAt: nowMs() });
        setSelectedPhotos(plan.photos.map((p) => p.index));
        return;
      }

      if (!snapshotFresh) {
        setPreview({ plan, key, createdAt: nowMs() });
        setSelectedPhotos(plan.format === 'photo' ? plan.photos.map((p) => p.index) : []);
      }

      const chosenIndices =
        plan.format === 'photo'
          ? overrideSelection
            ? normalizePhotoIndices(overrideSelection, plan.photos.length)
            : snapshotFresh && plan.photos.length > 1
              ? normalizePhotoIndices(selectedPhotos, plan.photos.length)
              : plan.photos.map((p) => p.index)
          : undefined;

      if (plan.format === 'photo' && (!chosenIndices || chosenIndices.length === 0)) {
        setError('E_SELECTION');
        return;
      }

      const isSourceMode = plan.format === 'mp4' && activeOpts.quality === 'source';

      if (activeOpts.duplicate !== 'keep') {
        const existing = findReusableSessionItem(plan.video_id, plan.media_type, activeOpts, chosenIndices);
        if (existing) {
          const verified = await verifyBlobSha256(existing.blob, existing.sha256);
          if (verified) {
            triggerDownload(existing.blob, existing.filename);
            const reuseWarnings: SiftWarning[] = isSourceMode
              ? Array.from(new Set([...(existing.warnings ?? []), 'SOURCE_REUSED' as const]))
              : [...(existing.warnings ?? [])];
            setItems((prev) =>
              [
                { ...existing, id: ++seq.current, status: 'reused' as const, warnings: reuseWarnings },
                ...prev.filter((it) => it.id !== existing.id),
              ].slice(0, SESSION_LIMIT),
            );
            return;
          }
          if (isSourceMode) {
            persistHistory(
              history.map((h) => (h.id === existing.historyId ? { ...h, integrity_status: 'failed' as const } : h)),
            );
          }
        }
      }

      setPhase('download');
      setProgress({ loaded: 0, total: plan.size });
      const result = isSourceMode
        ? await downloadSourceFidelity(
            plan,
            (loaded, total) => setProgress({ loaded, total: total ?? plan.size }),
            ctl.signal,
            lang,
            activeOpts.resume ?? true,
          )
        : await downloadClip(
            plan,
            (loaded, total) => setProgress({ loaded, total: total ?? plan.size }),
            ctl.signal,
            chosenIndices,
            activeOpts.resume ?? true,
          );

      if (activeOpts.duplicate === 'auto') {
        const match = items.find(
          (it) =>
            it.contentSha256 === result.contentSha256 &&
            it.plan.video_id === plan.video_id &&
            it.plan.format === plan.format &&
            it.plan.with_audio === plan.with_audio &&
            (plan.format !== 'photo' || sameSelection(it.selectedPhotos, chosenIndices)) &&
            (!isSourceMode || it.integrityStatus === 'source_verified'),
        );
        if (match) {
          triggerDownload(match.blob, match.filename);
          const reuseWarnings: SiftWarning[] = isSourceMode
            ? Array.from(new Set([...(match.warnings ?? []), 'SOURCE_REUSED' as const]))
            : [...(match.warnings ?? [])];
          setItems((prev) =>
            [
              { ...match, id: ++seq.current, status: 'reused' as const, warnings: reuseWarnings },
              ...prev.filter((it) => it.id !== match.id),
            ].slice(0, SESSION_LIMIT),
          );
          return;
        }
      }

      recordSavedResult(plan, activeOpts, result, chosenIndices);
    } catch (err) {
      const code = err instanceof SiftFailure ? err.code : 'E_PROVIDER';
      if (code !== 'E_CANCELLED') setError(code);
    } finally {
      if (abortRef.current === ctl) abortRef.current = null;
      setPhase('idle');
    }
  };

  const recordSavedResult = (
    plan: SiftPlan,
    activeOpts: SiftOptions,
    result: Awaited<ReturnType<typeof downloadClip>>,
    chosenIndices?: number[],
  ) => {
    const takenNames = [...history.map((h) => h.filename), ...items.map((it) => it.filename)];
    const filename = activeOpts.duplicate === 'keep' ? nextKeepFilename(result.filename, takenNames) : result.filename;
    const historyId = nextHistoryId(history);
    const effectivePlan: SiftPlan = result.selectedVariant ? { ...plan, variant: result.selectedVariant } : plan;
    const entry: SiftHistoryEntry = {
      id: historyId,
      media_id: effectivePlan.video_id,
      canonical_url: effectivePlan.canonical_url,
      title: effectivePlan.title,
      author: effectivePlan.author,
      media_type: effectivePlan.media_type,
      format: effectivePlan.format,
      variant: effectivePlan.variant,
      filename,
      bytes: result.blob.size,
      sha256: result.sha256,
      content_sha256: result.contentSha256,
      photo_count: chosenIndices ? chosenIndices.length : effectivePlan.photos.length,
      ...(effectivePlan.format === 'photo' ? { photo_total: effectivePlan.photos.length, selected_photos: chosenIndices } : {}),
      with_audio: effectivePlan.with_audio,
      quality: activeOpts.quality,
      quality_requested: activeOpts.quality,
      ...(result.qualityStatus ? { quality_status: result.qualityStatus } : {}),
      ...(result.integrityStatus ? { integrity_status: result.integrityStatus } : {}),
      ...(result.fidelityScanStatus ? { fidelity_scan_status: result.fidelityScanStatus } : {}),
      ...(result.originalStatus ? { original_status: result.originalStatus } : {}),
      ...(result.selectionMode ? { selection_mode: result.selectionMode } : {}),
      ...(result.selectedCandidateId ? { selected_candidate_id: result.selectedCandidateId } : {}),
      ...(result.recommendedCandidateId ? { recommended_candidate_id: result.recommendedCandidateId } : {}),
      ...(result.aliases && result.aliases.length > 0 ? { aliases: result.aliases } : {}),
      ...(result.avSync ? { av_sync: result.avSync } : {}),
      ...(result.frameIntegrity ? { frame_integrity: result.frameIntegrity } : {}),
      ...(result.timeline ? { timeline: result.timeline } : {}),
      ...(result.transfer ? { transfer: result.transfer } : {}),
      ...(result.warnings && result.warnings.length > 0 ? { warnings: result.warnings } : {}),
      ...(result.fidelity ? { fidelity: result.fidelity } : {}),
      naming: activeOpts.naming,
      duration_s: effectivePlan.duration_s,
      cover_url: effectivePlan.cover_url,
      created_at: new Date().toISOString(),
      files: result.members,
    };
    triggerDownload(result.blob, filename);
    persistHistory([entry, ...history]);
    setItems((prev) =>
      [
        {
          id: ++seq.current,
          historyId,
          plan: effectivePlan,
          blob: result.blob,
          filename,
          sha256: result.sha256,
          contentSha256: result.contentSha256,
          status: 'downloaded' as const,
          opts: activeOpts,
          selectedPhotos: chosenIndices,
          qualityStatus: result.qualityStatus,
          integrityStatus: result.integrityStatus,
          selectionMode: result.selectionMode,
          selectedCandidateId: result.selectedCandidateId,
          recommendedCandidateId: result.recommendedCandidateId,
          aliases: result.aliases,
          avSync: result.avSync,
          frameIntegrity: result.frameIntegrity,
          timeline: result.timeline,
          transfer: result.transfer,
          warnings: result.warnings,
          fidelity: result.fidelity,
        },
        ...prev,
      ].slice(0, SESSION_LIMIT),
    );
  };

  const runCompare = async () => {
    if (!canRun) return;
    const compareOpts: SiftOptions = { ...opts, format: 'mp4', quality: 'source' };
    const ctl = new AbortController();
    abortRef.current = ctl;
    setError(null);
    setPhase('compare');
    setProgress({ loaded: 0, total: null });
    try {
      const plan = await resolveClip(input, compareOpts, ctl.signal);
      const handle = await buildComparisonSession(
        plan,
        (loaded, total) => setProgress({ loaded, total: total ?? plan.size }),
        ctl.signal,
        compareOpts,
        lang,
      );
      setComparison({ handle, key: compareKey });
      setChosenCandidate(handle.session.recommended_id);
      setPreview({ plan, key: previewOptionsKey(input, opts), createdAt: nowMs() });
    } catch (err) {
      const code = err instanceof SiftFailure ? err.code : 'E_PROVIDER';
      if (code !== 'E_CANCELLED') setError(code);
    } finally {
      if (abortRef.current === ctl) abortRef.current = null;
      setPhase('idle');
    }
  };

  const cancelComparison = () => {
    setComparison(null);
    setChosenCandidate('');
  };

  const publishComparison = async () => {
    if (!comparison || !chosenCandidate || running) return;
    const compareOpts: SiftOptions = { ...opts, format: 'mp4', quality: 'source' };
    try {
      const result = await finalizeComparisonSelection(comparison.handle, chosenCandidate, lang);
      recordSavedResult(comparison.handle.plan, compareOpts, result);
      setComparison(null);
      setChosenCandidate('');
    } catch (err) {
      const code = err instanceof SiftFailure ? err.code : 'E_COMPARISON_STALE';
      setError(code);
      if (code === 'E_COMPARISON_STALE') {
        setComparison(null);
        setChosenCandidate('');
      }
    }
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) setInput(text.trim());
    } catch {
      /* izin papan klip ditolak: pengguna tetap bisa menempel manual */
    }
  };

  const verifyEntry = async (entry: SiftHistoryEntry) => {
    const live = sessionByHistoryId.get(entry.id);
    if (!live) return;
    setVerifyMap((m) => ({ ...m, [entry.id]: 'checking' }));
    const ok = await verifyBlobSha256(live.blob, entry.sha256);
    setVerifyMap((m) => ({ ...m, [entry.id]: ok ? 'ok' : 'mismatch' }));
    if (!ok) {
      persistHistory(history.map((h) => (h.id === entry.id ? { ...h, integrity_status: 'failed' as const } : h)));
    }
  };

  const loadEntryToForm = (entry: SiftHistoryEntry) => {
    setInput(entry.canonical_url);
    setOpts({
      format: entry.format,
      quality: entry.quality,
      naming: entry.naming,
      withAudio: entry.with_audio,
      duplicate: 'auto',
      resume: opts.resume ?? true,
    });
    setPreview(null);
    setComparison(null);
    setChosenCandidate('');
    setSelectedPhotos([]);
    setError(null);
    setView('download');
  };

  const setQuality = (quality: SiftQuality) => setOpts((o) => ({ ...o, quality }));
  const setNaming = (naming: SiftNaming) => setOpts((o) => ({ ...o, naming }));
  const setDuplicate = (duplicate: SiftDuplicatePolicy) => setOpts((o) => ({ ...o, duplicate }));
  const showQuality = opts.format === 'auto' || opts.format === 'mp4';
  const showAudioOption = opts.format === 'photo';
  const pct = progress.total ? Math.min(100, Math.round((progress.loaded / progress.total) * 100)) : null;
  const actionLabel =
    phase === 'preview'
      ? copy.previewing
      : phase === 'lookup'
        ? copy.lookup
        : phase === 'compare'
          ? copy.comparing
          : phase === 'download'
            ? copy.downloading(pct, formatBytes(progress.loaded))
            : galleryActive
              ? copy.saveSelected(normalizedSelection.length)
              : copy.save[opts.format];

  const previewMatches = preview
    ? history.filter((entry) =>
        matchesHistoryEntry(
          entry,
          preview.plan.video_id,
          opts,
          preview.plan.media_type,
          galleryActive && normalizedSelection.length > 0 ? normalizedSelection : undefined,
        ),
      )
    : [];
  const previewLive = previewMatches.map((entry) => sessionByHistoryId.get(entry.id)).find(Boolean) ?? null;
  const filteredHistory = filterHistory(history, search, formatFilter);

  return (
    <div className="chop-scroll" lang={lang}>
      <div className="chop">
        {status === 'failed' && (
          <div className="chop-runtime is-failed" role="alert">
            <span className="chop-dot" aria-hidden />
            <span>{copy.loadFailed}</span>
            <button type="button" className="chop-retry" onClick={retrySiftEngine}>
              {copy.tryAgain}
            </button>
          </div>
        )}

        <div className="sift-tabs">
          <div className="chop-seg" role="group" aria-label={copy.viewAria}>
            <button type="button" aria-pressed={view === 'download'} onClick={() => setView('download')}>
              {copy.tabDownload}
            </button>
            <button type="button" aria-pressed={view === 'history'} onClick={() => setView('history')}>
              {copy.tabHistory(history.length)}
            </button>
          </div>
        </div>

        {view === 'download' ? (
          <>
            <section className={`chop-drop${running ? ' is-busy' : ''}`} aria-label={copy.areaAria}>
              <div className="chop-drop-copy">
                <strong>{copy.title}</strong>
                <span>{copy.sub}</span>
              </div>
              <label className="sr-only" htmlFor={`${uid}-url`}>
                {copy.linkLabel}
              </label>
              <div className="sift-url-field">
                <input
                  id={`${uid}-url`}
                  className="chop-text"
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  placeholder={copy.placeholder}
                  value={input}
                  disabled={running}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void runDownload();
                  }}
                />
                <button
                  type="button"
                  className="sift-paste-btn"
                  disabled={running}
                  onClick={() => void paste()}
                  aria-label={copy.pasteAria}
                  title={copy.paste}
                >
                  <Icon name="clipboard" size={16} />
                </button>
              </div>
            </section>

            <section className="chop-panel" aria-label={copy.settingsAria}>
              <div className="chop-field">
                <div className="chop-row sift-seg-row">
                  <span className="chop-label" id={`${uid}-format`}>
                    {copy.format}
                  </span>
                  <div className="chop-seg" role="group" aria-labelledby={`${uid}-format`}>
                    {copy.formats.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        disabled={running}
                        aria-pressed={opts.format === f.id}
                        onClick={() => setOpts((o) => ({ ...o, format: f.id }))}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {showQuality && (
                <div className="chop-field">
                  <div className="chop-row sift-seg-row">
                    <span className="chop-label" id={`${uid}-quality`}>
                      {copy.quality}
                    </span>
                    <div className="chop-seg" role="group" aria-labelledby={`${uid}-quality`}>
                      {copy.qualities.map((q) => (
                        <button key={q.id} type="button" disabled={running} aria-pressed={opts.quality === q.id} onClick={() => setQuality(q.id)}>
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {showAudioOption && (
                <div className="chop-field">
                  <label className="chop-row" htmlFor={`${uid}-audio`}>
                    <span className="chop-label">{copy.includeAudio}</span>
                    <input
                      id={`${uid}-audio`}
                      type="checkbox"
                      checked={opts.withAudio}
                      disabled={running}
                      onChange={(e) => setOpts((o) => ({ ...o, withAudio: e.target.checked }))}
                    />
                  </label>
                </div>
              )}
              <details className="chop-advanced">
                <summary>{copy.moreOptions}</summary>
                <div className="chop-advanced-body">
                  <div className="chop-row sift-seg-row">
                    <span className="chop-label" id={`${uid}-naming`}>
                      {copy.naming}
                    </span>
                    <div className="chop-seg" role="group" aria-labelledby={`${uid}-naming`}>
                      {copy.namings.map((n) => (
                        <button key={n.id} type="button" disabled={running} aria-pressed={opts.naming === n.id} onClick={() => setNaming(n.id)}>
                          {n.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="chop-row sift-seg-row">
                    <span className="chop-label" id={`${uid}-duplicate`}>
                      {copy.duplicate}
                    </span>
                    <div className="chop-seg" role="group" aria-labelledby={`${uid}-duplicate`}>
                      {copy.duplicates.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          disabled={running}
                          aria-pressed={opts.duplicate === d.id}
                          onClick={() => setDuplicate(d.id)}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {showQuality && (
                    <label className="chop-row" htmlFor={`${uid}-resume`}>
                      <span className="chop-label">{copy.resumeLabel}</span>
                      <input
                        id={`${uid}-resume`}
                        type="checkbox"
                        checked={opts.resume ?? true}
                        disabled={running}
                        onChange={(e) => setOpts((o) => ({ ...o, resume: e.target.checked }))}
                      />
                    </label>
                  )}
                </div>
              </details>
            </section>

            {error && (
              <p className="chop-err" role="alert">
                {siftErrorMessage(error, lang)}
              </p>
            )}

            <div className="chop-actions">
              <button type="button" className="chop-go" disabled={!canSave} onClick={() => void runDownload()}>
                {actionLabel}
              </button>
              {!running ? (
                <>
                  <button type="button" className="chop-dry" disabled={!canRun} onClick={() => void runPreview()}>
                    {copy.preview}
                  </button>
                  {showQuality && (
                    <button type="button" className="chop-dry" disabled={!canRun} onClick={() => void runCompare()}>
                      {copy.compare}
                    </button>
                  )}
                </>
              ) : (
                <button type="button" className="chop-dry" onClick={() => abortRef.current?.abort()}>
                  {copy.cancel}
                </button>
              )}
            </div>

            {phase === 'download' && (
              <div
                className="chop-progress"
                role="progressbar"
                aria-label={copy.progressAria}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct ?? undefined}
              >
                <span style={{ width: `${pct ?? 100}%` }} />
              </div>
            )}

            {comparisonActive && comparison && (
              <section className="sift-compare" aria-label={copy.compareTitle}>
                <div className="sift-preview-head">
                  <strong className="chop-item-name">{copy.compareTitle}</strong>
                  <span className="sift-badge">
                    {copy.compareMeta(
                      comparison.handle.session.video_id,
                      Math.max(1, Math.round((comparison.handle.session.expires_at - comparison.handle.session.created_at) / 60_000)),
                    )}
                  </span>
                </div>
                <span className="sift-fidelity-reason">{comparison.handle.session.recommendation_reason}</span>
                {comparison.handle.session.warnings.length > 0 && (
                  <span className="sift-mono sift-fidelity-warn">{comparison.handle.session.warnings.join(' · ')}</span>
                )}
                <div className="sift-compare-list" role="radiogroup" aria-label={copy.compareTitle}>
                  {comparison.handle.session.candidates.map((cand) => {
                    const ins = cand.inspection;
                    const spec = ins ? formatFidelitySummary(ins.video) : '';
                    const aliasText = cand.aliases.length > 1 ? cand.aliases.map((a) => a.variant).join(', ') : '';
                    return (
                      <label key={cand.candidate_id} className={`sift-compare-item${!cand.selectable ? ' is-disabled' : ''}`}>
                        <input
                          type="radio"
                          name={`${uid}-candidate`}
                          disabled={!cand.selectable || running}
                          checked={chosenCandidate === cand.candidate_id}
                          onChange={() => setChosenCandidate(cand.candidate_id)}
                        />
                        <div className="sift-compare-body">
                          <div className="sift-preview-head">
                            <strong>{variantLabel(cand.variant, lang)}</strong>
                            {cand.recommended && <span className="sift-badge is-verified">{copy.recommended}</span>}
                            {cand.error && <span className="sift-badge is-warn">{cand.error}</span>}
                          </div>
                          <span className="sift-mono">
                            {[
                              spec,
                              cand.bytes ? formatBytes(cand.bytes) : '',
                              cand.av_sync ? `${copy.avTimingLabel}: ${avSyncLabel(cand.av_sync.status, lang)}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                          {aliasText && (
                            <span className="sift-mono">
                              {copy.aliasLabel}: {aliasText}
                            </span>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
                <div className="sift-row-actions">
                  <button
                    type="button"
                    className="chop-save"
                    disabled={running || !chosenCandidate}
                    onClick={() => void publishComparison()}
                  >
                    {copy.saveSelectedCandidate}
                  </button>
                  <button type="button" className="chop-btn is-ghost sift-mini-btn" disabled={running} onClick={cancelComparison}>
                    {copy.cancel}
                  </button>
                </div>
              </section>
            )}

            {preview && (
              <section className={`sift-preview${previewStale ? ' is-stale' : ''}`} aria-label={copy.previewTitle}>
                <div className="chop-thumb" aria-hidden={!preview.plan.cover_url}>
                  {preview.plan.cover_url ? (
                    <img src={preview.plan.cover_url} alt={copy.coverAlt(preview.plan.title || copy.untitled)} referrerPolicy="no-referrer" />
                  ) : (
                    <span className="chop-thumb-ext">{preview.plan.format.toUpperCase()}</span>
                  )}
                </div>
                <div className="sift-preview-body">
                  <div className="sift-preview-head">
                    <span className="chop-item-name">{preview.plan.title.trim() || copy.untitled}</span>
                    {previewStale && <span className="sift-badge is-warn">{copy.stale}</span>}
                    {!previewStale && preview.plan.quality_status === 'pending' && <span className="sift-badge">{copy.pendingQuality}</span>}
                    {!previewStale && previewMatches.length > 0 && <span className="sift-badge">{copy.previouslySaved}</span>}
                  </div>
                  <span className="chop-item-meta">
                    {[
                      `@${preview.plan.author}`,
                      formatDuration(preview.plan.duration_s),
                      variantLabel(preview.plan.variant, lang, preview.plan.photos.length),
                      preview.plan.size ? formatBytes(preview.plan.size) : '',
                      preview.plan.formats_available?.map((f) => f.toUpperCase()).join('/') ?? '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <span className="sift-mono">{preview.plan.filename}</span>
                </div>
                {previewLive && !previewStale && (
                  <button
                    type="button"
                    className="chop-save"
                    onClick={() => triggerDownload(previewLive.blob, previewLive.filename)}
                  >
                    {copy.reuse}
                  </button>
                )}
                {galleryActive && (
                  <div className="sift-gallery" role="group" aria-label={copy.galleryAria}>
                    <div className="sift-gal-bar">
                      <span className="sift-gal-count">
                        {normalizedSelection.length} / {preview.plan.photos.length}
                      </span>
                      <div className="sift-row-actions">
                        <button
                          type="button"
                          className="chop-btn is-ghost sift-mini-btn"
                          disabled={normalizedSelection.length === preview.plan.photos.length}
                          onClick={() => setSelectedPhotos(preview.plan.photos.map((p) => p.index))}
                        >
                          {copy.selectAll}
                        </button>
                        <button
                          type="button"
                          className="chop-btn is-ghost sift-mini-btn"
                          disabled={normalizedSelection.length === 0}
                          onClick={() => setSelectedPhotos([])}
                        >
                          {copy.clearSelection}
                        </button>
                      </div>
                    </div>
                    <div className="sift-gal-grid">
                      {preview.plan.photos.map((photo) => {
                        const checked = normalizedSelection.includes(photo.index);
                        return (
                          <button
                            key={photo.index}
                            type="button"
                            className={`sift-gal-item${checked ? ' is-selected' : ''}`}
                            aria-pressed={checked}
                            aria-label={copy.photoAlt(photo.index)}
                            onClick={() => togglePhoto(photo.index)}
                          >
                            <img src={photo.url} alt={copy.photoAlt(photo.index)} referrerPolicy="no-referrer" loading="lazy" />
                            <span className="sift-gal-idx" aria-hidden>
                              {photo.index}
                            </span>
                            <span className="sift-gal-check" aria-hidden>
                              {checked ? '✓' : ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            )}

            {items.length > 0 && (
              <>
                <strong className="chop-label">{copy.savedTitle}</strong>
                <ul className="chop-list" aria-label={copy.listAria}>
                  {items.map((item) => {
                    const name = item.plan.title.trim() || copy.untitled;
                    const chosenCount = item.selectedPhotos?.length ?? item.plan.photos.length;
                    const badge =
                      item.plan.format === 'photo'
                        ? chosenCount === 1 && !item.plan.with_audio
                          ? 'IMG'
                          : 'ZIP'
                        : item.plan.format.toUpperCase();
                    const rangeNote =
                      item.plan.format === 'photo' && item.selectedPhotos && item.selectedPhotos.length < item.plan.photos.length
                        ? `${formatSelectionRange(item.selectedPhotos)} / ${item.plan.photos.length}`
                        : '';
                    const meta = [
                      `@${item.plan.author}`,
                      formatDuration(item.plan.duration_s),
                      rangeNote || variantLabel(item.plan.variant, lang, chosenCount),
                      item.plan.format === 'photo' && item.plan.with_audio ? copy.withAudioMeta : '',
                      formatBytes(item.blob.size),
                    ].filter(Boolean);
                    return (
                      <li key={item.id} className="chop-item is-done">
                        <div className="chop-thumb" aria-hidden={!item.plan.cover_url}>
                          {item.plan.cover_url ? (
                            <img src={item.plan.cover_url} alt={copy.coverAlt(name)} referrerPolicy="no-referrer" loading="lazy" />
                          ) : (
                            <span className="chop-thumb-ext">{badge}</span>
                          )}
                        </div>
                        <div className="chop-item-body">
                          <div className="sift-preview-head">
                            <span className="chop-item-name" title={item.filename}>
                              {name}
                            </span>
                            {item.integrityStatus === 'source_verified' && (
                              <span className="sift-badge is-verified">{copy.sourceVerified}</span>
                            )}
                            {item.integrityStatus === 'failed' && (
                              <span className="sift-badge is-warn">{copy.integrityFailed}</span>
                            )}
                            {item.status === 'reused' && <span className="sift-badge">{copy.reused}</span>}
                          </div>
                          <span className="chop-item-meta">{meta.join(' · ')}</span>
                          {item.fidelity && (
                            <span className="sift-mono">{formatFidelitySummary(item.fidelity.video)}</span>
                          )}
                          {item.warnings?.includes('SOURCE_REUSED') && (
                            <span className="sift-fidelity-note">{copy.sourceReusedNote}</span>
                          )}
                          {item.fidelity && (
                            <details className="sift-fidelity-details">
                              <summary>{copy.qualityDetails}</summary>
                              <div className="sift-fidelity-body">
                                <span className="sift-fidelity-reason">{item.fidelity.selection_reason}</span>
                                <span className="sift-mono">
                                  {copy.candidatesChecked(item.fidelity.candidates.length)} · SHA-256 {formatShortHash(item.sha256)}
                                </span>
                                {item.selectionMode === 'manual' && item.selectedCandidateId && (
                                  <span className="sift-mono">
                                    {copy.manualSelection} · {item.selectedCandidateId}
                                  </span>
                                )}
                                {(item.avSync || item.frameIntegrity) && (
                                  <span className="sift-mono">
                                    {[
                                      item.avSync ? `${copy.avTimingLabel}: ${avSyncLabel(item.avSync.status, lang)}` : '',
                                      item.frameIntegrity ? `${copy.frameAuditLabel}: ${item.frameIntegrity.status}` : '',
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </span>
                                )}
                                {item.timeline && (
                                  <span className="sift-mono">
                                    {copy.timelineGaps(item.timeline.gap_count, item.timeline.max_gap_ms)}
                                  </span>
                                )}
                                {item.transfer && (
                                  <span className="sift-mono">{formatTransferSummary(item.transfer, formatBytes, lang)}</span>
                                )}
                                {item.warnings && item.warnings.filter((w) => w !== 'SOURCE_REUSED').length > 0 && (
                                  <span className="sift-mono sift-fidelity-warn">
                                    {item.warnings.filter((w) => w !== 'SOURCE_REUSED').join(' · ')}
                                  </span>
                                )}
                                <ul className="sift-members">
                                  {item.fidelity.candidates.map((c, idx) => (
                                    <li key={`${c.variant}-${idx}`}>
                                      {c.variant} · {c.status}
                                      {c.width && c.height ? ` · ${c.width}×${c.height}` : ''}
                                      {c.fps ? ` · ${Math.round(c.fps * 100) / 100}fps` : ''}
                                      {c.codec ? ` · ${c.codec.toUpperCase()}` : ''}
                                      {c.error ? ` · ${c.error}` : ''}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </details>
                          )}
                        </div>
                        <div className="chop-item-actions sift-row-actions">
                          <button
                            type="button"
                            className="chop-save"
                            onClick={() => triggerDownload(item.blob, item.filename)}
                            aria-label={copy.saveAgainAria(item.filename)}
                          >
                            {copy.saveAgain}
                          </button>
                          {item.status === 'reused' && (
                            <button
                              type="button"
                              className="chop-btn is-ghost sift-mini-btn"
                              disabled={running}
                              onClick={() =>
                                void runDownload({ ...item.opts, duplicate: 'keep' }, item.plan.canonical_url, item.selectedPhotos)
                              }
                            >
                              {copy.downloadAgain}
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </>
        ) : (
          <section className="sift-history" aria-label={copy.tabHistory(history.length)}>
            <div className="sift-history-bar">
              <input
                className="chop-text sift-search"
                type="search"
                placeholder={copy.searchPlaceholder}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {history.length > 0 && (
                <button
                  type="button"
                  className="chop-btn is-ghost sift-mini-btn"
                  onClick={() => {
                    persistHistory([]);
                    setExpandedId(null);
                    setVerifyMap({});
                  }}
                >
                  {copy.clearHistory}
                </button>
              )}
            </div>
            <div className="chop-seg sift-filter" role="group" aria-label={copy.filterAria}>
              {copy.filters.map((f) => (
                <button key={f.id} type="button" aria-pressed={formatFilter === f.id} onClick={() => setFormatFilter(f.id)}>
                  {f.label}
                </button>
              ))}
            </div>

            {filteredHistory.length === 0 ? (
              <p className="sift-empty">{copy.emptyHistory}</p>
            ) : (
              <ul className="chop-list">
                {filteredHistory.map((entry) => {
                  const live = sessionByHistoryId.get(entry.id);
                  const expanded = expandedId === entry.id;
                  const verify = verifyMap[entry.id];
                  const name = entry.title.trim() || entry.media_id;
                  const rangeMeta =
                    entry.format === 'photo' &&
                    entry.selected_photos &&
                    entry.photo_total &&
                    entry.selected_photos.length < entry.photo_total
                      ? `${formatSelectionRange(entry.selected_photos)} / ${entry.photo_total}`
                      : '';
                  const meta = [
                    entry.author ? `@${entry.author}` : '',
                    entry.format.toUpperCase(),
                    entry.quality === 'source' ? 'SOURCE' : '',
                    rangeMeta,
                    entry.bytes ? formatBytes(entry.bytes) : '',
                    formatHistoryDate(entry.created_at, lang),
                  ].filter(Boolean);
                  return (
                    <li key={entry.id} className="chop-item is-done sift-hist-item">
                      <div className="sift-hist-main">
                        <div className="chop-item-body">
                          <div className="sift-preview-head">
                            <span className="chop-item-name" title={entry.filename}>
                              {name}
                            </span>
                            {entry.integrity_status === 'source_verified' && (
                              <span className="sift-badge is-verified">{copy.sourceVerified}</span>
                            )}
                            {entry.integrity_status === 'failed' && (
                              <span className="sift-badge is-warn">{copy.integrityFailed}</span>
                            )}
                            <span className={`sift-badge${live ? '' : ' is-muted'}`}>{live ? copy.inSession : copy.earlier}</span>
                          </div>
                          <span className="chop-item-meta">{meta.join(' · ')}</span>
                        </div>
                        <div className="sift-row-actions">
                          {live && (
                            <button type="button" className="chop-save" onClick={() => triggerDownload(live.blob, live.filename)}>
                              {copy.saveAgain}
                            </button>
                          )}
                          <button type="button" className="chop-btn is-ghost sift-mini-btn" onClick={() => setExpandedId(expanded ? null : entry.id)}>
                            {expanded ? copy.hide : copy.details}
                          </button>
                        </div>
                      </div>
                      {expanded && (
                        <div className="sift-hist-detail">
                          <span className="sift-mono">{entry.filename}</span>
                          <span className="sift-mono">SHA-256 · {formatShortHash(entry.sha256)}</span>
                          {entry.selection_mode === 'manual' && entry.selected_candidate_id && (
                            <span className="sift-mono">
                              {copy.manualSelection} · {entry.selected_candidate_id}
                            </span>
                          )}
                          {(entry.av_sync || entry.frame_integrity) && (
                            <span className="sift-mono">
                              {[
                                entry.av_sync ? `${copy.avTimingLabel}: ${avSyncLabel(entry.av_sync.status, lang)}` : '',
                                entry.frame_integrity ? `${copy.frameAuditLabel}: ${entry.frame_integrity.status}` : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          )}
                          {entry.timeline && (
                            <span className="sift-mono">
                              {copy.timelineGaps(entry.timeline.gap_count, entry.timeline.max_gap_ms)}
                            </span>
                          )}
                          {entry.transfer && (
                            <span className="sift-mono">{formatTransferSummary(entry.transfer, formatBytes, lang)}</span>
                          )}
                          {entry.fidelity && (
                            <>
                              <span className="sift-mono">{formatFidelitySummary(entry.fidelity.video)}</span>
                              <details className="sift-fidelity-details">
                                <summary>{copy.qualityDetails}</summary>
                                <div className="sift-fidelity-body">
                                  <span className="sift-fidelity-reason">{entry.fidelity.selection_reason}</span>
                                  {entry.warnings && entry.warnings.length > 0 && (
                                    <span className="sift-mono sift-fidelity-warn">{entry.warnings.join(' · ')}</span>
                                  )}
                                  <ul className="sift-members">
                                    {entry.fidelity.candidates.map((c, idx) => (
                                      <li key={`${c.variant}-${idx}`}>
                                        {c.variant} · {c.status}
                                        {c.width && c.height ? ` · ${c.width}×${c.height}` : ''}
                                        {c.fps ? ` · ${Math.round(c.fps * 100) / 100}fps` : ''}
                                        {c.codec ? ` · ${c.codec.toUpperCase()}` : ''}
                                        {c.error ? ` · ${c.error}` : ''}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </details>
                            </>
                          )}
                          {entry.files.length > 0 && (
                            <ul className="sift-members">
                              {entry.files.map((m) => (
                                <li key={`${m.role}-${m.name}`}>
                                  {m.name} · {m.role} · {formatBytes(m.bytes)}
                                </li>
                              ))}
                            </ul>
                          )}
                          <div className="sift-row-actions">
                            <button type="button" className="chop-btn is-ghost sift-mini-btn" onClick={() => loadEntryToForm(entry)}>
                              {copy.loadLink}
                            </button>
                            {live && (
                              <button
                                type="button"
                                className="chop-btn is-ghost sift-mini-btn"
                                disabled={verify === 'checking'}
                                onClick={() => void verifyEntry(entry)}
                              >
                                {verify === 'checking'
                                  ? copy.verifying
                                  : verify === 'ok'
                                    ? copy.verified
                                    : verify === 'mismatch'
                                      ? copy.mismatch
                                      : copy.verify}
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        <p className="chop-note">{copy.note}</p>
      </div>
    </div>
  );
}
