import { useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePerfLite } from '../hooks/usePerfLite';
import type { HomeLang } from '../lib/homeCopy';
import {
  DRAFT_KEY,
  INBOX_KEY,
  MAX_IDEA,
  VAULT_KEY,
  addIdea,
  applyConversion,
  applyImport,
  boardItems,
  branchHint,
  counterVisible,
  escAction,
  fabState,
  importSummary,
  isIdea,
  isNote,
  localStamp,
  mergeLists,
  newId,
  noteSource,
  parseDraft,
  planImport,
  replaceIdea,
  replaceNote,
  persistConversion,
  pendingCount,
  readKey,
  relativeTime,
  removeIdea,
  restoreIdea,
  shouldSubmit,
  tagSegments,
  takenNames,
  tryReadKey,
  writeKey,
  type BoardItem,
  type Filter,
  type Idea,
  type ImportFile,
  type ImportPlan,
  type ImportResult,
  type Note,
} from './ideavault';
import { convertIdeas, ensureIdeaEngine, ideaEngineStatus, importMarkdown, renderNote, retryIdeaEngine, subscribeIdeaEngine } from './ideavaultEngine';
import { ivStyle } from './ideavaultTheme';
import { ChipCheck, IdeaSheet, type SaveResult } from './IdeaSheet';
import { ImportSheet } from './ImportSheet';
import { useVoice } from './useVoice';
import { EASE_SUITE } from './motion';
import { useReportWorkerStatus } from './workerStatusBus';

const COPY = {
  en: {
    filters: [
      { id: 'all' as Filter, label: 'All' },
      { id: 'pending' as Filter, label: 'Drafts' },
      { id: 'md' as Filter, label: 'Markdown' },
    ],
    empty: {
      all: 'No ideas yet.',
      pending: 'No drafts.',
      md: 'No notes yet.',
    } as Record<Filter, string>,
    storageFail: 'Storage full or blocked',
    saved: 'Idea saved',
    converted: (n: number) => `${n} ${n === 1 ? 'idea' : 'ideas'} converted to Markdown`,
    importReadFail: 'Could not read Markdown files',
    unreadable: 'unreadable',
    ideaDeleted: 'Idea deleted',
    noteDeleted: 'Note deleted',
    undo: 'Undo',
    copied: 'Copied',
    copyFail: 'Could not copy',
    downloaded: (name: string) => `${name} downloaded`,
    gone: 'This card is no longer available (updated in another tab)',
    ideaUpdated: 'Idea updated',
    noteSaveFail: 'Could not save note',
    noteUpdated: 'Note updated',
    converting: 'Converting…',
    convertRetry: 'Convert failed · Retry',
    placeholder: 'Jot an idea…',
    newIdeaAria: 'New idea',
    saveIdeaAria: 'Save idea',
    saveIdeaTitle: 'Save (Enter)',
    filterAria: 'Filter cards',
    readingMd: 'Reading Markdown files…',
    uploadMd: 'Upload Markdown',
    uploadTitle: 'Upload .md files or a folder',
    mdFiles: '.md files',
    oneFolder: 'Folder',
    boardAria: 'Idea cards',
    draftMeta: 'Draft',
    fabWhy: 'Loading Python…',
  },
  id: {
    filters: [
      { id: 'all' as Filter, label: 'Semua' },
      { id: 'pending' as Filter, label: 'Belum diubah' },
      { id: 'md' as Filter, label: 'Markdown' },
    ],
    empty: {
      all: 'Belum ada ide.',
      pending: 'Tidak ada draf.',
      md: 'Belum ada catatan.',
    } as Record<Filter, string>,
    storageFail: 'Penyimpanan penuh atau diblokir',
    saved: 'Ide tersimpan',
    converted: (n: number) => `${n} ide diubah jadi markdown`,
    importReadFail: 'Gagal membaca file markdown',
    unreadable: 'tidak terbaca',
    ideaDeleted: 'Ide dihapus',
    noteDeleted: 'Catatan dihapus',
    undo: 'Urungkan',
    copied: 'Tersalin',
    copyFail: 'Gagal menyalin',
    downloaded: (name: string) => `${name} diunduh`,
    gone: 'Kartu ini sudah tidak ada (diubah di tab lain)',
    ideaUpdated: 'Ide diubah',
    noteSaveFail: 'Gagal menyimpan catatan',
    noteUpdated: 'Catatan diperbarui',
    converting: 'Mengubah…',
    convertRetry: 'Gagal mengubah · Coba lagi',
    placeholder: 'Catat ide…',
    newIdeaAria: 'Ide baru',
    saveIdeaAria: 'Simpan ide',
    saveIdeaTitle: 'Simpan (Enter)',
    filterAria: 'Saring kartu',
    readingMd: 'Membaca file markdown…',
    uploadMd: 'Unggah markdown',
    uploadTitle: 'Unggah file .md atau satu folder',
    mdFiles: 'File .md',
    oneFolder: 'Satu folder',
    boardAria: 'Kartu ide',
    draftMeta: 'Belum diubah',
    fabWhy: 'Memuat Python…',
  },
} as const;

// localStorage bisa melempar saat diakses (Safari privat); readKey/writeKey sendiri tidak melempar
function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
const load = <T,>(key: string, guard: (v: unknown) => v is T): T[] => {
  const s = storage();
  return s ? readKey(s, key, guard) : [];
};
const save = (key: string, value: unknown) => {
  const s = storage();
  return s ? writeKey(s, key, value) : false;
};
function loadDraft() {
  try {
    return parseDraft(storage()?.getItem(DRAFT_KEY) ?? null);
  } catch {
    return '';
  }
}

const keyOf = (b: BoardItem) => (b.kind === 'idea' ? b.idea.id : b.note.id);

type SheetView = { kind: 'card'; item: BoardItem };

interface Snack {
  id: number;
  text: string;
  action?: { label: string; run(): void };
}

export function IdeaVaultTool({ lang = 'en', inactive }: { lang?: HomeLang; inactive: boolean }) {
  const copy = COPY[lang];
  const hint = branchHint(lang);
  const status = useSyncExternalStore(subscribeIdeaEngine, ideaEngineStatus);
  useReportWorkerStatus('ideavault', status, retryIdeaEngine);
  const reduced = !!useReducedMotion();
  const lite = usePerfLite();
  const [inbox, setInbox] = useState<Idea[]>(() => load(INBOX_KEY, isIdea));
  const [vault, setVault] = useState<Note[]>(() => load(VAULT_KEY, isNote));
  const [text, setText] = useState(loadDraft);
  const [filter, setFilter] = useState<Filter>('all');
  // item disalin saat dibuka: sheet tetap utuh selama animasi keluar walau kartunya sudah dihapus
  const [sheet, setSheet] = useState<{ view: SheetView; closing: boolean } | null>(null);
  const [converting, setConverting] = useState(false);
  const [convertFailed, setConvertFailed] = useState(false);
  const [snack, setSnack] = useState<Snack | null>(null);
  const [announce, setAnnounce] = useState('');
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  const [fabSmall, setFabSmall] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [uploadMenu, setUploadMenu] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importSheet, setImportSheet] = useState<{ plan: ImportPlan; closing: boolean } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLDivElement>(null);
  const canPickFolder = typeof HTMLInputElement !== 'undefined' && 'webkitdirectory' in HTMLInputElement.prototype;

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const boardRef = useRef<HTMLUListElement>(null);
  const lastTop = useRef(0);
  const opener = useRef<string | null>(null);
  const snackSeq = useRef(0);
  const draftTimerRef = useRef<number | null>(null);
  const snackTimerRef = useRef<number | null>(null);
  const inboxRef = useRef(inbox);
  const vaultRef = useRef(vault);
  const textRef = useRef(text);
  // Snapshot terakhir tab ini untuk 3-way merge lintas tab.
  const prevInbox = useRef(inbox);
  const prevVault = useRef(vault);

  const updateText = useCallback((value: string) => {
    textRef.current = value;
    setText(value);
    if (draftTimerRef.current !== null) window.clearTimeout(draftTimerRef.current);
    draftTimerRef.current = window.setTimeout(() => {
      draftTimerRef.current = null;
      save(DRAFT_KEY, textRef.current);
    }, 300);
  }, []);

  const voice = useVoice(inputRef, updateText, inactive || !!sheet || !!importSheet || uploadMenu, lang);

  useEffect(() => ensureIdeaEngine(), []);
  useEffect(() => {
    const ta = inputRef.current;
    if (!ta) return;
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }, []);
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    // muat ulang atau tutup tab tidak melepas komponen: simpan juga saat pagehide
    const flush = () => {
      if (draftTimerRef.current !== null) {
        window.clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
      save(DRAFT_KEY, textRef.current);
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
      if (snackTimerRef.current !== null) {
        window.clearTimeout(snackTimerRef.current);
        snackTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      const s = storage();
      if (!s) return;
      if (e.key === INBOX_KEY) {
        const list = tryReadKey(s, INBOX_KEY, isIdea);
        if (list) {
          inboxRef.current = prevInbox.current = list;
          setInbox(list);
        }
      } else if (e.key === VAULT_KEY) {
        const list = tryReadKey(s, VAULT_KEY, isNote);
        if (list) {
          vaultRef.current = prevVault.current = list;
          setVault(list);
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useLayoutEffect(() => {
    const ta = inputRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${ta.scrollHeight}px`;
  }, [text]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const keep = () => {
      if (document.activeElement === inputRef.current) inputRef.current?.scrollIntoView({ block: 'nearest' });
    };
    vv.addEventListener('resize', keep);
    return () => vv.removeEventListener('resize', keep);
  }, []);

  const dismissSnack = useCallback(() => {
    if (snackTimerRef.current !== null) {
      window.clearTimeout(snackTimerRef.current);
      snackTimerRef.current = null;
    }
    setSnack(null);
  }, []);
  const showSnack = useCallback((msg: string, action?: Snack['action']) => {
    const id = ++snackSeq.current;
    if (snackTimerRef.current !== null) window.clearTimeout(snackTimerRef.current);
    setSnack({ id, text: msg, action });
    snackTimerRef.current = window.setTimeout(
      () => {
        snackTimerRef.current = null;
        setSnack((s) => (s?.id === id ? null : s));
      },
      action ? 5000 : 3000,
    );
  }, []);
  // teks yang sama diumumkan ulang: spasi tak terlihat berganti-ganti
  const say = useCallback((msg: string) => setAnnounce((prev) => (prev === msg ? `${msg} ` : msg)), []);

  function mergedInbox(next: Idea[]) {
    const s = storage();
    const stored = s ? tryReadKey(s, INBOX_KEY, isIdea) : null;
    return stored ? mergeLists(stored, next, prevInbox.current) : next;
  }
  function mergedVault(next: Note[]) {
    const s = storage();
    const stored = s ? tryReadKey(s, VAULT_KEY, isNote) : null;
    return stored ? mergeLists(stored, next, prevVault.current) : next;
  }
  const commitInbox = (next: Idea[]) => {
    const list = mergedInbox(next);
    inboxRef.current = list;
    setInbox(list);
    const ok = save(INBOX_KEY, list);
    if (ok) prevInbox.current = list;
    return ok;
  };
  const commitVault = (next: Note[]) => {
    const list = mergedVault(next);
    vaultRef.current = list;
    setVault(list);
    const ok = save(VAULT_KEY, list);
    if (ok) prevVault.current = list;
    return ok;
  };
  const markFresh = (ids: string[]) => setFresh((cur) => new Set([...cur, ...ids]));

  const items = boardItems(inbox, vault, filter);
  const pending = pendingCount(inbox);

  const dirtyRef = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [held, setHeld] = useState(0);
  const onDirtyChange = useCallback((d: boolean) => {
    dirtyRef.current = d;
    setDirty(d);
    if (!d) setHeld(0);
  }, []);
  const closeSheet = useCallback(() => {
    if (dirtyRef.current) {
      setHeld((h) => h + 1);
      return;
    }
    setSheet((s) => (s && !s.closing ? { ...s, closing: true } : s));
  }, []);
  const sheetExited = useCallback(() => {
    setSheet(null);
    const key = opener.current;
    opener.current = null;
    requestAnimationFrame(() => {
      const from = key ? rootRef.current?.querySelector<HTMLElement>(`[data-key="${key}"] .iv-card`) : null;
      (from ?? inputRef.current)?.focus({ preventScroll: true });
    });
  }, []);

  // selama sheet masih beranimasi keluar, Esc kedua ditelan supaya jendela tidak ikut tertutup
  const escMode = escAction(sheet ? { closing: sheet.closing, dirty } : null);
  useEffect(() => {
    if (escMode === 'pass') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const active = document.activeElement;
      if (active && active !== document.body && !rootRef.current?.contains(active)) return;
      e.preventDefault();
      e.stopPropagation();
      if (escMode === 'close-sheet' || escMode === 'hold') closeSheet();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [escMode, closeSheet]);

  function send() {
    if (voice.active) return;
    const next = addIdea(inboxRef.current, text, new Date());
    if (next === inboxRef.current) return;
    markFresh([next[0].id]);
    if (commitInbox(next)) {
      if (draftTimerRef.current !== null) {
        window.clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
      textRef.current = '';
      setText('');
      save(DRAFT_KEY, '');
      say(copy.saved);
    } else showSnack(copy.storageFail);
    inputRef.current?.focus();
  }

  async function convert() {
    const batch = inboxRef.current;
    if (converting || !batch.length) return;
    setConverting(true);
    setConvertFailed(false);
    const r = await convertIdeas(
      batch.map((i) => ({ text: i.text, ts: i.ts })),
      takenNames(vaultRef.current),
    );
    setConverting(false);
    if (!r.ok || r.notes.length !== batch.length) {
      setConvertFailed(true);
      return;
    }
    // hanya ide yang masih ada di inbox; yang dicatat selagi Python bekerja tetap di inbox
    const next = applyConversion(inboxRef.current, vaultRef.current, batch, r.notes);
    if (!next.converted) return;
    const nextInbox = mergedInbox(next.inbox);
    const nextVault = mergedVault(next.vault);
    const s = storage();
    // Tulis vault dulu baru inbox agar kegagalan di tengah tidak menghilangkan ide.
    const saved = s ? persistConversion(s, nextInbox, nextVault) : 'inbox-failed';
    if (saved === 'vault-failed') {
      showSnack(copy.storageFail);
      return;
    }
    prevVault.current = nextVault;
    if (saved === 'ok') prevInbox.current = nextInbox;
    inboxRef.current = nextInbox;
    vaultRef.current = nextVault;
    setInbox(nextInbox);
    setVault(nextVault);
    const doneIds = new Set(batch.map((i) => i.id));
    markFresh(next.vault.filter((n) => doneIds.has(n.id)).map((n) => n.id));
    const msg = copy.converted(next.converted);
    showSnack(saved === 'ok' ? msg : copy.storageFail);
    say(msg);
  }

  function onFab() {
    if (status === 'failed') {
      setConvertFailed(false);
      retryIdeaEngine();
    } else if (status === 'ready') void convert();
  }

  useEffect(() => {
    if (!uploadMenu) return;
    uploadRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent) => {
      if (!uploadRef.current?.contains(e.target as Node)) setUploadMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      setUploadMenu(false);
      uploadRef.current?.querySelector<HTMLElement>('.iv-icon-btn')?.focus({ preventScroll: true });
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [uploadMenu]);

  async function onPicked(list: FileList | null) {
    setUploadMenu(false);
    const picked = list ? [...list] : [];
    if (!picked.length || importing) return;
    setImporting(true);
    const read = await Promise.all(
      picked.map(async (f): Promise<{ file: ImportFile; ok: boolean }> => {
        const file = { name: f.name, text: '', modified: localStamp(new Date(f.lastModified)) };
        try {
          return { file: { ...file, text: await f.text() }, ok: true };
        } catch {
          return { file, ok: false };
        }
      }),
    );
    const readable = read.filter((x) => x.ok).map((x) => x.file);
    const r = readable.length ? await importMarkdown(readable) : { ok: true as const, results: [] };
    setImporting(false);
    if (!r.ok || r.results.length !== readable.length) {
      showSnack(copy.importReadFail);
      return;
    }
    let next = 0;
    const results = read.map((x): ImportResult => (x.ok ? r.results[next++]! : { kind: 'skipped', reason: copy.unreadable }));
    const plan = planImport(
      vaultRef.current,
      read.map((x) => x.file),
      results,
      newId,
    );
    setImportSheet({ plan, closing: false });
  }

  const closeImport = useCallback(() => setImportSheet((s) => (s && !s.closing ? { ...s, closing: true } : s)), []);
  const importExited = useCallback(() => {
    setImportSheet(null);
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  }, []);

  function saveImport(plan: ImportPlan) {
    if (!commitOrRevert(commitVault, vaultRef, setVault, applyImport(vaultRef.current, plan))) return;
    markFresh(plan.notes.map((n) => n.id));
    const msg = importSummary(plan, lang);
    showSnack(msg);
    say(msg);
    closeImport();
  }

  function animateOut(key: string, done: () => void) {
    const el = boardRef.current?.querySelector<HTMLElement>(`[data-key="${key}"]`);
    if (!el || lite || typeof el.animate !== 'function') return done();
    const a = reduced
      ? el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'linear', fill: 'forwards' })
      : el.animate(
          [
            { opacity: 1, transform: 'scale(1)' },
            { opacity: 0, transform: 'scale(0.92)' },
          ],
          { duration: 220, easing: EASE_SUITE, fill: 'forwards' },
        );
    a.finished.then(done, done);
  }

  function remove(item: BoardItem) {
    const key = keyOf(item);
    opener.current = null;
    closeSheet();
    animateOut(key, () => {
      if (item.kind === 'idea') {
        const index = inboxRef.current.findIndex((i) => i.id === item.idea.id);
        const { list, removed } = removeIdea(inboxRef.current, item.idea.id);
        if (!removed) {
          // ide sudah berpindah (mis. selesai diubah selagi animasi): kartunya ditampilkan lagi
          boardRef.current?.querySelector<HTMLElement>(`[data-key="${key}"]`)?.getAnimations().forEach((a) => a.cancel());
          return;
        }
        const ok = commitInbox(list);
        say(copy.ideaDeleted);
        showSnack(ok ? copy.ideaDeleted : copy.storageFail, {
          label: copy.undo,
          run: () => {
            markFresh([removed.id]);
            if (!commitInbox(restoreIdea(inboxRef.current, removed, index))) showSnack(copy.storageFail);
          },
        });
      } else {
        const removed = item.note;
        const index = vaultRef.current.findIndex((n) => n.id === removed.id);
        const ok = commitVault(vaultRef.current.filter((n) => n.id !== removed.id));
        say(copy.noteDeleted);
        showSnack(ok ? copy.noteDeleted : copy.storageFail, {
          label: copy.undo,
          run: () => {
            markFresh([removed.id]);
            if (!commitVault(restoreIdea(vaultRef.current, removed, index))) showSnack(copy.storageFail);
          },
        });
      }
    });
  }

  async function copyMarkdown(markdown: string) {
    try {
      await navigator.clipboard.writeText(markdown);
      showSnack(copy.copied);
      say(copy.copied);
    } catch {
      showSnack(copy.copyFail);
    }
  }

  function download(name: string, markdown: string) {
    const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    say(copy.downloaded(name));
  }

  function showInSheet(key: string, item: BoardItem) {
    setSheet((s) => (s && keyOf(s.view.item) === key ? { ...s, view: { kind: 'card', item } } : s));
  }

  function commitOrRevert<T>(commit: (next: T[]) => boolean, ref: { current: T[] }, set: (list: T[]) => void, next: T[]) {
    const prev = ref.current;
    if (commit(next)) return true;
    ref.current = prev;
    set(prev);
    showSnack(copy.storageFail);
    return false;
  }

  function saveIdea(old: Idea, nextText: string): SaveResult {
    const next = replaceIdea(inboxRef.current, old.id, nextText);
    if (next === inboxRef.current) {
      showSnack(copy.gone);
      return 'failed';
    }
    if (!commitOrRevert(commitInbox, inboxRef, setInbox, next)) return 'failed';
    showInSheet(old.id, { kind: 'idea', idea: { ...old, text: nextText } });
    say(copy.ideaUpdated);
    showSnack(copy.ideaUpdated, {
      label: copy.undo,
      run: () => {
        const back = replaceIdea(inboxRef.current, old.id, old.text);
        if (back !== inboxRef.current && commitOrRevert(commitInbox, inboxRef, setInbox, back)) showInSheet(old.id, { kind: 'idea', idea: old });
      },
    });
    return 'saved';
  }

  async function saveNote(old: Note, nextText: string): Promise<SaveResult> {
    const meta = noteSource(old.markdown);
    if (!meta) return 'failed';
    const r = await renderNote(nextText, meta.created);
    if (!r.ok) {
      showSnack(copy.noteSaveFail);
      return 'failed';
    }
    // dicek setelah Python selesai: catatan bisa dihapus selagi menunggu
    const next = replaceNote(vaultRef.current, old.id, r.note);
    if (next === vaultRef.current) {
      showSnack(copy.gone);
      return 'failed';
    }
    if (!commitOrRevert(commitVault, vaultRef, setVault, next)) return 'failed';
    const updated = next.find((n) => n.id === old.id)!;
    showInSheet(old.id, { kind: 'note', note: updated });
    say(copy.noteUpdated);
    showSnack(copy.noteUpdated, {
      label: copy.undo,
      run: () => {
        const back = replaceNote(vaultRef.current, old.id, old);
        if (back !== vaultRef.current && commitOrRevert(commitVault, vaultRef, setVault, back)) showInSheet(old.id, { kind: 'note', note: old });
      },
    });
    return 'saved';
  }

  function onBoardScroll(e: React.UIEvent<HTMLDivElement>) {
    const top = e.currentTarget.scrollTop;
    const d = top - lastTop.current;
    if (Math.abs(d) < 6) return;
    lastTop.current = top;
    setFabSmall(d > 0 && top > 24);
  }

  const fab = fabState(status, pending, lang);
  const fabKind = converting ? 'busy' : status === 'ready' && convertFailed ? 'failed' : fab.kind;
  const fabLabel = converting ? copy.converting : status === 'ready' && convertFailed ? copy.convertRetry : fab.label;

  return (
    <div ref={rootRef} className="iv" lang={lang} style={ivStyle() as React.CSSProperties} data-lite={lite || undefined}>
      <div className="iv-main" onKeyDownCapture={voice.shortcut} inert={sheet || importSheet ? true : undefined}>
        <form
          className={
            voice.recording
              ? 'iv-composer is-open is-listening'
              : text || voice.open
                ? 'iv-composer is-open'
                : 'iv-composer'
          }
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <textarea
            ref={inputRef}
            className="iv-input"
            rows={1}
            value={text}
            maxLength={MAX_IDEA}
            placeholder={copy.placeholder}
            aria-label={copy.newIdeaAria}
            aria-describedby={counterVisible(text.length) ? 'iv-hint iv-counter' : 'iv-hint'}
            enterKeyHint="enter"
            onChange={(e) => updateText(e.target.value)}
            onKeyDown={(e) => {
              const fine = window.matchMedia('(pointer: fine)').matches;
              if (shouldSubmit({ key: e.key, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing, keyCode: e.nativeEvent.keyCode }, fine)) {
                e.preventDefault();
                send();
              }
            }}
          />
          {voice.controls}
          <div className="iv-composer-side">
            {counterVisible(text.length) && (
              <span id="iv-counter" className="iv-counter">
                {text.length}/{MAX_IDEA}
              </span>
            )}
            <button type="submit" className="iv-send iv-state" disabled={voice.active || !text.trim()} aria-label={copy.saveIdeaAria} title={copy.saveIdeaTitle}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                <path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </form>
        <p id="iv-hint" className={voice.open ? 'iv-hint is-suppressed' : 'iv-hint'}>
          {hint}
        </p>

        {voice.panel}
        <div className="iv-filterbar">
          <div className="iv-filters" role="group" aria-label={copy.filterAria}>
            {copy.filters.map((f) => (
              <button key={f.id} type="button" className="iv-chip iv-state" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {filter === f.id && <ChipCheck />}
                {f.label}
              </button>
            ))}
          </div>
          <div ref={uploadRef} className="iv-upload">
            <button
              type="button"
              className="iv-icon-btn iv-state"
              aria-label={importing ? copy.readingMd : copy.uploadMd}
              title={copy.uploadTitle}
              aria-haspopup="menu"
              aria-expanded={uploadMenu}
              aria-disabled={status !== 'ready' || importing || undefined}
              onClick={() => status === 'ready' && !importing && setUploadMenu((o) => !o)}
            >
              {importing ? (
                <svg className="iv-spinner" viewBox="0 0 24 24" width="22" height="22" aria-hidden>
                  <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="40 100" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
                  <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </button>
            {uploadMenu && (
              <div className="iv-menu" role="menu" aria-label={copy.uploadMd}>
                <button type="button" role="menuitem" className="iv-menu-item iv-state" onClick={() => fileInput.current?.click()}>
                  {copy.mdFiles}
                </button>
                {canPickFolder && (
                  <button type="button" role="menuitem" className="iv-menu-item iv-state" onClick={() => folderInput.current?.click()}>
                    {copy.oneFolder}
                  </button>
                )}
              </div>
            )}
          </div>
          <input
            ref={fileInput}
            type="file"
            hidden
            multiple
            accept=".md,text/markdown"
            onChange={(e) => {
              void onPicked(e.currentTarget.files);
              e.currentTarget.value = '';
            }}
          />
          {canPickFolder && (
            <input
              ref={folderInput}
              type="file"
              hidden
              {...{ webkitdirectory: '' }}
              onChange={(e) => {
                void onPicked(e.currentTarget.files);
                e.currentTarget.value = '';
              }}
            />
          )}
        </div>

        <div className="iv-board-scroll" onScroll={onBoardScroll}>
          {items.length === 0 ? (
            <div className="iv-empty">
              <svg viewBox="0 0 32 32" width="48" height="48" aria-hidden>
                <path d="M11.5 19.5a7.5 7.5 0 1 1 9 0c-.9.7-1.5 1.7-1.5 2.8v.2h-6v-.2c0-1.1-.6-2.1-1.5-2.8Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                <path d="M13 26h6M14 29h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <p>{copy.empty[filter]}</p>
            </div>
          ) : (
            <ul ref={boardRef} className="iv-board" aria-label={copy.boardAria}>
              {items.map((b) => {
                const key = keyOf(b);
                return (
                  <li
                    key={key}
                    data-key={key}
                    className={fresh.has(key) ? 'iv-cell is-new' : 'iv-cell'}
                    onAnimationEnd={() => fresh.has(key) && setFresh((cur) => new Set([...cur].filter((k) => k !== key)))}
                  >
                    <button
                      type="button"
                      className={b.kind === 'note' ? 'iv-card is-note iv-state' : 'iv-card iv-state'}
                      onClick={() => {
                        opener.current = key;
                        setSheet({ view: { kind: 'card', item: b }, closing: false });
                      }}
                      aria-haspopup="dialog"
                    >
                      {b.kind === 'note' ? (
                        <>
                          <span className="iv-card-title">{b.note.title}</span>
                          {b.note.tags.length > 0 && (
                            <span className="iv-tags">
                              {b.note.tags.map((t) => (
                                <span key={t} className="iv-tag">
                                  #{t}
                                </span>
                              ))}
                            </span>
                          )}
                          <span className="iv-card-meta">
                            <span className="iv-badge">.md</span> {relativeTime(b.note.ts, now, lang)}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="iv-card-text">
                            {tagSegments(b.idea.text).map((s, i) =>
                              s.tag ? (
                                <span key={i} className="iv-tag is-inline">
                                  {s.text}
                                </span>
                              ) : (
                                s.text
                              ),
                            )}
                          </span>
                          <span className="iv-card-meta">
                            {copy.draftMeta} · {relativeTime(b.idea.ts, now, lang)}
                          </span>
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {fab.visible && (
          <button
            type="button"
            className={`iv-fab iv-state is-${fabKind}`}
            data-small={(fabSmall && fabKind === 'ready') || undefined}
            onClick={onFab}
            aria-disabled={fabKind === 'loading' || fabKind === 'busy' || undefined}
            aria-describedby={fabKind === 'loading' ? 'iv-fab-why' : undefined}
            aria-label={fabLabel}
          >
            {fabKind === 'loading' || fabKind === 'busy' ? (
              <svg className="iv-spinner" viewBox="0 0 24 24" width="22" height="22" aria-hidden>
                <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="40 100" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
                <path d="M8 4h6l4 4v12H8zM14 4v4h4M11 13h4M11 16h4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
              </svg>
            )}
            <span className="iv-fab-label" aria-hidden>
              {fabLabel}
            </span>
          </button>
        )}
        <span id="iv-fab-why" className="sr-only">
          {copy.fabWhy}
        </span>
      </div>

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      {sheet && (
        <IdeaSheet
          lang={lang}
          item={sheet.view.item}
          closing={sheet.closing}
          onClose={closeSheet}
          onExited={sheetExited}
          onDelete={() => remove(sheet.view.item)}
          onCopy={(md) => void copyMarkdown(md)}
          onDownload={download}
          onSave={async (edited) => {
            const item = sheet.view.item;
            return item.kind === 'idea' ? saveIdea(item.idea, edited) : saveNote(item.note, edited);
          }}
          onDirtyChange={onDirtyChange}
          held={held}
          hint={hint}
          engine={status}
          onRetryEngine={retryIdeaEngine}
        />
      )}

      {importSheet && (
        <ImportSheet
          lang={lang}
          plan={importSheet.plan}
          closing={importSheet.closing}
          saving={false}
          onSave={() => saveImport(importSheet.plan)}
          onCancel={closeImport}
          onExited={importExited}
        />
      )}

      {/* setelah sheet: Urungkan hasil edit tetap bisa diketuk selagi sheet masih terbuka */}
      {snack && (
        <div key={snack.id} className="iv-snackbar" role="status">
          <span>{snack.text}</span>
          {snack.action && (
            <button
              type="button"
              className="iv-snack-action iv-state"
              onClick={() => {
                const action = snack.action!;
                dismissSnack();
                action.run();
              }}
            >
              {snack.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
