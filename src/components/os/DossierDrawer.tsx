import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ESCAPE_PRIORITY } from '../../app/escapeStack';
import { useEscapeLayer } from '../../app/useEscapeLayer';
import { CATALOG_PROJECTS, type CatalogProjectId, type ProjectItem } from '../../config/catalog';
import { DOSSIER_PROFILE } from '../../lib/dossier';
import { getHomeCopy, type HomeLang } from '../../lib/homeCopy';
import { ProjectTile } from '../../tools/ProjectTile';
import { Icon } from '../ui/Icon';
import { ProjectsLink } from './ProjectsLink';

export type DossierState =
  | { kind: 'closed' }
  | { kind: 'about' }
  | { kind: 'project'; project: ProjectItem };

interface Props {
  state: DossierState;
  lang: HomeLang;
  activeTool: CatalogProjectId;
  reduced: boolean;
  copiedEmail: boolean;
  githubUrl: string;
  onCopyEmail: () => void;
  onSelectTool: (id: CatalogProjectId) => void;
  onOpenNote: (slug: string) => void;
  onClose: () => void;
}

const SPRING_DRAWER = { type: 'spring', stiffness: 420, damping: 36, mass: 0.9 } as const;

export function DossierDrawer({
  state,
  lang,
  activeTool,
  reduced,
  copiedEmail,
  githubUrl,
  onCopyEmail,
  onSelectTool,
  onOpenNote,
  onClose,
}: Props) {
  const open = state.kind !== 'closed';
  const closeRef = useRef<HTMLButtonElement>(null);
  const copy = getHomeCopy(lang);

  useEscapeLayer('dossier-drawer', ESCAPE_PRIORITY.drawer, open, onClose);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      closeRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const featuredStage = CATALOG_PROJECTS.filter((p) => p.featuredInStage);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div key="dossier-overlay" className="dossier-overlay" lang={lang}>
          <motion.div
            className="dossier-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0.1 : 0.2, ease: 'easeOut' }}
            onClick={onClose}
            aria-hidden
          />
          <motion.aside
            id="dossier-drawer"
            className="dossier-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dossier-drawer-title"
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: 24 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, x: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, x: 24 }}
            transition={reduced ? { duration: 0.12 } : SPRING_DRAWER}
          >
            <span className="dossier-handle" aria-hidden />
            {state.kind === 'project' ? (
              <>
                <header className="dossier-drawer-head">
                  <div className="dossier-drawer-identity dossier-drawer-identity--project">
                    <ProjectTile id={state.project.id} size={34} />
                    <div>
                      <p className="dossier-drawer-eyebrow">
                        {state.project.indexNum} · {state.project.tags.join(' / ')}
                      </p>
                      <h2 id="dossier-drawer-title">{state.project.title}</h2>
                    </div>
                  </div>
                  <button
                    ref={closeRef}
                    type="button"
                    className="dossier-close"
                    onClick={onClose}
                    aria-label={`Close ${state.project.title} dossier`}
                  >
                    <Icon name="close" size={16} />
                  </button>
                </header>

                <p className="dossier-drawer-bio">{state.project.summary}</p>

                <section className="dossier-drawer-section" aria-labelledby="dossier-arch-title">
                  <h3 id="dossier-arch-title">{copy.projectDossier.architectureTitle}</h3>
                  <dl className="dossier-stack">
                    <div className="dossier-stack-row">
                      <dt>{copy.projectDossier.runtimeLabel}</dt>
                      <dd>{state.project.runtime}</dd>
                    </div>
                    <div className="dossier-stack-row">
                      <dt>{copy.projectDossier.designLabel}</dt>
                      <dd>{state.project.architecture}</dd>
                    </div>
                  </dl>
                </section>

                {state.project.presets && state.project.presets.length > 0 && (
                  <section className="dossier-drawer-section" aria-labelledby="dossier-presets-title">
                    <h3 id="dossier-presets-title">{copy.projectDossier.presetsTitle}</h3>
                    <div className="dossier-preset-list">
                      {state.project.presets.map((preset) => (
                        <ProjectsLink
                          key={preset.id}
                          className="dossier-preset-link"
                          lang={lang}
                          reduced={reduced}
                          open={state.project.id}
                          preset={preset.id}
                          showArrow={false}
                        >
                          <span>{preset.label}</span>
                        </ProjectsLink>
                      ))}
                    </div>
                  </section>
                )}

                <div className="dossier-drawer-foot">
                  <ProjectsLink
                    className="suite-btn suite-btn--primary suite-btn--sm"
                    lang={lang}
                    reduced={reduced}
                    open={state.project.id}
                    preset={state.project.defaultPresetId}
                    showArrow={false}
                  >
                    {copy.projectDossier.openInLab}
                  </ProjectsLink>
                  {state.project.noteSlug && (
                    <button
                      type="button"
                      className="suite-btn suite-btn--secondary suite-btn--sm"
                      onClick={() => {
                        const slug = state.project.noteSlug!;
                        onClose();
                        onOpenNote(slug);
                      }}
                    >
                      {copy.projectDossier.readNote}
                    </button>
                  )}
                  {state.project.repoUrl && (
                    <a
                      className="suite-text-link suite-text-link--sm"
                      href={state.project.repoUrl}
                      target="_blank"
                      rel="noopener"
                    >
                      {copy.projectDossier.source}
                    </a>
                  )}
                </div>
              </>
            ) : (
              <>
                <header className="dossier-drawer-head">
                  <div className="dossier-drawer-identity">
                    <h2 id="dossier-drawer-title">{DOSSIER_PROFILE.name}</h2>
                    <p className="dossier-drawer-role">{copy.about.subtitle}</p>
                  </div>
                  <button
                    ref={closeRef}
                    type="button"
                    className="dossier-close"
                    onClick={onClose}
                    aria-label="Close About Cassandra panel"
                  >
                    <Icon name="close" size={16} />
                  </button>
                </header>

                <div className="dossier-greeting-block">
                  <p className="dossier-greeting-lead">{copy.about.greeting}</p>
                  <p className="dossier-drawer-bio">{copy.about.story}</p>
                </div>

                <section className="dossier-drawer-section" aria-labelledby="dossier-areas-title">
                  <h3 id="dossier-areas-title">{copy.about.interestsTitle}</h3>
                  <ul className="dossier-areas">
                    {copy.about.interests.map((area) => (
                      <li key={area}>{area}</li>
                    ))}
                  </ul>
                </section>

                <section className="dossier-drawer-section" aria-labelledby="dossier-stack-title">
                  <h3 id="dossier-stack-title">{copy.about.craftTitle}</h3>
                  <dl className="dossier-stack">
                    {copy.about.craftRows.map((row) => (
                      <div key={row.label} className="dossier-stack-row">
                        <dt>{row.label}</dt>
                        <dd>{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>

                <section className="dossier-drawer-section" aria-labelledby="dossier-tools-title">
                  <h3 id="dossier-tools-title">{copy.about.stageToolsTitle}</h3>
                  <div className="dossier-tool-links">
                    {featuredStage.map((tool) => (
                      <button
                        key={tool.id}
                        type="button"
                        className="dossier-tool-btn"
                        aria-pressed={activeTool === tool.id}
                        onClick={() => {
                          onSelectTool(tool.id);
                          onClose();
                        }}
                      >
                        <ProjectTile id={tool.id} size={28} />
                        <span className="dossier-tool-copy">
                          <strong>{tool.title}</strong>
                          <span>{copy.contents.projectTaglines[tool.id] ?? tool.tagline}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>

                <div className="dossier-drawer-foot">
                  <ProjectsLink className="suite-btn suite-btn--primary suite-btn--sm" lang={lang} reduced={reduced} showArrow={false}>
                    {copy.about.openLab}
                  </ProjectsLink>
                  <button
                    type="button"
                    className="suite-btn suite-btn--secondary suite-btn--sm"
                    onClick={onCopyEmail}
                  >
                    {copiedEmail ? copy.about.copiedEmail : copy.about.copyEmail}
                  </button>
                  <a
                    className="suite-text-link suite-text-link--sm"
                    href={githubUrl}
                    target="_blank"
                    rel="noopener"
                  >
                    {copy.about.github}
                  </a>
                </div>
              </>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
