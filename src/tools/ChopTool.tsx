import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import type { HomeLang } from '../lib/homeCopy';
import {
  ACCEPT_ATTR,
  buildStoredZip,
  chopErrorMessages,
  clampOpacity,
  clampQuality,
  clampWidth,
  DEFAULTS,
  formatBytes,
  formatLabel,
  formatMime,
  isSupportedImage,
  OPACITY_MAX,
  OPACITY_MIN,
  outputDisplayName,
  planChopBatch,
  QUALITY_MAX,
  QUALITY_MIN,
  savingsPercent,
  summarizeResults,
  validateChopOptions,
  WIDTH_MAX,
  WIDTH_MIN,
  WIDTH_PRESETS,
  type ChopCompatibility,
  type ChopEffort,
  type ChopFormat,
  type ChopMode,
  type ChopOptions,
  type ChopOutputFormat,
  type ChopPlan,
  type ChopStrategy,
  type ExistingPolicy,
  type IfNotSmallerPolicy,
  type MetadataPolicy,
  type PlanStatus,
  type WatermarkMode,
} from './chop';
import {
  chopAvailableFormats,
  chopEngineStatus,
  ensureChopEngine,
  processChopBatch,
  retryChopEngine,
  subscribeChopEngine,
} from './chopEngine';
import { useReportWorkerStatus } from './workerStatusBus';

interface QueueItem {
  id: string;
  file: File;
  status: 'queued' | 'processing' | 'done' | 'skipped' | 'error';
  outputName: string;
  formatId?: ChopOutputFormat;
  inputBytes: number;
  outputBytes?: number;
  width?: number;
  height?: number;
  selectedMode?: ChopMode;
  skipReason?: string;
  bytes?: Uint8Array;
  previewUrl?: string;
  error?: string;
  planStatus?: PlanStatus;
  planReason?: string;
}

const COPY = {
  en: {
    modes: [
      { id: 'visual' as ChopMode, label: 'Visual' },
      { id: 'lossless' as ChopMode, label: 'Lossless' },
      { id: 'legacy' as ChopMode, label: 'Manual' },
    ],
    efforts: [
      { id: 'fast' as ChopEffort, label: 'Fast' },
      { id: 'balanced' as ChopEffort, label: 'Balanced' },
      { id: 'max' as ChopEffort, label: 'Max' },
    ],
    compatibilities: [
      { id: 'universal' as ChopCompatibility, label: 'Universal' },
      { id: 'web' as ChopCompatibility, label: 'Web' },
    ],
    strategies: [
      { id: 'exhaustive' as ChopStrategy, label: 'Full' },
      { id: 'adaptive' as ChopStrategy, label: 'Adaptive' },
    ],
    metadataPolicies: [
      { id: 'preserve' as MetadataPolicy, label: 'Preserve' },
      { id: 'strip' as MetadataPolicy, label: 'Strip' },
    ],
    notSmallerPolicies: [
      { id: 'skip' as IfNotSmallerPolicy, label: 'Skip' },
      { id: 'keep' as IfNotSmallerPolicy, label: 'Keep' },
    ],
    wmModes: [
      { id: 'none' as WatermarkMode, label: 'Off' },
      { id: 'text' as WatermarkMode, label: 'Text' },
      { id: 'png' as WatermarkMode, label: 'PNG' },
    ],
    policies: [
      { id: 'replace' as ExistingPolicy, label: 'Replace' },
      { id: 'skip' as ExistingPolicy, label: 'Skip' },
      { id: 'error' as ExistingPolicy, label: 'Error' },
    ],
    loadFailed: 'Could not load image engine.',
    tryAgain: 'Try again',
    dropAria: 'Image upload area',
    pickFilesAria: 'Choose image files',
    dropTitle: 'Drop images here',
    dropSub: 'JPG, PNG, BMP, WebP',
    chooseFiles: 'Choose files',
    clear: (n: number) => `Clear (${n})`,
    clearAria: 'Clear image queue',
    skippedFiles: (n: number) => `${n} unsupported ${n === 1 ? 'file' : 'files'} skipped.`,
    settingsAria: 'Image conversion settings',
    format: 'Format',
    auto: 'Auto',
    compatibility: 'Profile',
    strategy: 'Search',
    mode: 'Mode',
    effort: 'Effort',
    metadata: 'Metadata',
    ifNotSmaller: 'If not smaller',
    notSmallerReason: 'Not smaller',
    losslessTag: 'Lossless',
    maxWidth: 'Max width (px)',
    maxWidthAria: 'Max width in pixels',
    widthPresetsAria: 'Quick max width presets',
    quality: 'WebP quality',
    watermark: 'Watermark',
    wmPlaceholder: 'Watermark text',
    wmTextAria: 'Watermark text',
    wmPngAria: 'Choose transparent PNG watermark',
    changePng: 'Change PNG',
    choosePng: 'Choose PNG',
    noPng: 'No PNG chosen',
    removePng: 'Remove watermark PNG',
    wmNotPng: 'Watermark file must be a .png file.',
    wmReadFail: 'Could not read the selected PNG file.',
    opacity: 'Opacity',
    moreOptions: 'More options',
    existingOutput: 'Existing output',
    dryRun: 'Preview plan',
    dryRunAria: 'Preview batch plan without converting',
    processing: (done: number, total: number) => `Converting ${done}/${total}…`,
    checkingPlan: 'Checking…',
    convertIdle: (fmt: ChopFormat) => (fmt === 'auto' ? 'Optimize images' : `Convert to ${formatLabel(fmt)}`),
    convertOne: 'Convert 1 image',
    convertMany: (n: number) => `Convert ${n} images`,
    progressAria: 'Image conversion progress',
    dryRunSummaryAria: 'Dry run summary',
    dryRunTitle: 'Plan preview',
    planned: (n: number) => `${n} ready`,
    skipped: (n: number) => `· ${n} skipped`,
    conflicts: (n: number) => `${n} conflict`,
    summaryAria: 'Batch result summary',
    doneSummary: (ok: number, sk: number, fail: number) =>
      `${ok} done${sk > 0 ? ` · ${sk} skipped` : ''}${fail > 0 ? ` · ${fail} failed` : ''}`,
    savedBytes: (bytes: string, pct: number) => `Saved ${bytes} (${pct}%)`,
    largerBytes: (bytes: string) => `${bytes} larger`,
    downloadZip: (n: number) => `Download ZIP (${n})`,
    downloadZipAria: 'Download all results as ZIP',
    listAria: 'Image list',
    previewAlt: (name: string) => `Preview ${name}`,
    plannedTo: (name: string) => `Ready → ${name}`,
    skippedReason: (r?: string) => `Skipped · ${r ?? 'Already exists'}`,
    conflictReason: (r?: string) => `Conflict · ${r ?? 'Target conflict'}`,
    skippedPrefix: 'Skipped · ',
    smaller: (pct: number) => `${pct}% smaller`,
    larger: (pct: number) => `${pct}% larger`,
    convertError: 'Could not convert this file.',
    readSourceError: 'Could not read source file.',
    workerStopped: 'Stopped before finishing.',
    working: 'Working…',
    queued: 'Queued',
    save: 'Save',
    saveAria: (name: string) => `Download ${name}`,
    saveTitle: 'Download image',
    removeAria: (name: string) => `Remove ${name}`,
    removeTitle: 'Remove',
  },
  id: {
    modes: [
      { id: 'visual' as ChopMode, label: 'Visual' },
      { id: 'lossless' as ChopMode, label: 'Lossless' },
      { id: 'legacy' as ChopMode, label: 'Manual' },
    ],
    efforts: [
      { id: 'fast' as ChopEffort, label: 'Cepat' },
      { id: 'balanced' as ChopEffort, label: 'Seimbang' },
      { id: 'max' as ChopEffort, label: 'Maks' },
    ],
    compatibilities: [
      { id: 'universal' as ChopCompatibility, label: 'Universal' },
      { id: 'web' as ChopCompatibility, label: 'Web' },
    ],
    strategies: [
      { id: 'exhaustive' as ChopStrategy, label: 'Penuh' },
      { id: 'adaptive' as ChopStrategy, label: 'Adaptif' },
    ],
    metadataPolicies: [
      { id: 'preserve' as MetadataPolicy, label: 'Simpan' },
      { id: 'strip' as MetadataPolicy, label: 'Hapus' },
    ],
    notSmallerPolicies: [
      { id: 'skip' as IfNotSmallerPolicy, label: 'Lewati' },
      { id: 'keep' as IfNotSmallerPolicy, label: 'Simpan' },
    ],
    wmModes: [
      { id: 'none' as WatermarkMode, label: 'Mati' },
      { id: 'text' as WatermarkMode, label: 'Teks' },
      { id: 'png' as WatermarkMode, label: 'PNG' },
    ],
    policies: [
      { id: 'replace' as ExistingPolicy, label: 'Timpa' },
      { id: 'skip' as ExistingPolicy, label: 'Lewati' },
      { id: 'error' as ExistingPolicy, label: 'Gagal' },
    ],
    loadFailed: 'Gagal memuat mesin gambar.',
    tryAgain: 'Coba lagi',
    dropAria: 'Area unggah gambar',
    pickFilesAria: 'Pilih file gambar',
    dropTitle: 'Tarik gambar ke sini',
    dropSub: 'JPG, PNG, BMP, WebP',
    chooseFiles: 'Pilih file',
    clear: (n: number) => `Hapus (${n})`,
    clearAria: 'Kosongkan antrean gambar',
    skippedFiles: (n: number) => `${n} file tidak didukung.`,
    settingsAria: 'Pengaturan konversi gambar',
    format: 'Format',
    auto: 'Auto',
    compatibility: 'Profil',
    strategy: 'Pencarian',
    mode: 'Mode',
    effort: 'Upaya',
    metadata: 'Metadata',
    ifNotSmaller: 'Jika tak lebih kecil',
    notSmallerReason: 'Tidak lebih kecil',
    losslessTag: 'Lossless',
    maxWidth: 'Lebar maks (px)',
    maxWidthAria: 'Lebar maksimum piksel',
    widthPresetsAria: 'Pilihan cepat lebar maksimum',
    quality: 'Kualitas WebP',
    watermark: 'Tanda air',
    wmPlaceholder: 'Teks tanda air',
    wmTextAria: 'Teks tanda air',
    wmPngAria: 'Pilih file PNG tanda air',
    changePng: 'Ganti PNG',
    choosePng: 'Pilih PNG',
    noPng: 'Belum ada PNG',
    removePng: 'Hapus PNG tanda air',
    wmNotPng: 'File tanda air harus berformat .png.',
    wmReadFail: 'Gagal membaca file PNG yang dipilih.',
    opacity: 'Opasitas',
    moreOptions: 'Opsi lanjutan',
    existingOutput: 'Jika hasil sudah ada',
    dryRun: 'Cek rencana',
    dryRunAria: 'Pratinjau rencana tanpa menjalankan konversi',
    processing: (done: number, total: number) => `Mengubah ${done}/${total}…`,
    checkingPlan: 'Memeriksa…',
    convertIdle: (fmt: ChopFormat) => (fmt === 'auto' ? 'Optimalkan gambar' : `Ubah ke ${formatLabel(fmt)}`),
    convertOne: 'Ubah 1 gambar',
    convertMany: (n: number) => `Ubah ${n} gambar`,
    progressAria: 'Progres konversi gambar',
    dryRunSummaryAria: 'Ringkasan cek rencana',
    dryRunTitle: 'Pratinjau rencana',
    planned: (n: number) => `${n} siap`,
    skipped: (n: number) => `· ${n} dilewati`,
    conflicts: (n: number) => `${n} bentrok`,
    summaryAria: 'Ringkasan hasil',
    doneSummary: (ok: number, sk: number, fail: number) =>
      `${ok} selesai${sk > 0 ? ` · ${sk} dilewati` : ''}${fail > 0 ? ` · ${fail} gagal` : ''}`,
    savedBytes: (bytes: string, pct: number) => `Hemat ${bytes} (${pct}%)`,
    largerBytes: (bytes: string) => `${bytes} lebih besar`,
    downloadZip: (n: number) => `Unduh ZIP (${n})`,
    downloadZipAria: 'Unduh semua hasil sebagai ZIP',
    listAria: 'Daftar gambar',
    previewAlt: (name: string) => `Pratinjau ${name}`,
    plannedTo: (name: string) => `Siap → ${name}`,
    skippedReason: (r?: string) => `Dilewati · ${r ?? 'Sudah ada'}`,
    conflictReason: (r?: string) => `Bentrok · ${r ?? 'Nama file sama'}`,
    skippedPrefix: 'Dilewati · ',
    smaller: (pct: number) => `${pct}% lebih kecil`,
    larger: (pct: number) => `${pct}% lebih besar`,
    convertError: 'Gagal mengubah file ini.',
    readSourceError: 'Gagal membaca file asal.',
    workerStopped: 'Proses berhenti sebelum selesai.',
    working: 'Memproses…',
    queued: 'Antre',
    save: 'Simpan',
    saveAria: (name: string) => `Unduh ${name}`,
    saveTitle: 'Unduh gambar',
    removeAria: (name: string) => `Hapus ${name}`,
    removeTitle: 'Hapus',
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

const nowMs = () => performance.now();

export function ChopTool({ lang = 'en' }: { lang?: HomeLang } = {}) {
  const status = useSyncExternalStore(subscribeChopEngine, chopEngineStatus);
  const availableFormats = useSyncExternalStore(subscribeChopEngine, chopAvailableFormats);
  useReportWorkerStatus('chop', status, retryChopEngine);
  const copy = COPY[lang];
  const errMessages = chopErrorMessages(lang);
  const uid = useId();
  const [opts, setOpts] = useState<ChopOptions>(DEFAULTS);
  const [widthText, setWidthText] = useState(String(DEFAULTS.maxWidth));
  const [wmPngBytes, setWmPngBytes] = useState<ArrayBuffer | null>(null);
  const [wmReadError, setWmReadError] = useState<'notPng' | 'readFail' | null>(null);

  const [items, setItems] = useState<QueueItem[]>([]);
  const [skippedCount, setSkippedCount] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [running, setRunning] = useState(false);
  const [doneCount, setDoneCount] = useState(0);
  const [plannedTotal, setPlannedTotal] = useState(0);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [dryPlan, setDryPlan] = useState<ChopPlan | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const wmInputRef = useRef<HTMLInputElement>(null);
  const seqRef = useRef(0);
  const runIdRef = useRef(0);
  const mountedRef = useRef(true);
  const urlsRef = useRef<Set<string>>(new Set());

  const avifAvailable = availableFormats.includes('avif');
  const formatOptions: { id: ChopFormat; label: string }[] = [
    { id: 'auto', label: copy.auto },
    { id: 'webp', label: 'WebP' },
    { id: 'jpeg', label: 'JPG' },
    { id: 'png', label: 'PNG' },
    ...(avifAvailable ? [{ id: 'avif' as ChopFormat, label: 'AVIF' }] : []),
  ];

  const revokeUrl = (url?: string) => {
    if (!url) return;
    URL.revokeObjectURL(url);
    urlsRef.current.delete(url);
  };

  const revokeAllUrls = () => {
    urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    urlsRef.current.clear();
  };

  useEffect(() => {
    mountedRef.current = true;
    ensureChopEngine();
    return () => {
      mountedRef.current = false;
      runIdRef.current += 1;
      revokeAllUrls();
    };
  }, []);

  const clearPlanOverlay = () => {
    setDryPlan(null);
    setItems((prev) => prev.map((it) => (it.planStatus ? { ...it, planStatus: undefined, planReason: undefined } : it)));
  };

  const syncPendingOutputNames = (format: ChopFormat) => {
    setItems((prev) =>
      prev.map((it) =>
        it.bytes
          ? { ...it, planStatus: undefined, planReason: undefined }
          : { ...it, outputName: outputDisplayName(it.file.name, format), planStatus: undefined, planReason: undefined },
      ),
    );
  };

  const addFiles = (fileList: FileList | File[]) => {
    if (running) return;
    const incoming = Array.from(fileList);
    if (!incoming.length) return;
    const accepted: QueueItem[] = [];
    let skipped = 0;
    for (const file of incoming) {
      if (!isSupportedImage(file.name)) {
        skipped += 1;
        continue;
      }
      accepted.push({
        id: `f-${++seqRef.current}`,
        file,
        status: 'queued',
        outputName: outputDisplayName(file.name, opts.format),
        inputBytes: file.size,
      });
    }
    setSkippedCount(skipped);
    if (accepted.length) {
      setDryPlan(null);
      setItems((prev) => [...prev.map((it) => ({ ...it, planStatus: undefined, planReason: undefined })), ...accepted]);
      setElapsedMs(null);
    }
  };

  const clearQueue = () => {
    if (running) return;
    revokeAllUrls();
    setItems([]);
    setSkippedCount(0);
    setDoneCount(0);
    setPlannedTotal(0);
    setElapsedMs(null);
    setDryPlan(null);
  };

  const removeItem = (id: string) => {
    if (running) return;
    setDryPlan(null);
    setItems((prev) => {
      const target = prev.find((it) => it.id === id);
      if (target?.previewUrl) revokeUrl(target.previewUrl);
      return prev
        .filter((it) => it.id !== id)
        .map((it) => ({ ...it, planStatus: undefined, planReason: undefined }));
    });
    setElapsedMs(null);
  };

  const setFormat = (format: ChopFormat) => {
    setDryPlan(null);
    syncPendingOutputNames(format);
    setOpts((o) => {
      const nextMode = format !== 'webp' && o.mode === 'legacy' ? 'visual' : o.mode;
      const resolvedMode =
        (format === 'jpeg' || format === 'avif') && nextMode === 'lossless' ? 'visual' : nextMode;
      return {
        ...o,
        format,
        mode: resolvedMode,
        strategy: format === 'auto' ? o.strategy : 'exhaustive',
      };
    });
  };

  const setMode = (mode: ChopMode) => {
    setDryPlan(null);
    setOpts((o) => {
      let nextFormat = o.format;
      if (mode === 'legacy') {
        nextFormat = 'webp';
      } else if (mode === 'lossless' && (o.format === 'jpeg' || o.format === 'avif')) {
        nextFormat = 'webp';
      }
      if (nextFormat !== o.format) syncPendingOutputNames(nextFormat);
      return {
        ...o,
        mode,
        format: nextFormat,
        strategy: nextFormat === 'auto' ? o.strategy : 'exhaustive',
      };
    });
  };

  const setCompatibility = (compatibility: ChopCompatibility) => {
    clearPlanOverlay();
    setOpts((o) => ({ ...o, compatibility }));
  };

  const setWidth = (raw: number) => {
    const next = clampWidth(raw);
    setWidthText(String(next));
    setOpts((o) => ({ ...o, maxWidth: next }));
  };

  const setQuality = (raw: number) => setOpts((o) => ({ ...o, quality: clampQuality(raw) }));
  const setOpacity = (raw: number) => setOpts((o) => ({ ...o, opacity: clampOpacity(raw) }));
  const setWatermarkMode = (mode: WatermarkMode) => {
    setWmReadError(null);
    setOpts((o) => ({ ...o, watermarkMode: mode }));
  };
  const setExistingPolicy = (existingPolicy: ExistingPolicy) => {
    clearPlanOverlay();
    setOpts((o) => ({ ...o, existingPolicy }));
  };

  const pickWatermarkPng = async (file: File | undefined) => {
    if (!file) return;
    setWmReadError(null);
    if (!file.name.toLowerCase().endsWith('.png')) {
      setWmReadError('notPng');
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      if (!mountedRef.current) return;
      setWmPngBytes(buf);
      setOpts((o) => ({ ...o, watermarkPngName: file.name }));
    } catch {
      if (!mountedRef.current) return;
      setWmReadError('readFail');
    }
  };

  const clearWatermarkPng = () => {
    setWmPngBytes(null);
    setWmReadError(null);
    setOpts((o) => ({ ...o, watermarkPngName: null }));
    if (wmInputRef.current) wmInputRef.current.value = '';
  };

  const effectiveCompatibility: ChopCompatibility = avifAvailable ? opts.compatibility : 'universal';
  const effectiveOpts: ChopOptions = { ...opts, compatibility: effectiveCompatibility };
  const optionError = validateChopOptions(effectiveOpts);
  const canPlan = !running && items.length > 0 && !optionError;
  const canRun = canPlan && status === 'ready';

  const runDryRun = () => {
    if (!canPlan) return;
    const plan = planChopBatch(
      items.map((it) => ({ fileId: it.id, name: it.file.name, hasOutput: !!it.bytes })),
      effectiveOpts.existingPolicy,
      effectiveOpts.format,
      effectiveOpts.compatibility,
    );
    const byId = new Map(plan.items.map((p) => [p.fileId, p] as const));
    setDryPlan(plan);
    setItems((prev) =>
      prev.map((it) => {
        const entry = byId.get(it.id);
        return entry
          ? { ...it, outputName: it.bytes ? it.outputName : entry.outputName, planStatus: entry.status, planReason: entry.reason }
          : it;
      }),
    );
  };

  const runBatch = async () => {
    if (!canRun) return;
    const myRun = ++runIdRef.current;
    const snapshot = items;
    const plan = planChopBatch(
      snapshot.map((it) => ({ fileId: it.id, name: it.file.name, hasOutput: !!it.bytes })),
      effectiveOpts.existingPolicy,
      effectiveOpts.format,
      effectiveOpts.compatibility,
    );
    const planById = new Map(plan.items.map((p) => [p.fileId, p] as const));

    // hanya lepas pratinjau milik item yang benar-benar akan diproses ulang
    for (const item of snapshot) {
      if (planById.get(item.id)?.status === 'planned' && item.previewUrl) {
        revokeUrl(item.previewUrl);
      }
    }

    setDryPlan(null);
    setRunning(true);
    setDoneCount(0);
    setPlannedTotal(plan.planned);
    setElapsedMs(null);
    setItems((prev) =>
      prev.map((it) => {
        const entry = planById.get(it.id);
        if (!entry) return it;
        if (entry.status === 'skipped') {
          return { ...it, status: 'skipped', error: undefined, planStatus: undefined, planReason: entry.reason };
        }
        if (entry.status === 'conflict') {
          return { ...it, status: 'error', error: entry.reason ?? copy.conflictReason(), planStatus: undefined, planReason: undefined };
        }
        return {
          ...it,
          status: 'processing',
          outputName: entry.outputName,
          formatId: undefined,
          outputBytes: undefined,
          width: undefined,
          height: undefined,
          selectedMode: undefined,
          skipReason: undefined,
          bytes: undefined,
          previewUrl: undefined,
          error: undefined,
          planStatus: undefined,
          planReason: undefined,
        };
      }),
    );

    const startedAt = nowMs();
    const workerFiles: { fileId: string; name: string; bytes: ArrayBuffer }[] = [];
    const readFailures = new Map<string, string>();

    for (const item of snapshot) {
      if (planById.get(item.id)?.status !== 'planned') continue;
      try {
        const bytes = await item.file.arrayBuffer();
        workerFiles.push({ fileId: item.id, name: item.file.name, bytes });
      } catch {
        readFailures.set(item.id, copy.readSourceError);
      }
    }

    if (!mountedRef.current || myRun !== runIdRef.current) return;

    if (readFailures.size > 0) {
      setDoneCount((c) => c + readFailures.size);
      setItems((prev) =>
        prev.map((it) => {
          const msg = readFailures.get(it.id);
          return msg ? { ...it, status: 'error', error: msg } : it;
        }),
      );
    }

    if (workerFiles.length > 0) {
      const completed = await processChopBatch(
        workerFiles,
        {
          format: effectiveOpts.format,
          compatibility: effectiveOpts.compatibility,
          strategy: effectiveOpts.strategy,
          mode: effectiveOpts.mode,
          effort: effectiveOpts.effort,
          metadata: effectiveOpts.metadata,
          ifNotSmaller: effectiveOpts.ifNotSmaller,
          maxWidth: effectiveOpts.maxWidth,
          quality: effectiveOpts.quality,
          watermarkMode: effectiveOpts.watermarkMode,
          watermarkText: effectiveOpts.watermarkText,
          watermarkPngBytes: effectiveOpts.watermarkMode === 'png' ? wmPngBytes : null,
          opacity: effectiveOpts.opacity,
        },
        (ev) => {
          if (!mountedRef.current || myRun !== runIdRef.current) return;
          setDoneCount((c) => c + 1);
          if (ev.kind === 'done') {
            const bytesCopy = new Uint8Array(ev.bytes.byteLength);
            bytesCopy.set(ev.bytes);
            const url = URL.createObjectURL(new Blob([bytesCopy], { type: formatMime(ev.formatId) }));
            urlsRef.current.add(url);
            setItems((prev) =>
              prev.map((it) =>
                it.id === ev.fileId
                  ? {
                      ...it,
                      status: 'done',
                      outputName: ev.outputName,
                      formatId: ev.formatId,
                      inputBytes: ev.inputBytes,
                      outputBytes: ev.outputBytes,
                      width: ev.width,
                      height: ev.height,
                      selectedMode: ev.selectedMode,
                      skipReason: undefined,
                      bytes: ev.bytes,
                      previewUrl: url,
                      error: undefined,
                    }
                  : it,
              ),
            );
          } else if (ev.kind === 'skipped') {
            setItems((prev) =>
              prev.map((it) =>
                it.id === ev.fileId
                  ? {
                      ...it,
                      status: 'skipped',
                      skipReason: ev.reason === 'not_smaller' ? copy.notSmallerReason : ev.reason,
                      error: undefined,
                    }
                  : it,
              ),
            );
          } else {
            setItems((prev) =>
              prev.map((it) =>
                it.id === ev.fileId
                  ? {
                      ...it,
                      status: 'error',
                      error: ev.message,
                    }
                  : it,
              ),
            );
          }
        },
      );
      if (!mountedRef.current || myRun !== runIdRef.current) return;
      if (!completed) {
        setItems((prev) =>
          prev.map((it) => (it.status === 'processing' ? { ...it, status: 'error', error: copy.workerStopped } : it)),
        );
      }
    }

    if (!mountedRef.current || myRun !== runIdRef.current) return;
    setElapsedMs(Math.round(nowMs() - startedAt));
    setRunning(false);
  };

  const downloadOne = (item: QueueItem) => {
    if (!item.bytes) return;
    const bytesCopy = new Uint8Array(item.bytes.byteLength);
    bytesCopy.set(item.bytes);
    const mime = formatMime(item.formatId ?? 'webp');
    triggerDownload(new Blob([bytesCopy], { type: mime }), item.outputName);
  };

  const readyOutputs = items.filter((it) => (it.status === 'done' || it.status === 'skipped') && it.bytes);
  const finishedItems = items.filter((it) => it.status === 'done' || it.status === 'skipped' || it.status === 'error');
  const summary =
    elapsedMs !== null && finishedItems.length > 0
      ? summarizeResults(
          finishedItems.map((it) => ({
            ok: it.status === 'done',
            skipped: it.status === 'skipped',
            inputBytes: it.inputBytes,
            outputBytes: it.outputBytes ?? 0,
          })),
          elapsedMs,
        )
      : null;

  const downloadZip = () => {
    if (readyOutputs.length < 2) return;
    const archive = buildStoredZip(readyOutputs.map((it) => ({ name: it.outputName, data: it.bytes! })));
    const bytesCopy = new Uint8Array(archive.byteLength);
    bytesCopy.set(archive);
    const zipName = effectiveOpts.format === 'webp' ? 'chop-webp.zip' : 'chop-output.zip';
    triggerDownload(new Blob([bytesCopy], { type: 'application/zip' }), zipName);
  };

  const qualityFill = `${((opts.quality - QUALITY_MIN) / (QUALITY_MAX - QUALITY_MIN)) * 100}%`;
  const opacityPct = Math.round(opts.opacity * 100);
  const opacityFill = `${((opts.opacity - OPACITY_MIN) / (OPACITY_MAX - OPACITY_MIN)) * 100}%`;

  const actionLabel = running
    ? plannedTotal > 0
      ? copy.processing(Math.min(doneCount + 1, plannedTotal), plannedTotal)
      : copy.checkingPlan
    : items.length === 0
      ? copy.convertIdle(effectiveOpts.format)
      : items.length === 1
        ? copy.convertOne
        : copy.convertMany(items.length);

  return (
    <div className="chop-scroll" lang={lang}>
      <div className="chop">
        {status === 'failed' && (
          <div className="chop-runtime is-failed" role="alert">
            <span className="chop-dot" aria-hidden />
            <span>{copy.loadFailed}</span>
            <button type="button" className="chop-retry" onClick={retryChopEngine}>
              {copy.tryAgain}
            </button>
          </div>
        )}

        <section
          className={`chop-drop${dragOver ? ' is-dragover' : ''}${running ? ' is-busy' : ''}`}
          aria-label={copy.dropAria}
          onDragOver={(e) => {
            e.preventDefault();
            if (!running) setDragOver(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (!running && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT_ATTR}
            multiple
            className="sr-only"
            aria-label={copy.pickFilesAria}
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <div className="chop-drop-copy">
            <strong>{copy.dropTitle}</strong>
            <span>{copy.dropSub}</span>
          </div>
          <div className="chop-drop-actions">
            <button type="button" className="chop-btn" disabled={running} onClick={() => fileInputRef.current?.click()}>
              {copy.chooseFiles}
            </button>
            {items.length > 0 && (
              <button type="button" className="chop-btn is-ghost" disabled={running} onClick={clearQueue} aria-label={copy.clearAria}>
                {copy.clear(items.length)}
              </button>
            )}
          </div>
          {skippedCount > 0 && (
            <p className="chop-note" role="status">
              {copy.skippedFiles(skippedCount)}
            </p>
          )}
        </section>

        <section className="chop-panel" aria-label={copy.settingsAria}>
          <div className="chop-field">
            <div className="chop-row chop-format-row">
              <span className="chop-label" id={`${uid}-format-label`}>
                {copy.format}
              </span>
              <div className="chop-seg chop-seg-format" role="group" aria-labelledby={`${uid}-format-label`}>
                {formatOptions.map((fmt) => {
                  const lockedByLegacy = opts.mode === 'legacy' && fmt.id !== 'webp';
                  const lockedByLossless = opts.mode === 'lossless' && (fmt.id === 'jpeg' || fmt.id === 'avif');
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      disabled={running || lockedByLegacy || lockedByLossless}
                      aria-pressed={opts.format === fmt.id}
                      onClick={() => setFormat(fmt.id)}
                    >
                      {fmt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="chop-field">
            <div className="chop-row">
              <span className="chop-label" id={`${uid}-mode-label`}>
                {copy.mode}
              </span>
              <div className="chop-seg" role="group" aria-labelledby={`${uid}-mode-label`}>
                {copy.modes.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={running}
                    aria-pressed={opts.mode === m.id}
                    onClick={() => setMode(m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {opts.mode === 'legacy' ? (
            <div className="chop-field">
              <div className="chop-row">
                <label className="chop-label" htmlFor={`${uid}-quality`}>
                  {copy.quality}
                </label>
                <span className="chop-val">{opts.quality}</span>
              </div>
              <input
                id={`${uid}-quality`}
                className="chop-range"
                type="range"
                min={QUALITY_MIN}
                max={QUALITY_MAX}
                value={opts.quality}
                disabled={running}
                onChange={(e) => setQuality(Number(e.target.value))}
                style={{ '--fill': qualityFill } as React.CSSProperties}
              />
            </div>
          ) : (
            <div className="chop-field">
              <div className="chop-row">
                <span className="chop-label" id={`${uid}-effort-label`}>
                  {copy.effort}
                </span>
                <div className="chop-seg" role="group" aria-labelledby={`${uid}-effort-label`}>
                  {copy.efforts.map((ef) => (
                    <button
                      key={ef.id}
                      type="button"
                      disabled={running}
                      aria-pressed={opts.effort === ef.id}
                      onClick={() => setOpts((o) => ({ ...o, effort: ef.id }))}
                    >
                      {ef.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="chop-field">
            <div className="chop-row">
              <label className="chop-label" htmlFor={`${uid}-width`}>
                {copy.maxWidth}
              </label>
              <input
                id={`${uid}-width`}
                className="chop-num"
                type="number"
                inputMode="numeric"
                min={WIDTH_MIN}
                max={WIDTH_MAX}
                value={widthText}
                disabled={running}
                aria-label={copy.maxWidthAria}
                onChange={(e) => {
                  const val = e.target.value;
                  setWidthText(val);
                  const parsed = Number.parseInt(val, 10);
                  if (Number.isInteger(parsed)) setOpts((o) => ({ ...o, maxWidth: parsed }));
                }}
                onBlur={() => setWidth(Number.parseInt(widthText, 10))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setWidth(Number.parseInt(widthText, 10));
                  }
                }}
              />
            </div>
            <div className="chop-presets" role="group" aria-label={copy.widthPresetsAria}>
              {WIDTH_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="chop-pill"
                  disabled={running}
                  aria-pressed={opts.maxWidth === preset}
                  onClick={() => setWidth(preset)}
                >
                  {preset}px
                </button>
              ))}
            </div>
          </div>

          <div className="chop-field">
            <div className="chop-row">
              <span className="chop-label" id={`${uid}-wm-label`}>
                {copy.watermark}
              </span>
              <div className="chop-seg" role="group" aria-labelledby={`${uid}-wm-label`}>
                {copy.wmModes.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={running}
                    aria-pressed={opts.watermarkMode === m.id}
                    onClick={() => setWatermarkMode(m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {opts.watermarkMode === 'text' && (
              <textarea
                className="chop-text"
                rows={2}
                value={opts.watermarkText}
                disabled={running}
                placeholder={copy.wmPlaceholder}
                aria-label={copy.wmTextAria}
                onChange={(e) => setOpts((o) => ({ ...o, watermarkText: e.target.value }))}
              />
            )}

            {opts.watermarkMode === 'png' && (
              <div className="chop-wm-png">
                <input
                  ref={wmInputRef}
                  type="file"
                  accept=".png,image/png"
                  className="sr-only"
                  aria-label={copy.wmPngAria}
                  onChange={(e) => {
                    void pickWatermarkPng(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button type="button" className="chop-btn" disabled={running} onClick={() => wmInputRef.current?.click()}>
                  {opts.watermarkPngName ? copy.changePng : copy.choosePng}
                </button>
                <span className="chop-wm-name" title={opts.watermarkPngName ?? undefined}>
                  {opts.watermarkPngName ?? copy.noPng}
                </span>
                {opts.watermarkPngName && (
                  <button type="button" className="chop-icon-btn" disabled={running} onClick={clearWatermarkPng} aria-label={copy.removePng} title={copy.removePng}>
                    ×
                  </button>
                )}
              </div>
            )}

            {wmReadError && (
              <p className="chop-err" role="alert">
                {wmReadError === 'notPng' ? copy.wmNotPng : copy.wmReadFail}
              </p>
            )}

            {opts.watermarkMode !== 'none' && (
              <div className="chop-sub-field">
                <div className="chop-row">
                  <label className="chop-label" htmlFor={`${uid}-opacity`}>
                    {copy.opacity}
                  </label>
                  <span className="chop-val">{opacityPct}%</span>
                </div>
                <input
                  id={`${uid}-opacity`}
                  className="chop-range"
                  type="range"
                  min={0}
                  max={100}
                  value={opacityPct}
                  disabled={running}
                  onChange={(e) => setOpacity(Number(e.target.value) / 100)}
                  style={{ '--fill': opacityFill } as React.CSSProperties}
                />
              </div>
            )}
          </div>

          <details className="chop-advanced">
            <summary>{copy.moreOptions}</summary>
            <div className="chop-advanced-body">
              {opts.mode !== 'legacy' && (
                <>
                  {opts.format === 'auto' && avifAvailable && (
                    <div className="chop-row">
                      <span className="chop-label" id={`${uid}-compat-label`}>
                        {copy.compatibility}
                      </span>
                      <div className="chop-seg" role="group" aria-labelledby={`${uid}-compat-label`}>
                        {copy.compatibilities.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            disabled={running}
                            aria-pressed={effectiveCompatibility === c.id}
                            onClick={() => setCompatibility(c.id)}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {opts.format === 'auto' && (
                    <div className="chop-row">
                      <span className="chop-label" id={`${uid}-strategy-label`}>
                        {copy.strategy}
                      </span>
                      <div className="chop-seg" role="group" aria-labelledby={`${uid}-strategy-label`}>
                        {copy.strategies.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            disabled={running}
                            aria-pressed={opts.strategy === st.id}
                            onClick={() => setOpts((o) => ({ ...o, strategy: st.id }))}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="chop-row">
                    <span className="chop-label" id={`${uid}-metadata-label`}>
                      {copy.metadata}
                    </span>
                    <div className="chop-seg" role="group" aria-labelledby={`${uid}-metadata-label`}>
                      {copy.metadataPolicies.map((mp) => (
                        <button
                          key={mp.id}
                          type="button"
                          disabled={running}
                          aria-pressed={opts.metadata === mp.id}
                          onClick={() => setOpts((o) => ({ ...o, metadata: mp.id }))}
                        >
                          {mp.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="chop-row">
                    <span className="chop-label" id={`${uid}-smaller-label`}>
                      {copy.ifNotSmaller}
                    </span>
                    <div className="chop-seg" role="group" aria-labelledby={`${uid}-smaller-label`}>
                      {copy.notSmallerPolicies.map((sp) => (
                        <button
                          key={sp.id}
                          type="button"
                          disabled={running}
                          aria-pressed={opts.ifNotSmaller === sp.id}
                          onClick={() => setOpts((o) => ({ ...o, ifNotSmaller: sp.id }))}
                        >
                          {sp.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
              <div className="chop-row">
                <span className="chop-label" id={`${uid}-existing-label`}>
                  {copy.existingOutput}
                </span>
                <div className="chop-seg" role="group" aria-labelledby={`${uid}-existing-label`}>
                  {copy.policies.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={running}
                      aria-pressed={opts.existingPolicy === p.id}
                      onClick={() => setExistingPolicy(p.id)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                className="chop-dry"
                disabled={!canPlan}
                onClick={runDryRun}
                aria-label={copy.dryRunAria}
              >
                {copy.dryRun}
              </button>
            </div>
          </details>
        </section>

        {optionError && (
          <p className="chop-err" role="alert">
            {errMessages[optionError]}
          </p>
        )}

        <div className="chop-actions">
          <button type="button" className="chop-go" disabled={!canRun} onClick={() => void runBatch()}>
            {actionLabel}
          </button>
        </div>

        {running && plannedTotal > 0 && (
          <div className="chop-progress" role="progressbar" aria-label={copy.progressAria} aria-valuenow={doneCount} aria-valuemin={0} aria-valuemax={plannedTotal}>
            <span style={{ width: `${Math.round((doneCount / plannedTotal) * 100)}%` }} />
          </div>
        )}

        {dryPlan && (
          <section className="chop-summary" aria-label={copy.dryRunSummaryAria} role="status">
            <div className="chop-summary-meta">
              <strong>{copy.dryRunTitle}</strong>
              <span>{copy.planned(dryPlan.planned)}</span>
              {dryPlan.skipped > 0 && <span>{copy.skipped(dryPlan.skipped)}</span>}
              {dryPlan.conflicts > 0 && <span className="chop-savings is-saved">{copy.conflicts(dryPlan.conflicts)}</span>}
            </div>
          </section>
        )}

        {summary && !dryPlan && (
          <section className="chop-summary" aria-label={copy.summaryAria}>
            <div className="chop-summary-meta">
              <strong>{copy.doneSummary(summary.succeeded, summary.skipped, summary.failed)}</strong>
              <span>{(summary.elapsedMs / 1000).toFixed(2)}s</span>
              {summary.succeeded > 0 && (
                <span className={`chop-savings${summary.savedBytes >= 0 ? ' is-saved' : ''}`}>
                  {summary.savedBytes >= 0
                    ? copy.savedBytes(formatBytes(summary.savedBytes), Math.round(summary.savingsPercent))
                    : copy.largerBytes(formatBytes(-summary.savedBytes))}
                </span>
              )}
            </div>
            {readyOutputs.length > 1 && (
              <button type="button" className="chop-btn is-accent" onClick={downloadZip} aria-label={copy.downloadZipAria}>
                {copy.downloadZip(readyOutputs.length)}
              </button>
            )}
          </section>
        )}

        {items.length > 0 && (
          <ul className="chop-list" aria-label={copy.listAria}>
            {items.map((item) => {
              const delta =
                (item.status === 'done' || item.status === 'skipped') && item.outputBytes !== undefined
                  ? savingsPercent(item.inputBytes, item.outputBytes)
                  : null;
              return (
                <li key={item.id} className={`chop-item is-${item.status}${item.planStatus === 'conflict' ? ' is-error' : ''}`}>
                  <div className="chop-thumb" aria-hidden={!item.previewUrl}>
                    {item.previewUrl ? (
                      <img src={item.previewUrl} alt={copy.previewAlt(item.outputName)} />
                    ) : (
                      <span className="chop-thumb-ext">{item.file.name.split('.').pop()?.toUpperCase() || 'IMG'}</span>
                    )}
                  </div>
                  <div className="chop-item-body">
                    <span className="chop-item-name" title={item.bytes ? item.outputName : item.file.name}>
                      {item.bytes ? item.outputName : item.file.name}
                    </span>
                    {item.planStatus ? (
                      <span className={item.planStatus === 'conflict' ? 'chop-item-err' : 'chop-item-meta'}>
                        {item.planStatus === 'planned'
                          ? copy.plannedTo(item.outputName)
                          : item.planStatus === 'skipped'
                            ? copy.skippedReason(item.planReason)
                            : copy.conflictReason(item.planReason)}
                      </span>
                    ) : (item.status === 'done' || item.status === 'skipped') && item.outputBytes !== undefined ? (
                      <span className="chop-item-meta">
                        {item.status === 'skipped' ? copy.skippedPrefix : ''}
                        {item.width}×{item.height} · {formatBytes(item.inputBytes)} → {formatBytes(item.outputBytes)}
                        {item.formatId ? ` · ${formatLabel(item.formatId).toUpperCase()}` : ''}
                        {item.selectedMode === 'lossless' ? ` · ${copy.losslessTag}` : ''}
                        {delta !== null && (
                          <em className={`chop-delta${delta >= 0 ? ' is-saved' : ''}`}>
                            {delta >= 0 ? copy.smaller(Math.round(delta)) : copy.larger(Math.round(-delta))}
                          </em>
                        )}
                      </span>
                    ) : item.status === 'skipped' ? (
                      <span className="chop-item-meta">{copy.skippedReason(item.skipReason ?? item.planReason)}</span>
                    ) : item.status === 'error' ? (
                      <span className="chop-item-err">{item.error ?? copy.convertError}</span>
                    ) : (
                      <span className="chop-item-meta">
                        {formatBytes(item.inputBytes)} · {item.status === 'processing' ? copy.working : copy.queued}
                      </span>
                    )}
                  </div>
                  <div className="chop-item-actions">
                    {item.bytes ? (
                      <button
                        type="button"
                        className="chop-save"
                        onClick={() => downloadOne(item)}
                        aria-label={copy.saveAria(item.outputName)}
                        title={copy.saveTitle}
                      >
                        {copy.save}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="chop-icon-btn"
                        disabled={running}
                        onClick={() => removeItem(item.id)}
                        aria-label={copy.removeAria(item.file.name)}
                        title={copy.removeTitle}
                      >
                        ×
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
