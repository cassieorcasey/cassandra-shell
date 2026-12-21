import { describe, expect, it } from 'vitest';
import {
  CORE_FILES,
  CORE_URL,
  DEFAULTS,
  LOCALKEY_VERSION,
  PYODIDE_URL,
  STRINGS,
  clampLength,
  clampTarget,
  clampWords,
  enabledClasses,
  pickLang,
  strengthEn,
  toChipperRequest,
  validate,
} from './localkey';

describe('localkey options', () => {
  it('uses Chipper 1.0 and exposes expected defaults', () => {
    expect(LOCALKEY_VERSION).toBe('Chipper 1.0');
    expect(DEFAULTS).toEqual({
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
    });
  });
  it('rejects no character type in random mode only', () => {
    expect(validate({ ...DEFAULTS, lowercase: false, uppercase: false, digits: false, symbols: false })).toBe('noClass');
    expect(validate({ ...DEFAULTS, mode: 'phrase', lowercase: false, uppercase: false, digits: false, symbols: false })).toBeNull();
  });
  it('rejects a length shorter than the selected types when fixed and required', () => {
    expect(validate({ ...DEFAULTS, length: 3 })).toBe('lengthTooShort');
    expect(validate({ ...DEFAULTS, length: 3, requireEach: false })).toBeNull();
    expect(validate({ ...DEFAULTS, length: 3, policy: 'target' })).toBeNull();
  });
  it('accepts the defaults', () => {
    expect(validate(DEFAULTS)).toBeNull();
  });
  it('lists enabled character classes in canonical order', () => {
    expect(enabledClasses({ ...DEFAULTS, uppercase: false, digits: false })).toEqual(['lowercase', 'symbols']);
  });
  it('clamps length, words, and target bits with fallbacks', () => {
    expect(clampLength(2)).toBe(4);
    expect(clampLength(99)).toBe(64);
    expect(clampLength(Number.NaN)).toBe(20);
    expect(clampLength(12.7)).toBe(12);
    expect(clampWords(1)).toBe(3);
    expect(clampWords(30)).toBe(12);
    expect(clampWords(Number.NaN)).toBe(7);
    expect(clampWords(6.9)).toBe(6);
    expect(clampTarget(10)).toBe(40);
    expect(clampTarget(512)).toBe(256);
    expect(clampTarget(Number.NaN)).toBe(128);
    expect(clampTarget(96.4)).toBe(96);
  });
  it('builds Chipper 1.0 requests for random and passphrase policies', () => {
    expect(toChipperRequest(DEFAULTS)).toEqual({
      mode: 'random',
      strict: false,
      enabled_classes: ['lowercase', 'uppercase', 'digits', 'symbols'],
      required_classes: ['lowercase', 'uppercase', 'digits', 'symbols'],
      exclude_ambiguous: false,
      min_length: 1,
      max_length: 256,
      length: 20,
    });
    expect(toChipperRequest({ ...DEFAULTS, policy: 'target', targetBits: 160, requireEach: false, strict: true })).toEqual({
      mode: 'random',
      strict: true,
      enabled_classes: ['lowercase', 'uppercase', 'digits', 'symbols'],
      required_classes: [],
      exclude_ambiguous: false,
      min_length: 1,
      max_length: 256,
      target_bits: 160,
    });
    expect(toChipperRequest({ ...DEFAULTS, mode: 'phrase', words: 6, separator: ' ', capitalization: 'random-initial' })).toEqual({
      mode: 'phrase',
      strict: false,
      wordlist_id: 'eff',
      separator: ' ',
      capitalization: 'random-initial',
      min_words: 1,
      max_words: 32,
      words: 6,
    });
    expect(toChipperRequest({ ...DEFAULTS, mode: 'phrase', policy: 'target', targetBits: 90, strict: true })).toEqual({
      mode: 'phrase',
      strict: true,
      wordlist_id: 'eff',
      separator: '-',
      capitalization: 'none',
      min_words: 1,
      max_words: 32,
      target_bits: 90,
    });
  });
  it('maps Indonesian and English strength labels', () => {
    expect(strengthEn('lemah')).toBe('weak');
    expect(strengthEn('cukup')).toBe('fair');
    expect(strengthEn('kuat')).toBe('strong');
    expect(strengthEn('weak')).toBe('weak');
    expect(strengthEn('fair')).toBe('fair');
    expect(strengthEn('strong')).toBe('strong');
  });
  it('keeps shared Pyodide URL and legacy core constants', () => {
    expect(PYODIDE_URL).toBe('https://cdn.jsdelivr.net/pyodide/v314.0.8/full/');
    expect(CORE_URL).toBe('https://cassieorcasey.github.io/localkey/py/localkey/');
    expect(CORE_FILES).toEqual(['__init__.py', 'entropy.py', 'generators.py']);
  });
});

describe('localkey language', () => {
  it('picks Indonesian only for an id browser language', () => {
    expect(pickLang('id-ID')).toBe('id');
    expect(pickLang('ID')).toBe('id');
    expect(pickLang('en-US')).toBe('en');
    expect(pickLang(undefined)).toBe('en');
  });
  it('has the same keys in English and Indonesian', () => {
    expect(Object.keys(STRINGS.id).sort()).toEqual(Object.keys(STRINGS.en).sort());
  });
  it('uses the wording of the LocalKey web demo', () => {
    expect(STRINGS.id.length).toBe('Panjang');
    expect(STRINGS.id.generate).toBe('Buat');
    expect(STRINGS.id.strong).toBe('kuat');
    expect(STRINGS.id.noClass).toBe('Pilih minimal satu jenis karakter.');
    expect(STRINGS.en.avoid).toBe('Exclude look-alikes');
  });
});
