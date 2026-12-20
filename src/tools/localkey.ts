import { toolStorageKey } from './storage';

export interface Options {
  length: number;
  lowercase: boolean;
  uppercase: boolean;
  digits: boolean;
  symbols: boolean;
  requireEach: boolean;
  excludeAmbiguous: boolean;
}

export type Strength = 'weak' | 'fair' | 'strong';
export interface KeyResult {
  value: string;
  entropyBits: number;
  strength: Strength;
}
export type KeyError = 'noClass' | 'lengthTooShort' | 'other';

export const DEFAULTS: Options = { length: 20, lowercase: true, uppercase: true, digits: true, symbols: true, requireEach: true, excludeAmbiguous: false };
export const LENGTH_MIN = 4;
export const LENGTH_MAX = 64;

export const LANG_KEY = toolStorageKey('localkey', 'lang');

export const PYODIDE_URL = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/';
export const CORE_URL = 'https://cassieorcasey.github.io/localkey/py/localkey/';
export const CORE_FILES = ['__init__.py', 'entropy.py', 'generators.py'] as const;

export function validate(o: Options): 'noClass' | 'lengthTooShort' | null {
  const classes = [o.lowercase, o.uppercase, o.digits, o.symbols].filter(Boolean).length;
  if (classes === 0) return 'noClass';
  if (o.requireEach && o.length < classes) return 'lengthTooShort';
  return null;
}

export const clampLength = (n: number) => (Number.isFinite(n) ? Math.min(LENGTH_MAX, Math.max(LENGTH_MIN, Math.trunc(n))) : DEFAULTS.length);

const STRENGTH: Record<string, Strength> = { lemah: 'weak', cukup: 'fair', kuat: 'strong' };
export const strengthEn = (label: string): Strength => STRENGTH[label] ?? 'weak';

export type Lang = 'en' | 'id';

export const pickLang = (navLang: string | undefined): Lang => (navLang?.toLowerCase().startsWith('id') ? 'id' : 'en');

const EN = {
  password: 'Password',
  length: 'Length',
  characters: 'Characters',
  lowercase: 'a-z',
  uppercase: 'A-Z',
  digits: '0-9',
  symbols: 'Symbols',
  avoid: 'Exclude look-alikes',
  requireEach: 'Require each type',
  generate: 'Generate',
  copy: 'Copy',
  copied: 'Copied',
  entropy: 'Entropy',
  bits: 'bits',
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
};
export const STRINGS: Record<Lang, typeof EN> = {
  en: EN,
  id: {
    password: 'Password',
    length: 'Panjang',
    characters: 'Jenis karakter',
    lowercase: 'a-z',
    uppercase: 'A-Z',
    digits: '0-9',
    symbols: 'Simbol',
    avoid: 'Tanpa karakter mirip',
    requireEach: 'Wajib tiap jenis',
    generate: 'Buat',
    copy: 'Salin',
    copied: 'Tersalin',
    entropy: 'Entropi',
    bits: 'bit',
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
  },
};
