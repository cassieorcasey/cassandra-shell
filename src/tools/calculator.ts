import { toolStorageKey } from './storage';

export type CalcErrorCode = 'syntax' | 'domain' | 'too_big' | 'no_ans' | 'other';

export const MESSAGES: Record<CalcErrorCode, string> = {
  syntax: 'Check the expression.',
  domain: 'Undefined for this input.',
  too_big: 'Too large to calculate.',
  no_ans: 'No previous answer yet.',
  other: 'Something went wrong.',
};

export const MESSAGES_ID: Record<CalcErrorCode, string> = {
  syntax: 'Periksa kembali ekspresinya.',
  domain: 'Tidak terdefinisi untuk angka ini.',
  too_big: 'Angka terlalu besar.',
  no_ans: 'Belum ada hasil sebelumnya.',
  other: 'Terjadi kesalahan.',
};

export const calcMessages = (lang: 'en' | 'id'): Record<CalcErrorCode, string> => (lang === 'id' ? MESSAGES_ID : MESSAGES);

export const CORE_URL = 'https://csndrav.github.io/calculator/py/calculator/';
export const CORE_FILES = ['__init__.py', 'parser.py', 'evaluate.py'] as const;

export const ANGLE_KEY = toolStorageKey('calculator', 'angle');
export const MAX_INPUT = 200;

export type Angle = 'deg' | 'rad';
export const parseAngle = (v: string | null): Angle => (v === 'rad' ? 'rad' : 'deg');

interface Key {
  label: string;
  aria: string;
  before: string;
  after: string;
}

const text = (label: string, aria: string, ins = label): Key => ({ label, aria, before: ins, after: '' });
const fn = (name: string, aria: string, label = name): Key => ({ label, aria, before: `${name}(`, after: ')' });

export const KEYS = {
  d0: text('0', 'Nol'),
  d1: text('1', 'Satu'),
  d2: text('2', 'Dua'),
  d3: text('3', 'Tiga'),
  d4: text('4', 'Empat'),
  d5: text('5', 'Lima'),
  d6: text('6', 'Enam'),
  d7: text('7', 'Tujuh'),
  d8: text('8', 'Delapan'),
  d9: text('9', 'Sembilan'),
  dot: text('.', 'Titik desimal'),
  plus: text('+', 'Tambah'),
  minus: text('−', 'Kurang'),
  times: text('×', 'Kali'),
  divide: text('÷', 'Bagi'),
  lparen: text('(', 'Kurung buka'),
  rparen: text(')', 'Kurung tutup'),
  comma: text(',', 'Koma pemisah argumen'),
  percent: text('%', 'Persen'),
  fact: text('!', 'Faktorial'),
  pi: text('π', 'Pi'),
  e: text('e', 'Bilangan e'),
  ans: text('ans', 'Jawaban sebelumnya'),
  // eksponen dari keypad selalu dikurung (`^(2)`) supaya angka berikutnya tidak ikut menjadi pangkat
  square: { label: 'a²', aria: 'Kuadrat', before: '^(2)', after: '' },
  power: { label: 'aᵇ', aria: 'Pangkat', before: '^(', after: ')' },
  abs: { label: '|a|', aria: 'Nilai mutlak', before: 'abs(', after: ')' },
  sqrt: { label: '√', aria: 'Akar kuadrat', before: '√(', after: ')' },
  root: { label: 'ⁿ√', aria: 'Akar pangkat n', before: 'root(', after: ',)' },
  frac: { label: 'a/b', aria: 'Pecahan', before: '(', after: ')/()' },
  expE: { label: 'eˣ', aria: 'e pangkat x', before: 'e^(', after: ')' },
  sin: fn('sin', 'Sinus'),
  cos: fn('cos', 'Kosinus'),
  tan: fn('tan', 'Tangen'),
  asin: fn('asin', 'Invers sinus', 'sin⁻¹'),
  acos: fn('acos', 'Invers kosinus', 'cos⁻¹'),
  atan: fn('atan', 'Invers tangen', 'tan⁻¹'),
  ln: fn('ln', 'Logaritma natural'),
  log: fn('log', 'Logaritma basis 10'),
  round: fn('round', 'Bulatkan'),
  mean: fn('mean', 'Rata-rata'),
  stdev: fn('stdev', 'Simpangan baku sampel'),
  stdevp: fn('stdevp', 'Simpangan baku populasi'),
  nPr: fn('nPr', 'Permutasi'),
  nCr: fn('nCr', 'Kombinasi'),
} satisfies Record<string, Key>;

export type KeyId = keyof typeof KEYS;

export interface Edit {
  text: string;
  caret: number;
}

export function insertKey(text: string, caret: number, selEnd: number, key: KeyId): Edit {
  const { before, after } = KEYS[key];
  return insertPair(text, caret, selEnd, before, after);
}

export const insertText = (text: string, caret: number, selEnd: number, s: string): Edit => insertPair(text, caret, selEnd, s, '');

/**
 * Hasil yang tampil kembali menjadi masukan yang dibaca parser dengan arti sama:
 * `1e20` (di parser = 1·e·20) menjadi `(1×10^20)`, bilangan negatif diberi kurung.
 */
export function toInput(display: string): string {
  const m = /^(-?[\d.]+)e([+-]?)0*(\d+)$/.exec(display);
  if (m) return `(${m[1]}×10^${m[2] === '-' ? '-' : ''}${m[3]})`;
  return display.startsWith('-') ? `(${display})` : display;
}

export const fullInput = (value: number): string => toInput(String(value));

function insertPair(text: string, caret: number, selEnd: number, before: string, after: string): Edit {
  const a = Math.min(caret, selEnd);
  const b = Math.max(caret, selEnd);
  const next = text.slice(0, a) + before + after + text.slice(b);
  if (next.length > MAX_INPUT) return { text, caret };
  return { text: next, caret: a + before.length };
}

const FN_OPEN = /(?:asin|acos|atan|sin|cos|tan|sqrt|root|exp|ln|log|abs|round|mean|stdevp|stdev|nPr|nCr|√)\($/;

export function deleteBack(text: string, caret: number, selEnd: number): Edit {
  const a = Math.min(caret, selEnd);
  const b = Math.max(caret, selEnd);
  if (a !== b) return { text: text.slice(0, a) + text.slice(b), caret: a };
  if (a === 0) return { text, caret: 0 };
  const m = FN_OPEN.exec(text.slice(0, a));
  const from = m ? m.index : a - 1;
  const opens = !!m || text[a - 1] === '(';
  const rest = opens ? /^(?:\)\/\(\)|,?\))/.exec(text.slice(a)) : null;
  const to = a + (rest ? rest[0].length : 0);
  return { text: text.slice(0, from) + text.slice(to), caret: from };
}

export function smartParen(text: string, caret: number): 'lparen' | 'rparen' {
  const before = text.slice(0, caret);
  let open = 0;
  for (const ch of before) open += ch === '(' ? 1 : ch === ')' ? -1 : 0;
  const prev = before.trimEnd().slice(-1);
  const endsValue = /[\d.)π!%]/.test(prev) || /(?:ans|e)$/.test(before.trimEnd());
  return open > 0 && endsValue ? 'rparen' : 'lparen';
}
