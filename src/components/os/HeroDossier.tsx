import { getHomeCopy, type HomeLang } from '../../lib/homeCopy';
import { ProjectsLink } from './ProjectsLink';

interface Props {
  lang: HomeLang;
  isDossierOpen: boolean;
  reduced: boolean;
  onOpenAbout: (trigger: HTMLButtonElement | null) => void;
  onExploreTools: () => void;
}

export function HeroDossier({
  lang,
  isDossierOpen,
  reduced,
  onOpenAbout,
  onExploreTools,
}: Props) {
  const copy = getHomeCopy(lang);

  return (
    <div className="hero-book-wrap hero-book-wrap--single">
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
            {copy.hero.primaryCta} <span aria-hidden>↓</span>
          </button>
          <ProjectsLink className="suite-btn suite-btn--secondary" lang={lang} reduced={reduced} showArrow={false}>
            {copy.hero.secondaryCta} <span aria-hidden>↗</span>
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

      <svg className="hero-rule-svg" viewBox="0 0 960 2" preserveAspectRatio="none" aria-hidden focusable="false">
        <line x1="0" y1="1" x2="960" y2="1" stroke="var(--paper-border-strong)" strokeWidth="1" />
      </svg>
    </div>
  );
}
