import { useCallback, useEffect, useState } from 'react';
import {
  DESK_COMMITS_URL,
  DESK_POLL_MS,
  FALLBACK_DESK_COMMITS,
  formatRelativeTime,
  parseGitHubCommits,
  type DeskCommitItem,
  type DeskFeedStatus,
} from '../../lib/deskActivity';
import { getHomeCopy, type HomeLang } from '../../lib/homeCopy';
import { Glyph, ProjectTile } from '../../tools/ProjectTile';
import { ProjectsLink } from './ProjectsLink';

interface Props {
  lang: HomeLang;
  isDossierOpen: boolean;
  reduced: boolean;
  onOpenAbout: (trigger: HTMLButtonElement | null) => void;
  onExploreTools: () => void;
}

const FEED_LABELS: Record<
  HomeLang,
  {
    live: string;
    loading: string;
    snapshot: string;
    refresh: string;
    viewAll: string;
  }
> = {
  en: {
    live: 'Live from GitHub',
    loading: 'Syncing with GitHub',
    snapshot: 'Latest saved snapshot',
    refresh: 'Refresh',
    viewAll: 'History',
  },
  id: {
    live: 'Terhubung ke GitHub',
    loading: 'Memuat dari GitHub',
    snapshot: 'Catatan tersimpan',
    refresh: 'Muat ulang',
    viewAll: 'Riwayat',
  },
};

function RepoTile() {
  return (
    <span className="app-tile project-tile" data-app="projects" style={{ '--tile': '38px' } as React.CSSProperties} aria-hidden>
      <Glyph
        kind="projects"
        size={48}
        body={
          <>
            <rect className="glyph-back" x="10.5" y="6" width="27" height="21" rx="5.2" />
            <rect className="glyph-mid" x="7.5" y="12" width="33" height="22.5" rx="6" />
            <rect x="5.2" y="18.8" width="37.6" height="23.2" rx="6.8" fill="currentColor" />
          </>
        }
        holes={
          <>
            <rect x="12.8" y="26.2" width="15" height="3.6" rx="1.8" stroke="none" />
            <rect x="12.8" y="32.6" width="9.8" height="3.6" rx="1.8" stroke="none" />
          </>
        }
      />
    </span>
  );
}

export function HeroDossier({
  lang,
  isDossierOpen,
  reduced,
  onOpenAbout,
  onExploreTools,
}: Props) {
  const copy = getHomeCopy(lang);
  const feedCopy = FEED_LABELS[lang];

  const [commits, setCommits] = useState<readonly DeskCommitItem[]>(FALLBACK_DESK_COMMITS);
  const [status, setStatus] = useState<DeskFeedStatus>('loading');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [tick, setTick] = useState(0);

  const triggerRefresh = useCallback(() => {
    setStatus('loading');
    setTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const load = async () => {
      try {
        const res = await fetch(DESK_COMMITS_URL, {
          headers: { Accept: 'application/vnd.github+json' },
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json: unknown = await res.json();
        const next = parseGitHubCommits(json, 2);
        if (!active) return;
        if (next.length > 0) {
          setCommits(next);
          setStatus('live');
          setNowMs(Date.now());
        } else {
          setStatus('snapshot');
        }
      } catch {
        if (!active || controller.signal.aborted) return;
        setStatus('snapshot');
        setNowMs(Date.now());
      }
    };

    void load();

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void load();
      }
    }, DESK_POLL_MS);

    const clockTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
      }
    }, 60_000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      active = false;
      controller.abort();
      window.clearInterval(pollTimer);
      window.clearInterval(clockTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [tick]);

  const statusLabel = status === 'live' ? feedCopy.live : status === 'loading' ? feedCopy.loading : feedCopy.snapshot;

  return (
    <div className="hero-grid">
      <div className="suite-hero-copy">
        <p className="hero-byline">
          <span className="hero-byline-text">
            <span className="byline-greeting">
              {copy.hero.greetingPrefix} <strong className="byline-name">{copy.hero.name}</strong>
            </span>
            <span className="byline-dot" aria-hidden>
              ·
            </span>
            <span className="byline-role-plain">{copy.hero.role}</span>
          </span>
        </p>

        <h1 id="suite-title" className="suite-h1">
          {copy.hero.headline}
        </h1>

        <p className="suite-lead">{copy.hero.lead}</p>

        <div className="suite-actions">
          <button type="button" className="suite-btn suite-btn--primary" onClick={onExploreTools}>
            {copy.hero.primaryCta}
          </button>
          <ProjectsLink className="suite-btn suite-btn--secondary" lang={lang} reduced={reduced} showArrow={false}>
            {copy.hero.secondaryCta}
          </ProjectsLink>
          <button
            type="button"
            className="suite-text-link"
            aria-expanded={isDossierOpen}
            aria-controls="dossier-drawer"
            aria-haspopup="dialog"
            onClick={(event) => onOpenAbout(event.currentTarget)}
          >
            {copy.hero.aboutCta}
          </button>
        </div>
      </div>

      <aside className="hero-desk-card" aria-label={copy.hero.tinkeringLabel}>
        <div className="hero-desk-head">
          <p className="hero-desk-label">{copy.hero.tinkeringLabel}</p>
          <button
            type="button"
            className="hero-desk-refresh"
            onClick={triggerRefresh}
            disabled={status === 'loading'}
            aria-label={feedCopy.refresh}
          >
            {feedCopy.refresh}
          </button>
        </div>

        <ul className="hero-desk-list" aria-live="polite">
          {commits.map((item) => (
            <li key={item.sha}>
              <a
                className="hero-desk-item"
                href={item.url}
                target="_blank"
                rel="noopener"
              >
                {item.projectId ? <ProjectTile id={item.projectId} size={38} /> : <RepoTile />}
                <span className="hero-desk-copy">
                  <strong className="hero-desk-title">{item.message}</strong>
                  <span className="hero-desk-meta">
                    <span>{item.shortSha}</span>
                    <span aria-hidden>·</span>
                    <span>{formatRelativeTime(item.dateIso, nowMs, lang)}</span>
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>

        <div className="hero-desk-foot-row">
          <span className="hero-desk-status" data-status={status}>
            <span className="hero-desk-dot" aria-hidden />
            <span>{statusLabel}</span>
          </span>
          <a
            className="hero-desk-history"
            href="https://github.com/cassieorcasey/csOS/commits/main"
            target="_blank"
            rel="noopener"
          >
            {feedCopy.viewAll}
          </a>
        </div>
      </aside>
    </div>
  );
}
