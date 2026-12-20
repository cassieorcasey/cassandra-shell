import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Icon } from '../components/ui/Icon';
import type { HomeLang } from '../lib/homeCopy';
import { formatBytes } from './chop';
import {
  DEFAULTS,
  formatDuration,
  siftErrorMessage,
  SiftFailure,
  variantLabel,
  type SiftErrorCode,
  type SiftNaming,
  type SiftOptions,
  type SiftPlan,
  type SiftQuality,
} from './sift';
import { downloadClip, ensureSiftEngine, resolveClip, retrySiftEngine, siftEngineStatus, subscribeSiftEngine } from './siftEngine';
import { useReportWorkerStatus } from './workerStatusBus';

// Memakai kelas `chop-*` karena Sift satu keluarga dengan Chop (Media Tools): kartu, segmen, dan daftar yang sama.

interface SavedItem {
  id: number;
  plan: SiftPlan;
  blob: Blob;
  filename: string;
}

type Phase = 'idle' | 'lookup' | 'download';

const HISTORY_LIMIT = 8;

const COPY = {
  en: {
    loadFailed: 'Could not load the Sift engine.',
    tryAgain: 'Try again',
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
      { id: 'wm', label: 'Watermark' },
    ],
    includeAudio: 'Include audio',
    withAudioMeta: '+ audio',
    moreOptions: 'More options',
    naming: 'File name',
    namings: [
      { id: 'id', label: 'Author + ID' },
      { id: 'title', label: 'Video title' },
    ],
    save: { auto: 'Save', mp4: 'Save video', mp3: 'Save audio', photo: 'Save photos' },
    lookup: 'Looking up…',
    downloading: (pct: number | null, loaded: string) => (pct === null ? `Downloading ${loaded}…` : `Downloading ${pct}%`),
    cancel: 'Cancel',
    progressAria: 'Download progress',
    listAria: 'Saved this session',
    savedTitle: 'Saved this session',
    saveAgain: 'Save again',
    saveAgainAria: (name: string) => `Save ${name} again`,
    coverAlt: (name: string) => `Cover of ${name}`,
    note: 'Original audio · session only',
    untitled: 'Untitled post',
  },
  id: {
    loadFailed: 'Gagal memuat mesin Sift.',
    tryAgain: 'Coba lagi',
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
      { id: 'wm', label: 'Watermark' },
    ],
    includeAudio: 'Sertakan audio',
    withAudioMeta: '+ audio',
    moreOptions: 'Opsi lain',
    naming: 'Nama berkas',
    namings: [
      { id: 'id', label: 'Kreator + ID' },
      { id: 'title', label: 'Judul video' },
    ],
    save: { auto: 'Simpan', mp4: 'Simpan video', mp3: 'Simpan audio', photo: 'Simpan foto' },
    lookup: 'Mencari…',
    downloading: (pct: number | null, loaded: string) => (pct === null ? `Mengunduh ${loaded}…` : `Mengunduh ${pct}%`),
    cancel: 'Batal',
    progressAria: 'Progres unduhan',
    listAria: 'Tersimpan sesi ini',
    savedTitle: 'Tersimpan sesi ini',
    saveAgain: 'Simpan lagi',
    saveAgainAria: (name: string) => `Simpan ${name} lagi`,
    coverAlt: (name: string) => `Sampul ${name}`,
    note: 'Audio asli · sesi ini saja',
    untitled: 'Postingan tanpa judul',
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

export function SiftTool({ lang = 'en' }: { lang?: HomeLang } = {}) {
  const status = useSyncExternalStore(subscribeSiftEngine, siftEngineStatus);
  useReportWorkerStatus('sift', status, retrySiftEngine);
  const copy = COPY[lang];
  const uid = useId();
  const [input, setInput] = useState('');
  const [opts, setOpts] = useState<SiftOptions>(DEFAULTS);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<{ loaded: number; total: number | null }>({ loaded: 0, total: null });
  const [error, setError] = useState<SiftErrorCode | null>(null);
  const [items, setItems] = useState<SavedItem[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    ensureSiftEngine();
    return () => abortRef.current?.abort();
  }, []);

  const running = phase !== 'idle';
  const canRun = !running && input.trim().length > 0 && status !== 'failed';

  const run = async () => {
    if (!canRun) return;
    const ctl = new AbortController();
    abortRef.current = ctl;
    setError(null);
    setPhase('lookup');
    setProgress({ loaded: 0, total: null });
    try {
      const plan = await resolveClip(input, opts, ctl.signal);
      setPhase('download');
      setProgress({ loaded: 0, total: plan.size });
      const result = await downloadClip(plan, (loaded, total) => setProgress({ loaded, total: total ?? plan.size }), ctl.signal);
      triggerDownload(result.blob, result.filename);
      setItems((prev) => [{ id: ++seq.current, plan, blob: result.blob, filename: result.filename }, ...prev].slice(0, HISTORY_LIMIT));
    } catch (err) {
      const code = err instanceof SiftFailure ? err.code : 'E_PROVIDER';
      if (code !== 'E_CANCELLED') setError(code);
    } finally {
      if (abortRef.current === ctl) abortRef.current = null;
      setPhase('idle');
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

  const setQuality = (quality: SiftQuality) => setOpts((o) => ({ ...o, quality }));
  const setNaming = (naming: SiftNaming) => setOpts((o) => ({ ...o, naming }));
  const showQuality = opts.format === 'auto' || opts.format === 'mp4';
  const showAudioOption = opts.format === 'photo';
  const pct = progress.total ? Math.min(100, Math.round((progress.loaded / progress.total) * 100)) : null;
  const actionLabel =
    phase === 'lookup' ? copy.lookup : phase === 'download' ? copy.downloading(pct, formatBytes(progress.loaded)) : copy.save[opts.format];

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
                if (e.key === 'Enter') void run();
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
            <div className="chop-row">
              <span className="chop-label" id={`${uid}-format`}>
                {copy.format}
              </span>
              <div className="chop-seg" role="group" aria-labelledby={`${uid}-format`}>
                {copy.formats.map((f) => (
                  <button key={f.id} type="button" disabled={running} aria-pressed={opts.format === f.id} onClick={() => setOpts((o) => ({ ...o, format: f.id }))}>
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {showQuality && (
            <div className="chop-field">
              <div className="chop-row">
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
              <div className="chop-row">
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
            </div>
          </details>
        </section>

        {error && (
          <p className="chop-err" role="alert">
            {siftErrorMessage(error, lang)}
          </p>
        )}

        <div className="chop-actions">
          <button type="button" className="chop-go" disabled={!canRun} onClick={() => void run()}>
            {actionLabel}
          </button>
          {running && (
            <button type="button" className="chop-btn is-ghost" onClick={() => abortRef.current?.abort()}>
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

        {items.length > 0 && (
          <>
            <strong className="chop-label">{copy.savedTitle}</strong>
            <ul className="chop-list" aria-label={copy.listAria}>
              {items.map(({ id, plan, blob, filename }) => {
                const name = plan.title.trim() || copy.untitled;
                const badge = plan.format === 'photo' ? (plan.photos.length === 1 && !plan.with_audio ? 'IMG' : 'ZIP') : plan.format.toUpperCase();
                const meta = [
                  `@${plan.author}`,
                  formatDuration(plan.duration_s),
                  variantLabel(plan.variant, lang, plan.photos.length),
                  plan.format === 'photo' && plan.with_audio ? copy.withAudioMeta : '',
                  formatBytes(blob.size),
                ].filter(Boolean);
                return (
                  <li key={id} className="chop-item is-done">
                    <div className="chop-thumb" aria-hidden={!plan.cover_url}>
                      {plan.cover_url ? (
                        <img src={plan.cover_url} alt={copy.coverAlt(name)} referrerPolicy="no-referrer" loading="lazy" />
                      ) : (
                        <span className="chop-thumb-ext">{badge}</span>
                      )}
                    </div>
                    <div className="chop-item-body">
                      <span className="chop-item-name" title={filename}>
                        {name}
                      </span>
                      <span className="chop-item-meta">{meta.join(' · ')}</span>
                    </div>
                    <div className="chop-item-actions">
                      <button type="button" className="chop-save" onClick={() => triggerDownload(blob, filename)} aria-label={copy.saveAgainAria(filename)}>
                        {copy.saveAgain}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <p className="chop-note">{copy.note}</p>
      </div>
    </div>
  );
}
