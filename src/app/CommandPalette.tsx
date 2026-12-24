import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  CATALOG_NOTES,
  CATALOG_PROJECTS,
  type CatalogProjectId,
} from '../config/catalog';
import { EASE_ARR } from '../config/motion';
import type { HomeLang } from '../lib/homeCopy';
import { buildHomeUrl, buildLabUrl, type LabOpenId } from '../lib/labLink';
import { leaveTo } from '../lib/leave';
import { Icon } from '../components/ui/Icon';
import { ESCAPE_PRIORITY } from './escapeStack';
import { useEscapeLayer } from './useEscapeLayer';

export interface CommandPaletteProps {
  open: boolean;
  mode: 'home' | 'lab';
  lang?: HomeLang;
  reduced: boolean;
  onClose: () => void;
  onOpenProjectDossier?: (id: CatalogProjectId) => void;
  onOpenNote?: (slug: string) => void;
  onOpenAbout?: () => void;
  onLaunchLabTool?: (id: LabOpenId, preset?: string) => void;
}

interface PaletteCommand {
  id: string;
  group: 'Tools' | 'Notes' | 'Navigation';
  title: string;
  subtitle: string;
  keywords: string;
  shortcut?: string;
  run: () => void;
}

const GROUP_LABELS: Record<HomeLang, Record<PaletteCommand['group'], string>> = {
  en: { Tools: 'Tools', Notes: 'Notes', Navigation: 'Navigation' },
  id: { Tools: 'Alat', Notes: 'Catatan', Navigation: 'Navigasi' },
};

export function CommandPalette({
  open,
  mode,
  lang = 'en',
  reduced,
  onClose,
  onOpenProjectDossier,
  onOpenNote,
  onOpenAbout,
  onLaunchLabTool,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClose = () => {
    setQuery('');
    setActiveIndex(0);
    onClose();
  };

  useEscapeLayer('command-palette', ESCAPE_PRIORITY.palette, open, handleClose);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const commands = useMemo<PaletteCommand[]>(() => {
    const list: PaletteCommand[] = [];

    for (const project of CATALOG_PROJECTS) {
      list.push({
        id: `tool-${project.id}`,
        group: 'Tools',
        title: project.title,
        subtitle: `${project.tagline} · ${project.runtime}`,
        keywords: `${project.id} ${project.title} ${project.tags.join(' ')} ${project.runtime} ${project.indexNum}`,
        shortcut: mode === 'lab' ? 'Open' : 'Lab ↗',
        run: () => {
          onClose();
          if (mode === 'lab' && onLaunchLabTool) {
            onLaunchLabTool(project.id, project.defaultPresetId);
          } else {
            leaveTo(buildLabUrl({ open: project.id, preset: project.defaultPresetId, lang }, import.meta.env.BASE_URL), reduced);
          }
        },
      });
      if (mode === 'home' && onOpenProjectDossier) {
        list.push({
          id: `dossier-${project.id}`,
          group: 'Tools',
          title: `${project.title} · Dossier`,
          subtitle: `Inspect architecture, presets & summary (${project.indexNum})`,
          keywords: `dossier info summary ${project.id} ${project.title} ${project.tags.join(' ')}`,
          run: () => {
            onClose();
            onOpenProjectDossier(project.id);
          },
        });
      }
    }

    for (const note of CATALOG_NOTES) {
      list.push({
        id: `note-${note.slug}`,
        group: 'Notes',
        title: note.title,
        subtitle: `${note.subtitle} (${note.readTime})`,
        keywords: `note essay article ${note.slug} ${note.title} ${note.tags.join(' ')} ${note.projectId}`,
        run: () => {
          onClose();
          if (mode === 'home' && onOpenNote) {
            onOpenNote(note.slug);
          } else {
            leaveTo(`${buildHomeUrl(import.meta.env.BASE_URL, lang)}#/notes/${note.slug}`, reduced);
          }
        },
      });
    }

    if (mode === 'home') {
      list.push({
        id: 'nav-lab',
        group: 'Navigation',
        title: lang === 'id' ? 'Buka Lab' : 'Open Lab',
        subtitle:
          lang === 'id'
            ? 'Buka desktop penuh dengan jendela alat Python & model'
            : 'Launch the desktop workspace with floating windows',
        keywords: 'lab workspace tools desktop os ruang',
        shortcut: '↗',
        run: () => {
          onClose();
          leaveTo(buildLabUrl({ lang }, import.meta.env.BASE_URL), reduced);
        },
      });
      if (onOpenAbout) {
        list.push({
          id: 'nav-about',
          group: 'Navigation',
          title: lang === 'id' ? 'Tentang Cassandra' : 'About Cassandra',
          subtitle:
            lang === 'id'
              ? 'Cerita singkat, topik yang dipelajari & cara kerjanya'
              : 'Short story, topics & how these tools work',
          keywords: 'about profile bio cassandra dossier kenalan profil',
          run: () => {
            onClose();
            onOpenAbout();
          },
        });
      }
    } else {
      list.push({
        id: 'nav-home',
        group: 'Navigation',
        title: lang === 'id' ? 'Kembali ke Beranda' : 'Return to Editorial Index',
        subtitle:
          lang === 'id'
            ? 'Halaman utama, uji coba interaktif & catatan'
            : 'Paper & Ink front page, showcase & notes',
        keywords: 'home index editorial notes front beranda',
        shortcut: '←',
        run: () => {
          onClose();
          leaveTo(buildHomeUrl(import.meta.env.BASE_URL, lang), reduced);
        },
      });
      if (onLaunchLabTool) {
        list.push({
          id: 'nav-projects-win',
          group: 'Navigation',
          title: lang === 'id' ? 'Jendela Direktori Proyek' : 'Projects Directory Window',
          subtitle:
            lang === 'id'
              ? 'Lihat README, versi & perintah pemasangan'
              : 'Browse READMEs, versions & install snippets',
          keywords: 'projects readme catalog directory proyek',
          run: () => {
            onClose();
            onLaunchLabTool('projects');
          },
        });
      }
    }

    return list;
  }, [lang, mode, onClose, onLaunchLabTool, onOpenAbout, onOpenNote, onOpenProjectDossier, reduced]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((cmd) => `${cmd.title} ${cmd.subtitle} ${cmd.keywords}`.toLowerCase().includes(q));
  }, [commands, query]);

  const clampedIndex = filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1);

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (filtered.length > 0) setActiveIndex((clampedIndex + 1) % filtered.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (filtered.length > 0) setActiveIndex((clampedIndex - 1 + filtered.length) % filtered.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      filtered[clampedIndex]?.run();
    }
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div key="cmd-palette-overlay" className="cmd-overlay" lang={lang}>
          <motion.div
            className="cmd-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0.1 : 0.16, ease: 'easeOut' }}
            onClick={handleClose}
            aria-hidden
          />
          <motion.div
            className="cmd-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'id' ? 'Palet perintah' : 'Command palette'}
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -8 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: -6 }}
            transition={{ duration: reduced ? 0.1 : 0.18, ease: EASE_ARR }}
          >
            <div className="cmd-input-row">
              <svg className="cmd-search-icon" viewBox="0 0 20 20" width="16" height="16" aria-hidden>
                <circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" strokeWidth="1.75" />
                <path d="m13.8 13.8 3.7 3.7" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
              </svg>
              <input
                ref={inputRef}
                type="search"
                className="cmd-input"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={onInputKeyDown}
                placeholder={
                  lang === 'id'
                    ? 'Cari alat, catatan, atau lompat ke Lab…'
                    : 'Search tools, notes, or jump to Lab…'
                }
                aria-label={lang === 'id' ? 'Cari alat dan catatan' : 'Search tools and notes'}
              />
              <button
                type="button"
                className="cmd-close-btn"
                onClick={handleClose}
                aria-label={lang === 'id' ? 'Tutup palet perintah' : 'Close command palette'}
              >
                <Icon name="close" size={14} />
              </button>
            </div>

            <div className="cmd-list" role="listbox" aria-label={lang === 'id' ? 'Aksi cepat' : 'Quick actions'}>
              {filtered.length === 0 ? (
                <p className="cmd-empty">
                  {lang === 'id'
                    ? `Tidak ada hasil yang cocok untuk “${query}”.`
                    : `No matching tools or notes for “${query}”.`}
                </p>
              ) : (
                filtered.map((cmd, idx) => {
                  const selected = idx === clampedIndex;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={selected ? 'cmd-item is-selected' : 'cmd-item'}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={cmd.run}
                    >
                      <span className="cmd-item-copy">
                        <span className="cmd-item-title">{cmd.title}</span>
                        <span className="cmd-item-sub">{cmd.subtitle}</span>
                      </span>
                      <span className="cmd-item-meta">
                        <span className="cmd-item-group">{GROUP_LABELS[lang][cmd.group]}</span>
                        {cmd.shortcut && <kbd className="cmd-kbd">{cmd.shortcut}</kbd>}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <footer className="cmd-foot" aria-hidden>
              <span>{lang === 'id' ? '↑↓ Pilih' : '↑↓ Navigate'}</span>
              <span>{lang === 'id' ? '↵ Buka' : '↵ Open'}</span>
              <span>{lang === 'id' ? 'Esc Tutup' : 'Esc Close'}</span>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
