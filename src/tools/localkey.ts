import { toolStorageKey } from './storage';

export const LOCALKEY_VERSION = 'Chipper 1.0';

export type Mode = 'random' | 'phrase';
export type LengthPolicy = 'fixed' | 'target';
export type Capitalization = 'none' | 'random-initial';
export type CharClass = 'lowercase' | 'uppercase' | 'digits' | 'symbols';
export type Separator = '-' | ' ' | '.' | '_';

export interface Options {
  mode: Mode;
  policy: LengthPolicy;
  length: number;
  words: number;
  targetBits: number;
  lowercase: boolean;
  uppercase: boolean;
  digits: boolean;
  symbols: boolean;
  requireEach: boolean;
  excludeAmbiguous: boolean;
  separator: Separator;
  capitalization: Capitalization;
  strict: boolean;
}

export type Strength = 'weak' | 'fair' | 'strong';
export type ChipperErrorKind =
  | 'InvalidPolicy'
  | 'UnsatisfiablePolicy'
  | 'BelowMinimumEntropy'
  | 'ResourceError'
  | 'GenerationExhausted';

export interface KeyResult {
  ok: boolean;
  kind: 'accepted' | ChipperErrorKind;
  mode?: Mode;
  length?: number;
  value?: string;
  entropyBits?: number;
  baseline?: number;
  penalty?: number;
  extra?: number;
  strength?: Strength;
  target?: number | null;
  minimum?: number;
  size?: number;
  maximum?: number | null;
}

export type KeyError = 'noClass' | 'lengthTooShort' | 'other';

export const DEFAULTS: Options = {
  mode: 'random',
  policy: 'fixed',
  length: 20,
  words: 7,
  targetBits: 128,
  lowercase: true,
  uppercase: true,
  digits: true,
  symbols: true,
  requireEach: true,
  excludeAmbiguous: false,
  separator: '-',
  capitalization: 'none',
  strict: false,
};

export const LENGTH_MIN = 4;
export const LENGTH_MAX = 64;
export const WORD_MIN = 3;
export const WORD_MAX = 12;
export const TARGET_MIN = 40;
export const TARGET_MAX = 256;
export const SEPARATORS: readonly Separator[] = ['-', ' ', '.', '_'];

export const LANG_KEY = toolStorageKey('localkey', 'lang');

export const PYODIDE_URL = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/';
export const CORE_URL = 'https://cassieorcasey.github.io/localkey/py/localkey/';
export const CORE_FILES = ['__init__.py', 'entropy.py', 'generators.py'] as const;

export function enabledClasses(o: Options): CharClass[] {
  const out: CharClass[] = [];
  if (o.lowercase) out.push('lowercase');
  if (o.uppercase) out.push('uppercase');
  if (o.digits) out.push('digits');
  if (o.symbols) out.push('symbols');
  return out;
}

export function validate(o: Options): 'noClass' | 'lengthTooShort' | null {
  if (o.mode === 'phrase') return null;
  const classes = enabledClasses(o).length;
  if (classes === 0) return 'noClass';
  if (o.policy === 'fixed' && o.requireEach && o.length < classes) return 'lengthTooShort';
  return null;
}

export const clampLength = (n: number) => (Number.isFinite(n) ? Math.min(LENGTH_MAX, Math.max(LENGTH_MIN, Math.trunc(n))) : DEFAULTS.length);
export const clampWords = (n: number) => (Number.isFinite(n) ? Math.min(WORD_MAX, Math.max(WORD_MIN, Math.trunc(n))) : DEFAULTS.words);
export const clampTarget = (n: number) => (Number.isFinite(n) ? Math.min(TARGET_MAX, Math.max(TARGET_MIN, Math.trunc(n))) : DEFAULTS.targetBits);

export function toChipperRequest(o: Options): Record<string, unknown> {
  if (o.mode === 'phrase') {
    const req: Record<string, unknown> = {
      mode: 'phrase',
      strict: o.strict,
      wordlist_id: 'eff',
      separator: o.separator,
      capitalization: o.capitalization,
      min_words: 1,
      max_words: 32,
    };
    if (o.policy === 'target') req.target_bits = o.targetBits;
    else req.words = o.words;
    return req;
  }
  const classes = enabledClasses(o);
  const req: Record<string, unknown> = {
    mode: 'random',
    strict: o.strict,
    enabled_classes: classes,
    required_classes: o.requireEach ? classes : [],
    exclude_ambiguous: o.excludeAmbiguous,
    min_length: 1,
    max_length: 256,
  };
  if (o.policy === 'target') req.target_bits = o.targetBits;
  else req.length = o.length;
  return req;
}

const STRENGTH: Record<string, Strength> = { lemah: 'weak', cukup: 'fair', kuat: 'strong', weak: 'weak', fair: 'fair', strong: 'strong' };
export const strengthEn = (label: string): Strength => STRENGTH[label] ?? 'weak';

export type Lang = 'en' | 'id';

export const pickLang = (navLang: string | undefined): Lang => (navLang?.toLowerCase().startsWith('id') ? 'id' : 'en');

const EN = {
  password: 'Password',
  passphrase: 'Passphrase',
  mode: 'Mode',
  random: 'Random',
  phrase: 'Passphrase',
  policy: 'Length policy',
  fixed: 'Fixed',
  target: 'Target bits',
  length: 'Length',
  words: 'Words',
  characters: 'Characters',
  lowercase: 'a-z',
  uppercase: 'A-Z',
  digits: '0-9',
  symbols: 'Symbols',
  separator: 'Separator',
  sepSpace: 'Space',
  capitalize: 'Random caps',
  avoid: 'Exclude look-alikes',
  requireEach: 'Require each type',
  strict: 'Strict (≥ 80 bits)',
  generate: 'Generate',
  copy: 'Copy',
  copied: 'Copied',
  copyFailed: 'Copy failed.',
  entropy: 'Entropy',
  bits: 'bits',
  pool: 'pool',
  baseline: 'base',
  penalty: 'rule',
  extra: 'caps',
  weak: 'weak',
  fair: 'fair',
  strong: 'strong',
  loading: 'Loading Python…',
  idle: 'Ready',
  loadFailed: "Couldn't load Python.",
  tryAgain: 'Try again',
  noClass: 'Select at least one character type.',
  lengthTooShort: 'Length must be at least the number of selected types.',
  other: 'Something went wrong. Try other settings.',
  InvalidPolicy: 'Check the selected options.',
  UnsatisfiablePolicy: 'Cannot meet this target within limits.',
  BelowMinimumEntropy: 'Below minimum entropy.',
  ResourceError: 'Engine data unavailable.',
  GenerationExhausted: 'Generation failed. Try again.',
};
export const STRINGS: Record<Lang, typeof EN> = {
  en: EN,
  id: {
    password: 'Password',
    passphrase: 'Frasa sandi',
    mode: 'Mode',
    random: 'Acak',
    phrase: 'Frasa sandi',
    policy: 'Aturan panjang',
    fixed: 'Tetap',
    target: 'Target bit',
    length: 'Panjang',
    words: 'Kata',
    characters: 'Jenis karakter',
    lowercase: 'a-z',
    uppercase: 'A-Z',
    digits: '0-9',
    symbols: 'Simbol',
    separator: 'Pemisah',
    sepSpace: 'Spasi',
    capitalize: 'Kapital acak',
    avoid: 'Tanpa karakter mirip',
    requireEach: 'Wajib tiap jenis',
    strict: 'Ketat (≥ 80 bit)',
    generate: 'Buat',
    copy: 'Salin',
    copied: 'Tersalin',
    copyFailed: 'Gagal menyalin.',
    entropy: 'Entropi',
    bits: 'bit',
    pool: 'pilihan',
    baseline: 'dasar',
    penalty: 'aturan',
    extra: 'kapital',
    weak: 'lemah',
    fair: 'cukup',
    strong: 'kuat',
    loading: 'Memuat Python…',
    idle: 'Siap',
    loadFailed: 'Python gagal dimuat.',
    tryAgain: 'Coba lagi',
    noClass: 'Pilih minimal satu jenis karakter.',
    lengthTooShort: 'Panjang minimal sama dengan jumlah jenis yang dipilih.',
    other: 'Terjadi kesalahan. Coba pengaturan lain.',
    InvalidPolicy: 'Periksa pilihan yang digunakan.',
    UnsatisfiablePolicy: 'Target tidak bisa dicapai dalam batas ini.',
    BelowMinimumEntropy: 'Entropi di bawah ambang minimum.',
    ResourceError: 'Data mesin tidak tersedia.',
    GenerationExhausted: 'Generasi gagal. Coba lagi.',
  },
};
