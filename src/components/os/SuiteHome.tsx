import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CATALOG_TAGS,
  filterCatalogByTag,
  type CatalogProjectId,
  type CatalogTag,
  type ProjectItem,
} from '../../config/catalog';
import { getHomeCopy, type HomeLang } from '../../lib/homeCopy';
import { BackgroundCanvas } from './BackgroundCanvas';
import { DossierDrawer, type DossierState } from './DossierDrawer';
import { HeroDossier } from './HeroDossier';
import { InteractiveLab, type StageToolId } from './InteractiveLab';
import { ProjectsLink } from './ProjectsLink';

interface Props {
  lang: HomeLang;
  reduced: boolean;
  dossierState: DossierState;
  onOpenAbout: (trigger: HTMLButtonElement | null) => void;
  onOpenProjectDossier: (project: ProjectItem, trigger: HTMLButtonElement | null) => void;
  onCloseDossier: () => void;
  onOpenNote: (slug: string) => void;
  onOpenPalette: () => void;
}

const CONTACT_EMAIL = 'sheishirorakki@gmail.com';
const GITHUB_URL = 'https://github.com/cassieorcasey';

export function SuiteHome({
  lang,
  reduced,
  dossierState,
  onOpenAbout,
  onOpenProjectDossier,
  onCloseDossier,
  onOpenNote,
  onOpenPalette,
}: Props) {
  const [activeTool, setActiveTool] = useState<StageToolId>('vertex');
  const [activeTag, setActiveTag] = useState<CatalogTag>('All');
  const [copied, setCopied] = useState(false);
  const showcaseRef = useRef<HTMLElement | null>(null);
  const copy = getHomeCopy(lang);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  const exploreTools = useCallback(() => {
    showcaseRef.current?.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'start',
    });
  }, [reduced]);

  const selectFromDossier = useCallback(
    (id: CatalogProjectId) => {
      if (id === 'vertex' || id === 'localkey' || id === 'ideavault') {
        setActiveTool(id);
      }
      showcaseRef.current?.scrollIntoView({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'start',
      });
    },
    [reduced],
  );

  const copyEmail = () => {
    const clip = navigator.clipboard;
    if (clip?.writeText) {
      clip.writeText(CONTACT_EMAIL).then(
        () => setCopied(true),
        () => {
          window.location.href = `mailto:${CONTACT_EMAIL}`;
        },
      );
      return;
    }
    window.location.href = `mailto:${CONTACT_EMAIL}`;
  };

  const visibleProjects = filterCatalogByTag(activeTag);
  const isDossierOpen = dossierState.kind !== 'closed';

  return (
    <div className="suite-home" data-active-tool={activeTool} lang={lang}>
      <BackgroundCanvas activeTool={activeTool} reduced={reduced} />
      <section className="suite-hero-band" aria-labelledby="suite-title">
        <div className="suite-wrap">
          <HeroDossier
            lang={lang}
            isDossierOpen={isDossierOpen}
            reduced={reduced}
            onOpenAbout={onOpenAbout}
            onExploreTools={exploreTools}
          />
        </div>
      </section>

      <section
        ref={showcaseRef}
        id="showcase"
        className="suite-chapter suite-showcase-band"
        aria-label="Interactive stage showcase"
      >
        <div className="suite-wrap">
          <InteractiveLab
            lang={lang}
            activeTool={activeTool}
            reduced={reduced}
            onSelectTool={setActiveTool}
            onOpenNote={onOpenNote}
          />
        </div>
      </section>

      <section className="suite-chapter suite-index-band" aria-labelledby="book-index-heading">
        <div className="suite-wrap">
          <div className="index-head-row">
            <h2 id="book-index-heading" className="book-index-heading">
              {copy.contents.heading}
            </h2>
            <div className="index-tag-filters" role="group" aria-label={copy.contents.filterLabel}>
              {CATALOG_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className="index-tag-btn"
                  aria-pressed={activeTag === tag}
                  onClick={() => setActiveTag(tag)}
                >
                  {copy.contents.tags[tag]}
                </button>
              ))}
            </div>
          </div>

          <ol className="book-index">
            {visibleProjects.map((project) => (
              <li key={project.id} className="book-index-item">
                <button
                  type="button"
                  className="book-index-row"
                  aria-haspopup="dialog"
                  onClick={(event) => onOpenProjectDossier(project, event.currentTarget)}
                >
                  <span className="book-index-num" aria-hidden>
                    {project.indexNum}
                  </span>
                  <span className="book-index-copy">
                    <span className="book-index-title-row">
                      <strong className="book-index-title">{project.title}</strong>
                      <span className="book-index-tags">
                        {project.tags.map((t) => (
                          <span key={t} className="book-index-tag">
                            {copy.contents.tags[t]}
                          </span>
                        ))}
                      </span>
                    </span>
                    <span className="book-index-summary">
                      {copy.contents.projectTaglines[project.id] ?? project.tagline}
                    </span>
                  </span>
                  <span className="book-index-action">
                    <span>{copy.contents.dossierCta}</span>
                    <span className="book-index-arrow" aria-hidden>
                      →
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="suite-wrap">
        <footer className="suite-colophon">
          <p className="colophon-lead">{copy.footer.lead}</p>
          <p className="colophon-note">{copy.footer.note}</p>
          <nav className="colophon-links" aria-label="Colophon links">
            <button type="button" className="colophon-link" onClick={onOpenPalette}>
              {copy.footer.quickJump} <kbd className="colophon-kbd">⌘K</kbd>
            </button>
            <span className="colophon-sep" aria-hidden>
              ·
            </span>
            <button type="button" className="colophon-link" onClick={copyEmail}>
              {copied ? copy.footer.copiedEmail : copy.footer.copyEmail}
            </button>
            <span className="colophon-sep" aria-hidden>
              ·
            </span>
            <a className="colophon-link" href={GITHUB_URL} target="_blank" rel="noopener">
              {copy.footer.github}
            </a>
            <span className="colophon-sep" aria-hidden>
              ·
            </span>
            <ProjectsLink className="colophon-link" lang={lang} reduced={reduced} showArrow={false}>
              {copy.footer.openLab}
            </ProjectsLink>
          </nav>
          <span className="sr-only" aria-live="polite">
            {copied ? `Email ${CONTACT_EMAIL} copied to clipboard.` : ''}
          </span>
        </footer>
      </div>

      <DossierDrawer
        state={dossierState}
        lang={lang}
        activeTool={activeTool}
        reduced={reduced}
        copiedEmail={copied}
        githubUrl={GITHUB_URL}
        onCopyEmail={copyEmail}
        onSelectTool={selectFromDossier}
        onOpenNote={onOpenNote}
        onClose={onCloseDossier}
      />
    </div>
  );
}
