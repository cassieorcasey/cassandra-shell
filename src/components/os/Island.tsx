import { memo } from 'react';
import { getHomeCopy, type HomeLang } from '../../lib/homeCopy';
import { buildHomeUrl } from '../../lib/labLink';
import { leaveTo } from '../../lib/leave';
import { ProjectsLink } from './ProjectsLink';

export type SuiteSpace = 'home' | 'projects';

interface Props {
  space?: SuiteSpace;
  lang?: HomeLang;
  onChangeLang?: (next: HomeLang) => void;
  reduced?: boolean;
  blocked?: boolean;
  onNavigateHome?: () => void;
}

export const Island = memo(function Island({
  space = 'home',
  lang = 'en',
  onChangeLang,
  reduced = false,
  blocked = false,
  onNavigateHome,
}: Props) {
  const copy = getHomeCopy(lang);
  const nav = copy.nav;

  return (
    <>
      {space === 'home' && <div className="suite-top-veil" aria-hidden />}
      <header className="island suite-island" data-space={space} lang={lang} inert={blocked}>
        <nav className="island-spaces" aria-label="csOS">
          {space === 'projects' ? (
            <>
              <a
                className="home-tab"
                href={buildHomeUrl(import.meta.env.BASE_URL, lang)}
                onClick={(event) => {
                  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  leaveTo(event.currentTarget.href, reduced);
                }}
              >
                {nav.read}
              </a>
              <span className="home-tab is-active" aria-current="page">
                {nav.play}
              </span>
            </>
          ) : (
            <>
              {onNavigateHome ? (
                <button type="button" className="home-tab is-active" aria-current="page" onClick={onNavigateHome}>
                  {nav.read}
                </button>
              ) : (
                <span className="home-tab is-active" aria-current="page">
                  {nav.read}
                </span>
              )}
              <ProjectsLink className="home-tab" lang={lang} reduced={reduced} showArrow={false}>
                {nav.play}
              </ProjectsLink>
            </>
          )}
        </nav>

        {onChangeLang && (
          <>
            <span className="island-sep" aria-hidden />
            <div className="island-lang" role="group" aria-label={copy.langToggleLabel}>
              <button
                type="button"
                className="island-lang-btn"
                aria-pressed={lang === 'en'}
                onClick={() => onChangeLang('en')}
              >
                EN
              </button>
              <button
                type="button"
                className="island-lang-btn"
                aria-pressed={lang === 'id'}
                onClick={() => onChangeLang('id')}
              >
                ID
              </button>
            </div>
          </>
        )}
      </header>
    </>
  );
});
