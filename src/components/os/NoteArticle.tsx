import { getPresetById, getProjectById, type CatalogNote } from '../../config/catalog';
import { getHomeCopy, type HomeLang } from '../../lib/homeCopy';
import { ProjectTile } from '../../tools/ProjectTile';
import { ProjectsLink } from './ProjectsLink';

interface Props {
  note: CatalogNote;
  lang?: HomeLang;
  reduced: boolean;
  onBack: () => void;
}

export function NoteArticle({ note, lang = 'en', reduced, onBack }: Props) {
  const project = getProjectById(note.projectId);
  const preset = getPresetById(note.projectId, note.presetId);
  const copy = getHomeCopy(lang).noteArticle;

  return (
    <article className="note-article" lang={lang}>
      <div className="note-article-wrap">
        <button type="button" className="note-back-btn" onClick={onBack}>
          <span aria-hidden>←</span> {copy.backToIndex}
        </button>

        <header className="note-article-head">
          <div className="note-article-meta">
            <span>{note.date}</span>
            <span aria-hidden>·</span>
            <span>{note.readTime}</span>
            <span aria-hidden>·</span>
            <span>{note.tags.join(' / ')}</span>
          </div>
          <h1 className="note-article-title">{note.title}</h1>
          <p className="note-article-sub">{note.subtitle}</p>
        </header>

        <div className="note-article-body">
          {note.sections.map((section) => (
            <section key={section.heading} className="note-section">
              <h2>{section.heading}</h2>
              {section.paragraphs.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
              {section.formula && (
                <pre className="note-formula">
                  <code>{section.formula}</code>
                </pre>
              )}
            </section>
          ))}
        </div>

        {project && (
          <aside className="note-inline-widget" aria-label="Related Lab tool">
            <div className="note-widget-left">
              <ProjectTile id={project.id} size={36} />
              <div>
                <p className="note-widget-kicker">{copy.companionKicker}</p>
                <strong className="note-widget-title">{project.title}</strong>
                <p className="note-widget-sub">
                  {preset ? `${copy.presetPrefix}: ${preset.label}` : project.tagline}
                </p>
              </div>
            </div>
            <ProjectsLink
              className="suite-btn suite-btn--primary suite-btn--sm"
              lang={lang}
              reduced={reduced}
              open={project.id}
              preset={preset?.id}
              showArrow={false}
            >
              {copy.openInLab}
            </ProjectsLink>
          </aside>
        )}
      </div>
    </article>
  );
}
