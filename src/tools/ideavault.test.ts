import { describe, expect, it } from 'vitest';
import {
  downloadName,
  BRANCH_HINT,
  CORE_FILES,
  CORE_URL,
  INBOX_KEY,
  MAX_IDEA,
  VAULT_KEY,
  addIdea,
  applyConversion,
  cleanEdit,
  noteSource,
  replaceIdea,
  replaceNote,
  parseMindmap,
  escAction,
  mergeLists,
  persistConversion,
  tryReadKey,
  boardItems,
  planImport,
  applyImport,
  importSummary,
  type ImportFile,
  type ImportResult,
  counterVisible,
  fabState,
  parseDraft,
  shouldDismiss,
  noteMarkdownParts,
  pendingCount,
  isIdea,
  isNote,
  localStamp,
  readKey,
  relativeTime,
  removeIdea,
  restoreIdea,
  shouldSubmit,
  tagSegments,
  takenNames,
  writeKey,
  type Idea,
  type Note,
} from './ideavault';

const NOW = new Date(2026, 10, 30, 14, 0, 30);
const idea = (id: string, ts: string, text = id): Idea => ({ id, ts, text });

describe('ideavault core location', () => {
  it('points at the published Python core', () => {
    expect(CORE_URL).toBe('https://csndrav.github.io/ideavault/py/ideavault/');
    expect(CORE_FILES).toEqual(['__init__.py', 'core.py']);
  });
});

describe('ideavault capture', () => {
  it('stamps local time to the minute, like the CLI', () => {
    expect(localStamp(new Date(2026, 0, 5, 9, 7, 59))).toBe('2026-01-05T09:07');
  });

  it('ignores empty and whitespace-only text', () => {
    const list = [idea('a', '2026-11-30T13:00')];
    expect(addIdea(list, '', NOW)).toBe(list);
    expect(addIdea(list, '  \n\t ', NOW)).toBe(list);
  });

  it('rejects text over MAX_IDEA', () => {
    const list: Idea[] = [];
    expect(addIdea(list, 'x'.repeat(MAX_IDEA + 1), NOW)).toBe(list);
    expect(addIdea(list, 'x'.repeat(MAX_IDEA), NOW)).toHaveLength(1);
  });

  it('trims and puts the newest first', () => {
    const list = [idea('a', '2026-11-30T13:00')];
    const next = addIdea(list, '  Ide baru #x  ', NOW);
    expect(next).toHaveLength(2);
    expect(next[0]).toMatchObject({ ts: '2026-11-30T14:00', text: 'Ide baru #x' });
    expect(next[0].id).toBeTruthy();
    expect(next[1]).toBe(list[0]);
  });

  it('remove then restore gives the original order back', () => {
    const list = [idea('c', '2026-11-30T13:00'), idea('b', '2026-11-30T12:00'), idea('a', '2026-11-30T11:00')];
    const { list: rest, removed } = removeIdea(list, 'b');
    expect(rest.map((i) => i.id)).toEqual(['c', 'a']);
    expect(restoreIdea(rest, removed!)).toEqual(list);
  });

  it('remove of an unknown id changes nothing', () => {
    const list = [idea('a', '2026-11-30T11:00')];
    expect(removeIdea(list, 'zzz')).toEqual({ list, removed: null });
  });

  it('restores at the original index when timestamps tie', () => {
    const list = [idea('c', '2026-11-30T13:00'), idea('b', '2026-11-30T13:00'), idea('a', '2026-11-30T13:00')];
    const { list: rest, removed } = removeIdea(list, 'b');
    expect(restoreIdea(rest, removed!, 1)).toEqual(list);
  });

  it('falls back to ts order when the index no longer fits', () => {
    const list = [idea('c', '2026-11-30T13:00'), idea('a', '2026-11-30T11:00')];
    expect(restoreIdea(list, idea('b', '2026-11-30T12:00'), 0).map((i) => i.id)).toEqual(['c', 'b', 'a']);
    expect(restoreIdea(list, idea('b', '2026-11-30T12:00'), 99).map((i) => i.id)).toEqual(['c', 'b', 'a']);
  });

  it('restore does not duplicate an idea that is already there', () => {
    const list = [idea('a', '2026-11-30T11:00')];
    expect(restoreIdea(list, list[0])).toEqual(list);
  });
});

describe('ideavault storage', () => {
  const good = idea('a', '2026-11-30T11:00');

  it('returns [] when getItem throws', () => {
    const storage = {
      getItem: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    };
    expect(readKey(storage, 'k', isIdea)).toEqual([]);
  });

  it('returns [] for missing, broken or non-array JSON', () => {
    expect(readKey({ getItem: () => null }, 'k', isIdea)).toEqual([]);
    expect(readKey({ getItem: () => '{oops' }, 'k', isIdea)).toEqual([]);
    expect(readKey({ getItem: () => '{"a":1}' }, 'k', isIdea)).toEqual([]);
  });

  it('keeps only the valid elements', () => {
    const raw = JSON.stringify([good, { id: 1 }, null, 'x', { ...good, id: 'b', text: 5 }]);
    expect(readKey({ getItem: () => raw }, 'k', isIdea)).toEqual([good]);
  });

  it('writeKey returns false instead of throwing on quota errors', () => {
    const storage = {
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
    };
    expect(writeKey(storage, 'k', [good])).toBe(false);
  });

  it('writeKey stores JSON and returns true', () => {
    const saved: Record<string, string> = {};
    expect(writeKey({ setItem: (k, v) => void (saved[k] = v) }, 'k', [good])).toBe(true);
    expect(JSON.parse(saved.k)).toEqual([good]);
  });

  it('guards notes', () => {
    const note: Note = { id: 'n', ts: '2026-11-30T11:00', name: 'a.md', markdown: '# a\n', title: 'a', tags: ['x'] };
    expect(isNote(note)).toBe(true);
    expect(isNote({ ...note, tags: [1] })).toBe(false);
    expect(isNote({ ...note, name: undefined })).toBe(false);
    expect(takenNames([note, { ...note, id: 'm', name: 'b.md' }])).toEqual(['a.md', 'b.md']);
  });
});

describe('ideavault relativeTime', () => {
  const now = new Date(2026, 10, 30, 14, 0, 0);
  it('covers the boundaries', () => {
    expect(relativeTime('2026-11-30T14:00', now)).toBe('baru saja');
    expect(relativeTime('2026-11-30T14:00', new Date(2026, 10, 30, 14, 0, 59))).toBe('baru saja');
    expect(relativeTime('2026-11-30T13:59', now)).toBe('1 mnt lalu');
    expect(relativeTime('2026-11-30T13:01', now)).toBe('59 mnt lalu');
    expect(relativeTime('2026-11-30T13:00', now)).toBe('1 jam lalu');
    expect(relativeTime('2026-11-29T14:01', now)).toBe('23 jam lalu');
    expect(relativeTime('2026-11-29T14:00', now)).toBe('kemarin');
    expect(relativeTime('2026-11-29T00:00', now)).toBe('kemarin');
    expect(relativeTime('2026-11-28T23:59', now)).toBe('28 Nov');
    expect(relativeTime('2025-12-31T10:00', new Date(2026, 0, 2, 9, 0))).toBe('31 Des 2025');
  });

  it('treats a future or broken stamp safely', () => {
    expect(relativeTime('2026-11-30T15:00', now)).toBe('baru saja');
    expect(relativeTime('bukan waktu', now)).toBe('');
  });
});

describe('ideavault tagSegments', () => {
  it('marks only the tags', () => {
    expect(tagSegments('a #x b')).toEqual([
      { text: 'a ', tag: false },
      { text: '#x', tag: true },
      { text: ' b', tag: false },
    ]);
  });

  it('follows the Python tag rule', () => {
    expect(tagSegments('#ai-tool')).toEqual([{ text: '#ai-tool', tag: true }]);
    expect(tagSegments('#ai- x')).toEqual([
      { text: '#ai', tag: true },
      { text: '- x', tag: false },
    ]);
    expect(tagSegments('a#b')).toEqual([{ text: 'a#b', tag: false }]);
    expect(tagSegments('#café')).toEqual([{ text: '#café', tag: true }]);
  });
});

describe('ideavault board', () => {
  const note = (id: string, ts: string): Note => ({ id, ts, name: `${id}.md`, markdown: `# ${id}\n`, title: id, tags: [] });
  const inbox = [idea('i3', '2026-11-30T13:00'), idea('i1', '2026-11-30T11:00')];
  const vault = [note('n2', '2026-11-30T12:00'), note('n0', '2026-11-30T10:00')];
  const ids = (items: ReturnType<typeof boardItems>) => items.map((b) => (b.kind === 'idea' ? b.idea.id : b.note.id));

  it('all merges ideas and notes, newest first', () => {
    expect(ids(boardItems(inbox, vault, 'all'))).toEqual(['i3', 'n2', 'i1', 'n0']);
  });

  it('pending lists only ideas, md only notes', () => {
    const pending = boardItems(inbox, vault, 'pending');
    expect(pending.every((b) => b.kind === 'idea')).toBe(true);
    expect(ids(pending)).toEqual(['i3', 'i1']);
    const md = boardItems(inbox, vault, 'md');
    expect(md.every((b) => b.kind === 'note')).toBe(true);
    expect(ids(md)).toEqual(['n2', 'n0']);
  });

  it('keeps input order for equal timestamps', () => {
    const same = [idea('a', '2026-11-30T12:00'), idea('b', '2026-11-30T12:00')];
    expect(ids(boardItems(same, [note('c', '2026-11-30T12:00')], 'all'))).toEqual(['a', 'b', 'c']);
  });

  it('counts pending ideas', () => {
    expect(pendingCount(inbox)).toBe(2);
    expect(pendingCount([])).toBe(0);
  });
});

describe('ideavault noteMarkdownParts', () => {
  it('splits a leading frontmatter block', () => {
    const md = '---\ntitle: "A"\ntags: []\n---\n\n# A\n';
    expect(noteMarkdownParts(md)).toEqual({ front: '---\ntitle: "A"\ntags: []\n---\n', body: '\n# A\n' });
  });

  it('returns everything as body without frontmatter', () => {
    expect(noteMarkdownParts('# A\n\nisi\n')).toEqual({ front: '', body: '# A\n\nisi\n' });
  });

  it('ignores --- in the middle of the body', () => {
    const md = '# A\n\n---\nbukan frontmatter\n---\n';
    expect(noteMarkdownParts(md)).toEqual({ front: '', body: md });
    const withFront = '---\ntitle: "A"\n---\n\n# A\n\n---\nx\n';
    expect(noteMarkdownParts(withFront).front).toBe('---\ntitle: "A"\n---\n');
    expect(noteMarkdownParts(withFront).body).toBe('\n# A\n\n---\nx\n');
  });
});

describe('ideavault draft', () => {
  it('reads a saved draft and never throws', () => {
    expect(parseDraft(JSON.stringify('Ide setengah jadi'))).toBe('Ide setengah jadi');
    expect(parseDraft(null)).toBe('');
    expect(parseDraft('{rusak')).toBe('');
    expect(parseDraft('42')).toBe('');
    expect(parseDraft(JSON.stringify('x'.repeat(MAX_IDEA + 10)))).toHaveLength(MAX_IDEA);
  });
});

describe('ideavault restore notes', () => {
  it('puts a deleted note back by ts', () => {
    const n = (id: string, ts: string): Note => ({ id, ts, name: `${id}.md`, markdown: '', title: id, tags: [] });
    const list = [n('c', '2026-11-30T13:00'), n('a', '2026-11-30T11:00')];
    expect(restoreIdea(list, n('b', '2026-11-30T12:00')).map((x) => x.id)).toEqual(['c', 'b', 'a']);
  });
});

describe('ideavault conversion safety (review C1, minor 2)', () => {
  const n = (id: string) => ({ name: `${id}.md`, markdown: `# ${id}\n`, title: id, tags: [] as string[] });

  it('converts only ideas that are still in the inbox', () => {
    const batch = [idea('a', '2026-11-30T12:00'), idea('b', '2026-11-30T11:00')];
    const inboxNow = [idea('c', '2026-11-30T13:00'), batch[0]];
    const r = applyConversion(inboxNow, [], batch, [n('a'), n('b')]);
    expect(r.inbox.map((i) => i.id)).toEqual(['c']);
    expect(r.vault.map((v) => v.id)).toEqual(['a']);
    expect(r.converted).toBe(1);
  });

  it('never writes the inbox when the vault write fails', () => {
    const saved: Record<string, string> = { [INBOX_KEY]: '["lama"]' };
    const storage = {
      setItem(k: string, v: string) {
        if (k === VAULT_KEY) throw new DOMException('full', 'QuotaExceededError');
        saved[k] = v;
      },
    };
    expect(persistConversion(storage, [], [])).toBe('vault-failed');
    expect(saved[INBOX_KEY]).toBe('["lama"]');
  });

  it('reports ok or an inbox failure after the vault is safe', () => {
    const saved: Record<string, string> = {};
    expect(persistConversion({ setItem: (k, v) => void (saved[k] = v) }, [], [])).toBe('ok');
    expect(saved[VAULT_KEY]).toBe('[]');
    const inboxFails = {
      setItem(k: string, v: string) {
        if (k === INBOX_KEY) throw new DOMException('full', 'QuotaExceededError');
        saved[k] = v;
      },
    };
    expect(persistConversion(inboxFails, [], [])).toBe('inbox-failed');
  });
});

describe('ideavault multi-tab merge (review I1)', () => {
  const a = idea('a', '2026-11-30T10:00');
  const b = idea('b', '2026-11-30T11:00');
  const x = idea('x', '2026-11-30T12:00');
  const y = idea('y', '2026-11-30T13:00');

  it('keeps an idea another tab saved meanwhile', () => {
    expect(mergeLists([x, a], [y, a], [a]).map((i) => i.id)).toEqual(['y', 'x', 'a']);
  });

  it('honours a delete or convert made in another tab', () => {
    expect(mergeLists([a], [y, b, a], [b, a]).map((i) => i.id)).toEqual(['y', 'a']);
  });

  it('applies this tab deletes', () => {
    expect(mergeLists([b, a], [a], [b, a]).map((i) => i.id)).toEqual(['a']);
  });

  it('reads storage as null when it cannot be trusted', () => {
    expect(tryReadKey({ getItem: () => null }, 'k', isIdea)).toBeNull();
    expect(tryReadKey({ getItem: () => '{rusak' }, 'k', isIdea)).toBeNull();
    expect(tryReadKey({ getItem: () => '{"a":1}' }, 'k', isIdea)).toBeNull();
    expect(
      tryReadKey(
        {
          getItem: () => {
            throw new Error('blocked');
          },
        },
        'k',
        isIdea,
      ),
    ).toBeNull();
    expect(tryReadKey({ getItem: () => JSON.stringify([a, { id: 1 }]) }, 'k', isIdea)).toEqual([a]);
    expect(tryReadKey({ getItem: () => '[]' }, 'k', isIdea)).toEqual([]);
  });
});

describe('ideavault escape routing (review minor 1)', () => {
  it('lets Esc through only when no sheet is mounted', () => {
    expect(escAction(null)).toBe('pass');
    expect(escAction({ closing: false })).toBe('close-sheet');
    expect(escAction({ closing: true })).toBe('swallow');
  });

  it('holds the sheet open while an edit is unsaved', () => {
    expect(escAction({ closing: false, dirty: true })).toBe('hold');
    expect(escAction({ closing: false, dirty: false })).toBe('close-sheet');
    expect(escAction({ closing: true, dirty: true })).toBe('swallow');
  });
});

describe('ideavault fabState', () => {
  it('hides the FAB when nothing is pending', () => {
    expect(fabState('ready', 0).visible).toBe(false);
    expect(fabState('failed', 0).visible).toBe(false);
  });

  it('labels each engine state honestly', () => {
    expect(fabState('loading', 2)).toEqual({ visible: true, kind: 'loading', label: 'Menyiapkan…' });
    expect(fabState('failed', 2)).toEqual({ visible: true, kind: 'failed', label: 'Gagal dimuat · Coba lagi' });
    expect(fabState('ready', 3)).toEqual({ visible: true, kind: 'ready', label: 'Ubah 3 ide' });
    expect(fabState('ready', 1).label).toBe('Ubah 1 ide');
  });
});

describe('ideavault shouldDismiss', () => {
  it('closes on a long or a fast drag only', () => {
    expect(shouldDismiss(79, 0.1)).toBe(false);
    expect(shouldDismiss(80, 0)).toBe(true);
    expect(shouldDismiss(30, 0.7)).toBe(true);
    expect(shouldDismiss(10, 2)).toBe(false);
    expect(shouldDismiss(-200, 3)).toBe(false);
  });
});

describe('ideavault input helpers', () => {
  const enter = { key: 'Enter', shiftKey: false, isComposing: false };
  it('submits on plain Enter with a fine pointer only', () => {
    expect(shouldSubmit(enter, true)).toBe(true);
    expect(shouldSubmit({ ...enter, isComposing: true }, true)).toBe(false);
    expect(shouldSubmit({ ...enter, shiftKey: true }, true)).toBe(false);
    expect(shouldSubmit(enter, false)).toBe(false);
    expect(shouldSubmit({ ...enter, key: 'a' }, true)).toBe(false);
    // Safari: Enter yang mengakhiri susunan IME datang dengan isComposing false dan keyCode 229
    expect(shouldSubmit({ ...enter, keyCode: 229 }, true)).toBe(false);
    expect(shouldSubmit({ ...enter, keyCode: 13 }, true)).toBe(true);
  });

  it('shows the counter from 80% of the limit', () => {
    expect(counterVisible(3999)).toBe(false);
    expect(counterVisible(4000)).toBe(true);
  });
});

describe('ideavault branch hint', () => {
  it('explains the ## syntax and no longer mentions codes', () => {
    expect(BRANCH_HINT).toBe('## Nama = cabang baru · baris di bawahnya = isinya · 2 spasi = anak');
    expect(BRANCH_HINT).not.toMatch(/t: |cabang\.txt/);
  });
});

describe('ideavault parseMindmap', () => {
  const front = (title: string) => `---\ntitle: "${title}"\ncreated: 2026-11-30 13:58\ntags: []\n---\n\n`;
  const leaf = (text: string) => ({ text, children: [] });

  it('reads the design example', () => {
    const md = `${front('Aplikasi kebiasaan harian')}# Aplikasi kebiasaan harian\n\n## Tujuan\n\n- konsisten 30 hari\n\n## Langkah\n\n- tentukan 3 kebiasaan\n  - pilih tempat catat\n\n## Pertanyaan terbuka\n\n- pengingat atau tidak?\n`;
    expect(parseMindmap(md)).toEqual([
      { name: 'Tujuan', nodes: [leaf('konsisten 30 hari')] },
      { name: 'Langkah', nodes: [{ text: 'tentukan 3 kebiasaan', children: [leaf('pilih tempat catat')] }] },
      { name: 'Pertanyaan terbuka', nodes: [leaf('pengingat atau tidak?')] },
    ]);
  });

  it('reads deep levels, siblings after a dedent, and text starting with ##', () => {
    const md = `${front('Ide')}# Ide\n\n## Langkah\n\n- a\n  - b\n    - c\n  - d\n- ## juga teks\n\n## Lain-lain\n\n- bebas\n  - ## bukan judul\n`;
    expect(parseMindmap(md)).toEqual([
      { name: 'Langkah', nodes: [{ text: 'a', children: [{ text: 'b', children: [leaf('c')] }, leaf('d')] }, leaf('## juga teks')] },
      { name: 'Lain-lain', nodes: [{ text: 'bebas', children: [leaf('## bukan judul')] }] },
    ]);
  });

  it('keeps empty branches as nodes without children', () => {
    expect(parseMindmap('# A\n\n## Kosong\n')).toEqual([{ name: 'Kosong', nodes: [] }]);
    expect(parseMindmap('# Ide\n\n## Kosong\n\n## Isi\n- a\n')).toEqual([
      { name: 'Kosong', nodes: [] },
      { name: 'Isi', nodes: [leaf('a')] },
    ]);
    const md = `${front('Ide')}# Ide\n\n## Tujuan\n\n## Langkah\n\n- a\n\n## Pertanyaan terbuka\n`;
    expect(parseMindmap(md)).toEqual([
      { name: 'Tujuan', nodes: [] },
      { name: 'Langkah', nodes: [leaf('a')] },
      { name: 'Pertanyaan terbuka', nodes: [] },
    ]);
  });

  it('returns null for anything that is not a mind map body', () => {
    expect(parseMindmap(`${front('Judul')}# Judul\n\nparagraf biasa\n`)).toBeNull();
    expect(parseMindmap(`${front('Ide')}# Ide\n`)).toBeNull();
    expect(parseMindmap('# A\n\n- tanpa cabang\n')).toBeNull();
    expect(parseMindmap('# A\n\n## B\n\n- a\n    - lompat\n')).toBeNull();
    expect(parseMindmap('# A\n\n## B\n\n - ganjil\n')).toBeNull();
    expect(parseMindmap('## B\n\n- a\n')).toBeNull();
  });
});

describe('ideavault mind map flag', () => {
  const made = { name: 'a.md', markdown: '# a\n', title: 'a', tags: [] };

  it('keeps the flag from Python on the stored note', () => {
    const batch = [idea('i1', '2026-11-30T12:00')];
    expect(applyConversion(batch, [], batch, [{ ...made, mindmap: true }]).vault[0].mindmap).toBe(true);
  });

  it('accepts stored notes with and without the flag', () => {
    const old = { id: 'n', ts: '2026-11-30T12:00', ...made };
    expect(isNote(old)).toBe(true);
    expect(isNote({ ...old, mindmap: true })).toBe(true);
  });
});

describe('ideavault notes with a source line', () => {
  const front = '---\ntitle: "Ide"\ncreated: 2026-11-30 13:58\ntags: []\nsource: "Ide\\nt: x\\nl: a\\n  b"\n---\n';
  const markdown = `${front}\n# Ide\n\n## Tujuan\n\n- x\n\n## Langkah\n\n- a\n  - b\n`;

  it('keeps the source line in the frontmatter part', () => {
    const parts = noteMarkdownParts(markdown);
    expect(parts.front).toBe(front);
    expect(parts.front).toContain('\nsource: "Ide\\nt: x\\nl: a\\n  b"\n');
    expect(parts.front.split('\n')).toHaveLength(7);
    expect(noteSource(markdown)).toEqual({ created: '2026-11-30T13:58', source: 'Ide\nt: x\nl: a\n  b' });
    expect(parts.body.replace(/^\n+/, '').startsWith('# Ide\n')).toBe(true);
  });

  it('still reads the mind map body', () => {
    expect(parseMindmap(markdown)).toEqual([
      { name: 'Tujuan', nodes: [{ text: 'x', children: [] }] },
      { name: 'Langkah', nodes: [{ text: 'a', children: [{ text: 'b', children: [] }] }] },
    ]);
  });

  it('accepts the note as stored', () => {
    expect(isNote({ id: 'n', ts: '2026-11-30T13:58', name: '2026-11-30-1358-ide.md', markdown, title: 'Ide', tags: [], mindmap: true })).toBe(true);
  });
});

describe('ideavault noteSource', () => {
  const md = '---\ntitle: "Ide"\ncreated: 2026-11-30 13:58\ntags: []\nsource: "Ide\\nt: x\\n  \\"kutip\\" \\u2028"\n---\n\n# Ide\n\n## Tujuan\n\n- x\n  - "kutip" \u2028\n';
  const expected = { created: '2026-11-30T13:58', source: 'Ide\nt: x\n  "kutip" \u2028' };

  it('reads created and the original text', () => {
    expect(noteSource(md)).toEqual(expected);
  });

  it('accepts CRLF and a byte order mark', () => {
    expect(noteSource(md.replace(/\n/g, '\r\n'))).toEqual(expected);
    expect(noteSource(`\ufeff${md}`)).toEqual(expected);
  });

  it('returns null for notes made before source existed', () => {
    expect(noteSource('---\ntitle: "A"\ncreated: 2026-11-30 13:58\ntags: []\n---\n\n# A\n')).toBeNull();
    expect(noteSource('# A\n\nisi\n')).toBeNull();
  });

  it('returns null for broken or non-string source', () => {
    for (const bad of ['"A', 'A', '123', 'null', '["A"]']) {
      expect(noteSource(`---\ncreated: 2026-11-30 13:58\nsource: ${bad}\n---\n`)).toBeNull();
    }
    expect(noteSource('---\ncreated: kemarin\nsource: "A"\n---\n')).toBeNull();
    expect(noteSource('---\ncreated: 2026-11-30 13:58\nsource: "A"\n')).toBeNull();
  });

  it('ignores a source line in the body', () => {
    expect(noteSource('---\ntitle: "A"\ncreated: 2026-11-30 13:58\ntags: []\n---\n\nsource: "palsu"\n')).toBeNull();
  });

  it('keeps the first value of a repeated field, like read_meta', () => {
    expect(noteSource('---\ncreated: 2026-11-30 13:58\nsource: "A"\nsource: "B"\n---\n')?.source).toBe('A');
  });
});

describe('ideavault edits', () => {
  const note = (id: string, ts: string): Note => ({ id, ts, name: `${id}.md`, markdown: `# ${id}\n`, title: id, tags: [] });

  it('cleans edited text like the CLI', () => {
    expect(cleanEdit('  A\r\nb\rc\n\n')).toBe('A\nb\nc');
    expect(cleanEdit(' \n ')).toBe('');
  });

  it('replaces only the text of an idea', () => {
    const list = [idea('a', '2026-11-30T12:00', 'satu'), idea('b', '2026-11-30T11:00', 'dua')];
    expect(replaceIdea(list, 'b', 'dua baru')).toEqual([list[0], { id: 'b', ts: '2026-11-30T11:00', text: 'dua baru' }]);
    expect(replaceIdea(list, 'x', 'apa')).toBe(list);
  });

  it('replaces a note but keeps its id, time and file name', () => {
    const list = [note('a', '2026-11-30T12:00'), note('b', '2026-11-30T11:00')];
    const rendered = { markdown: '# Baru\n', title: 'Baru', tags: ['x'], mindmap: true };
    expect(replaceNote(list, 'b', rendered)).toEqual([list[0], { id: 'b', ts: '2026-11-30T11:00', name: 'b.md', ...rendered }]);
    expect(replaceNote(list, 'x', rendered)).toBe(list);
  });
});

describe('ideavault import', () => {
  const file = (name: string): ImportFile => ({ name, text: '', modified: '2026-12-02T09:30' });
  const ok = (name: string, kind: 'ideavault' | 'converted' = 'converted'): ImportResult => ({
    kind, name, markdown: `# ${name}`, title: name, tags: [], created: '2026-12-01T13:05', mindmap: false,
  });
  let n = 0;
  const makeId = () => `id${++n}`;

  it('adds new notes with ts from created', () => {
    const plan = planImport([], [file('a.md')], [ok('a.md')], makeId);
    expect(plan.notes).toHaveLength(1);
    expect(plan.notes[0]).toMatchObject({ name: 'a.md', ts: '2026-12-01T13:05' });
  });
  it('skips a name already in the vault as duplicate', () => {
    const vault = [{ id: 'x', ts: 't', name: 'a.md', markdown: '', title: 'a', tags: [] }];
    const plan = planImport(vault, [file('f.md')], [ok('a.md')], makeId);
    expect(plan.notes).toHaveLength(0);
    expect(plan.skipped).toEqual([{ file: 'f.md', reason: 'duplikat' }]);
  });
  it('skips a repeated name inside one batch', () => {
    const plan = planImport([], [file('1.md'), file('2.md')], [ok('a.md'), ok('a.md')], makeId);
    expect(plan.notes).toHaveLength(1);
    expect(plan.skipped[0]).toEqual({ file: '2.md', reason: 'duplikat' });
  });
  it('carries Python skip reasons with the file name', () => {
    const plan = planImport([], [file('x.txt')], [{ kind: 'skipped', reason: 'bukan .md' }], makeId);
    expect(plan.skipped).toEqual([{ file: 'x.txt', reason: 'bukan .md' }]);
  });
  it('counts kinds and writes the summary', () => {
    const plan = planImport([], [file('a'), file('b'), file('c')], [ok('a.md', 'ideavault'), ok('b.md'), { kind: 'skipped', reason: 'kosong' }], makeId);
    expect(plan.counts).toEqual({ ideavault: 1, converted: 1, skipped: 1 });
    expect(importSummary(plan)).toBe('3 file: 1 format IdeaVault, 1 dikonversi, 1 dilewati');
  });
  it('gives each note a distinct id and keeps the mindmap flag', () => {
    const r = { ...ok('a.md'), mindmap: true };
    const plan = planImport([], [file('a'), file('b')], [r, ok('b.md')], makeId);
    expect(new Set(plan.notes.map((x) => x.id)).size).toBe(2);
    expect(plan.notes[0]!.mindmap).toBe(true);
  });
  it('applyImport puts newest first and never drops old notes', () => {
    const old = { id: 'o', ts: '2026-12-02T00:00', name: 'o.md', markdown: '', title: 'o', tags: [] };
    const plan = planImport([old], [file('a')], [ok('a.md')], makeId);
    expect(applyImport([old], plan).map((x) => x.name)).toEqual(['o.md', 'a.md']);
  });
  it('treats a missing result as unreadable instead of throwing', () => {
    const plan = planImport([], [file('a'), file('b')], [ok('a.md')], makeId);
    expect(plan.skipped).toEqual([{ file: 'b', reason: 'tidak terbaca' }]);
  });
  it('says there are no files for an empty batch', () => {
    expect(importSummary(planImport([], [], [], makeId))).toBe('Tidak ada file');
  });
});

describe('downloadName', () => {
  it('uses the note title, not the dated name', () => {
    expect(downloadName({ title: 'Catatan uji', name: '2026-12-01-1930-catatan-uji.md' })).toBe('Catatan uji.md');
  });
  it('strips characters files cannot hold and tidies spaces', () => {
    expect(downloadName({ title: '  Rencana: A/B  "tes"?  ', name: 'x.md' })).toBe('Rencana AB tes.md');
  });
  it('drops trailing dots and caps the length', () => {
    expect(downloadName({ title: 'Akhir...', name: 'x.md' })).toBe('Akhir.md');
    expect(downloadName({ title: 'a'.repeat(200), name: 'x.md' })).toBe(`${'a'.repeat(80)}.md`);
  });
  it('falls back to the name without its date stamp when the title is empty', () => {
    expect(downloadName({ title: ' ?? ', name: '2026-12-01-1930-ide-baru.md' })).toBe('ide-baru.md');
    expect(downloadName({ title: '', name: '2026-12-01-1930.md' })).toBe('catatan.md');
  });
});
