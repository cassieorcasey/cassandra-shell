import { getHomeCopy, type HomeLang, type StageToolId } from '../../lib/homeCopy';
import { ProjectTile } from '../../tools/ProjectTile';
import { ProjectsLink } from './ProjectsLink';

interface Props {
  lang: HomeLang;
  isDossierOpen: boolean;
  reduced: boolean;
  onOpenAbout: (trigger: HTMLButtonElement | null) => void;
  onExploreTools: () => void;
  onSelectDeskTool: (id: StageToolId) => void;
}

export function HeroDossier({
  lang,
  isDossierOpen,
  reduced,
  onOpenAbout,
  onExploreTools,
  onSelectDeskTool,
}: Props) {
  const copy = getHomeCopy(lang);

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
        <p className="hero-desk-label">{copy.hero.tinkeringLabel}</p>
        <ul className="hero-desk-list">
          {copy.hero.tinkeringItems.map((item) => {
            const stageId: StageToolId =
              item.projectId === 'vertex' || item.projectId === 'localkey' || item.projectId === 'ideavault'
                ? item.projectId
                : 'vertex';
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className="hero-desk-item"
                  onClick={() => onSelectDeskTool(stageId)}
                >
                  <ProjectTile id={item.projectId} size={38} />
                  <span className="hero-desk-copy">
                    <strong className="hero-desk-title">{item.title}</strong>
                    <span className="hero-desk-note">{item.note}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="hero-desk-foot">{copy.about.craftRows[2]?.value}</p>
      </aside>
    </div>
  );
}
