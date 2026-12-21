import { describe, expect, it } from 'vitest';
import { ANGLE_KEY } from './calculator';
import { ZONE_KEY } from './clock';
import { DRAFT_KEY, INBOX_KEY, VAULT_KEY } from './ideavault';
import { LANG_KEY as LOCALKEY_LANG_KEY } from './localkey';
import { HISTORY_KEY as SIFT_HISTORY_KEY } from './sift';
import { DESKTOP_STORAGE_KEYS, isValidStorageKey, toolStorageKey } from './storage';
import { LANG_KEY as VOICE_LANG_KEY } from './voice';

const ALL_SOURCE_FILES = import.meta.glob<string>('../**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const PROD_SOURCE_FILES = Object.entries(ALL_SOURCE_FILES).filter(
  ([path]) => !path.endsWith('.test.ts') && !path.endsWith('.test.tsx'),
);

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

describe('localStorage key prefix contract (tools.<id>.)', () => {
  it('builds and validates keys using tools.<id>. prefix', () => {
    expect(toolStorageKey('localkey', 'lang')).toBe('tools.localkey.lang');
    expect(isValidStorageKey('tools.localkey.lang')).toBe(true);
    expect(isValidStorageKey('tools.zone')).toBe(true);

    expect(isValidStorageKey('localkey.lang')).toBe(false);
    expect(isValidStorageKey('tools.unknown.lang')).toBe(false);
    expect(isValidStorageKey('tools.localkey.')).toBe(false);
    expect(isValidStorageKey('tools.localkey.bad key')).toBe(false);
    expect(isValidStorageKey('suite.desk.v1')).toBe(false);

    expect(() => toolStorageKey('unknown' as 'localkey', 'lang')).toThrow();
    expect(() => toolStorageKey('localkey', '')).toThrow();
    expect(() => toolStorageKey('localkey', 'bad key')).toThrow();
  });

  it('keeps all exported storage keys valid and unique', () => {
    const keys = [
      ZONE_KEY,
      LOCALKEY_LANG_KEY,
      ANGLE_KEY,
      INBOX_KEY,
      VAULT_KEY,
      DRAFT_KEY,
      VOICE_LANG_KEY,
      SIFT_HISTORY_KEY,
    ];

    for (const key of keys) {
      expect(isValidStorageKey(key), `invalid exported key: ${key}`).toBe(true);
    }
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('scans all production source files so every localStorage key obeys tools.<id>.', () => {
    expect(PROD_SOURCE_FILES.length).toBeGreaterThan(20);

    const violations: string[] = [];

    for (const [path, raw] of PROD_SOURCE_FILES) {
      const code = stripComments(raw);

      for (const m of code.matchAll(/\b[A-Z0-9_]+_KEY\b(?:\s*:\s*[^=]+)?\s*=\s*(['"`])([^'"`]+)\1/g)) {
        const key = m[2];
        if (!isValidStorageKey(key)) {
          violations.push(`${path}: invalid key constant "${key}"`);
        }
      }

      for (const m of code.matchAll(/\blocalStorage\.(?:getItem|setItem|removeItem)\s*\(\s*([^,)]+)/g)) {
        const arg = m[1].trim();
        const lit = /^(['"`])([^'"`]+)\1$/.exec(arg);
        if (lit) {
          if (!isValidStorageKey(lit[2])) {
            violations.push(`${path}: invalid localStorage literal "${lit[2]}"`);
          }
        } else if (!/^[A-Z0-9_]+_KEY$/.test(arg)) {
          violations.push(`${path}: localStorage call must use a *_KEY constant or valid literal, got "${arg}"`);
        }
      }

      const touchesLocalStorage = /\b(?:(?:window|globalThis|self)\s*\.\s*localStorage\b|localStorage\s*(?:\?\.|\.|\[))/.test(code);
      if (touchesLocalStorage) {
        if (!path.startsWith('./')) {
          violations.push(`${path}: localStorage access is only allowed under src/tools/`);
        }
        if (/\/(?:ChopTool|chop|chop\.worker)\.(?:ts|tsx)$/.test(path)) {
          violations.push(`${path}: Chop must not use localStorage`);
        }
      }
    }

    expect(DESKTOP_STORAGE_KEYS).toEqual(['tools.zone']);
    expect(violations).toEqual([]);
  });
});
