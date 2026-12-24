import type { HomeLang } from '../../lib/homeCopy';

export type WorkerState = 'idle' | 'loading' | 'ready' | 'error';

interface Props {
  status: WorkerState;
  lang?: HomeLang;
  label?: string;
  onRetry?: () => void;
}

const LABELS: Record<HomeLang, Record<WorkerState, string> & { retry: string; retryTitle: string }> = {
  en: {
    idle: 'Idle',
    loading: 'Loading',
    ready: 'Ready',
    error: 'Error',
    retry: 'Retry',
    retryTitle: 'Failed to load. Click to retry.',
  },
  id: {
    idle: 'Menunggu',
    loading: 'Memuat',
    ready: 'Siap',
    error: 'Gagal',
    retry: 'Coba lagi',
    retryTitle: 'Gagal memuat. Klik untuk coba lagi.',
  },
};

export function WorkerStatusPill({ status, lang = 'en', label, onRetry }: Props) {
  const dict = LABELS[lang];
  const text = label ?? dict[status];
  if (status === 'error' && onRetry) {
    return (
      <button
        type="button"
        className="worker-pill worker-pill--btn"
        data-status={status}
        onClick={onRetry}
        title={dict.retryTitle}
      >
        <span className="worker-pill-dot" aria-hidden />
        <span>
          {text} · {dict.retry}
        </span>
      </button>
    );
  }
  return (
    <span className="worker-pill" data-status={status} role="status" aria-live="polite">
      <span className="worker-pill-dot" aria-hidden />
      <span>{text}</span>
    </span>
  );
}
