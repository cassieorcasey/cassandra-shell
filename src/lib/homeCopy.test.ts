import { describe, expect, it } from 'vitest';
import { CATALOG_TAGS } from '../config/catalog';
import { detectInitialHomeLang, getHomeCopy, HOME_COPY } from './homeCopy';

function collectDisplayStrings(value: unknown, keyPath = ''): { path: string; text: string }[] {
  if (typeof value === 'string') {
    if (/(?:^|\.)(?:id|presetId|projectId)$/.test(keyPath)) return [];
    return [{ path: keyPath, text: value }];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, idx) => collectDisplayStrings(item, `${keyPath}[${idx}]`));
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) =>
      collectDisplayStrings(v, keyPath ? `${keyPath}.${k}` : k),
    );
  }
  return [];
}

describe('homeCopy', () => {
  it('provides complete EN and ID copy bundles with matching prompt ids', () => {
    const en = getHomeCopy('en');
    const id = getHomeCopy('id');

    expect(en.hero.introPrompts.map((p) => p.id)).toEqual(['story', 'local', 'building']);
    expect(id.hero.introPrompts.map((p) => p.id)).toEqual(['story', 'local', 'building']);

    for (const tag of CATALOG_TAGS) {
      expect(en.contents.tags[tag].length).toBeGreaterThan(0);
      expect(id.contents.tags[tag].length).toBeGreaterThan(0);
    }

    expect(en.localkey.strengthLabels).toHaveLength(4);
    expect(id.localkey.strengthLabels).toHaveLength(4);
  });

  it('keeps both language bundles grounded in applied science notes identity', () => {
    expect(HOME_COPY.en.hero.name).toBe('Cassandra Karpathy');
    expect(HOME_COPY.id.hero.name).toBe('Cassandra Karpathy');
    expect(HOME_COPY.en.about.story.toLowerCase()).toContain('applied science');
    expect(HOME_COPY.id.about.story.toLowerCase()).toContain('applied science');
  });

  it('contains zero dash or hyphen symbols in any user-facing Home copy', () => {
    const strings = collectDisplayStrings(HOME_COPY);
    expect(strings.length).toBeGreaterThan(50);

    const violations = strings.filter(({ text }) => /[-–—]/.test(text));
    expect(violations).toEqual([]);
  });

  it('detects Indonesian locale cleanly and falls back to English', () => {
    expect(detectInitialHomeLang('id-ID')).toBe('id');
    expect(detectInitialHomeLang('id')).toBe('id');
    expect(detectInitialHomeLang('en-US')).toBe('en');
    expect(detectInitialHomeLang(undefined)).toBe('en');
  });
});
