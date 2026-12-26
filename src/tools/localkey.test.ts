import { describe, expect, it } from 'vitest';
import {
  CORE_FILES,
  CORE_URL,
  DEFAULTS,
  LOCALKEY_VERSION,
  PYODIDE_URL,
  STRINGS,
  activeClassLimits,
  clampLength,
  clampQuota,
  clampTarget,
  clampWords,
  emptyClassLimits,
  enabledClasses,
  formatKeyError,
  formatMargin,
  hasActiveClassLimits,
  pickLang,
  strategyLabel,
  strengthEn,
  toChipperRequest,
  validate,
} from './localkey';

describe('localkey options', () => {
  it('uses Chipper 1.1 and exposes expected defaults', () => {
    expect(LOCALKEY_VERSION).toBe('Chipper 1.1');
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
      classLimits: emptyClassLimits(),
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
  it('rejects conflicting min/max class quotas only for enabled classes in random mode', () => {
    const conflict = { ...emptyClassLimits(), digits: { min: 5, max: 3 } };
    expect(validate({ ...DEFAULTS, classLimits: conflict })).toBe('quotaConflict');
    expect(validate({ ...DEFAULTS, digits: false, classLimits: conflict })).toBeNull();
    expect(validate({ ...DEFAULTS, mode: 'phrase', classLimits: conflict })).toBeNull();
    expect(validate({ ...DEFAULTS, classLimits: { ...emptyClassLimits(), digits: { min: 4, max: 4 } } })).toBeNull();
  });
  it('accepts the defaults', () => {
    expect(validate(DEFAULTS)).toBeNull();
  });
  it('lists enabled character classes in canonical order', () => {
    expect(enabledClasses({ ...DEFAULTS, uppercase: false, digits: false })).toEqual(['lowercase', 'symbols']);
  });
  it('clamps length, words, target bits, and quotas with fallbacks', () => {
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
    expect(clampQuota(-2)).toBe(0);
    expect(clampQuota(300)).toBe(256);
    expect(clampQuota(Number.NaN)).toBe(0);
    expect(clampQuota(4.9)).toBe(4);
  });
  it('builds active class_limits only for enabled classes with non-default bounds', () => {
    expect(hasActiveClassLimits(DEFAULTS)).toBe(false);
    const opts = {
      ...DEFAULTS,
      uppercase: false,
      classLimits: {
        ...emptyClassLimits(),
        uppercase: { min: 2, max: 5 },
        digits: { min: 4, max: 4 },
        symbols: { min: 1, max: null },
      },
    };
    expect(hasActiveClassLimits(opts)).toBe(true);
    expect(activeClassLimits(opts)).toEqual([
      { name: 'digits', min_count: 4, max_count: 4 },
      { name: 'symbols', min_count: 1 },
    ]);
    expect(activeClassLimits({ ...opts, mode: 'phrase' })).toEqual([]);
  });
  it('builds Chipper 1.1 requests for random, quota, and passphrase policies', () => {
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
    expect(
      toChipperRequest({
        ...DEFAULTS,
        classLimits: { ...emptyClassLimits(), digits: { min: 4, max: 4 }, symbols: { min: 0, max: 2 } },
      }),
    ).toEqual({
      mode: 'random',
      strict: false,
      enabled_classes: ['lowercase', 'uppercase', 'digits', 'symbols'],
      required_classes: ['lowercase', 'uppercase', 'digits', 'symbols'],
      exclude_ambiguous: false,
      class_limits: [
        { name: 'digits', min_count: 4, max_count: 4 },
        { name: 'symbols', min_count: 0, max_count: 2 },
      ],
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
  it('formats strategy labels, margins, and Chipper 1.1 error reasons', () => {
    expect(strategyLabel('exact-unrank', STRINGS.en)).toBe('exact');
    expect(strategyLabel('independent-words', STRINGS.id)).toBe('kata');
    expect(strategyLabel('unspecified', STRINGS.en)).toBeNull();
    expect(formatMargin(48.12, 'min')).toBe('min +48.1');
    expect(formatMargin(-0.01, 'target')).toBe('target +0.0');
    expect(formatMargin(-2.34, 'target')).toBe('target -2.3');
    expect(formatMargin(null, 'target')).toBeNull();
    expect(
      formatKeyError({ ok: false, kind: 'ResourceError', reason: 'constraint_budget_exceeded' }, STRINGS.en),
    ).toBe(STRINGS.en.constraint_budget_exceeded);
    expect(
      formatKeyError({ ok: false, kind: 'UnsatisfiablePolicy', reason: 'target_unreachable', maximum: 112.36 }, STRINGS.id),
    ).toBe(`${STRINGS.id.target_unreachable} (maks 112.4 bit)`);
    expect(
      formatKeyError({ ok: false, kind: 'UnsatisfiablePolicy', reason: 'conflicting_quota' }, STRINGS.en),
    ).toBe(STRINGS.en.conflicting_quota);
    expect(formatKeyError({ ok: false, kind: 'BelowMinimumEntropy' }, STRINGS.en)).toBe(STRINGS.en.BelowMinimumEntropy);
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
