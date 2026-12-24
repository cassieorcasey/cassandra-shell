import { describe, expect, it } from 'vitest';
import {
  detectProjectId,
  FALLBACK_DESK_COMMITS,
  formatRelativeTime,
  parseGitHubCommits,
} from './deskActivity';

describe('deskActivity', () => {
  it('maps commit messages to matching project ids or null for general site commits', () => {
    expect(detectProjectId('update Sift to Basalt 1.5.0')).toBe('sift');
    expect(detectProjectId('update Chop to Slice 2.0-beta.1')).toBe('chop');
    expect(detectProjectId('refine Vertex risk curve')).toBe('vertex');
    expect(detectProjectId('fix LocalKey entropy check')).toBe('localkey');
    expect(detectProjectId('improve IdeaVault mind map')).toBe('ideavault');
    expect(detectProjectId('update Calculator parser')).toBe('calculator');
    expect(detectProjectId('apply Ceramic Mist design and clean up modes')).toBeNull();
  });

  it('parses valid GitHub commit payloads, keeps only the first line, and respects limit', () => {
    const items = parseGitHubCommits(
      [
        {
          sha: '1111111abcdef',
          html_url: 'https://github.com/cassieorcasey/csOS/commit/1111111abcdef',
          commit: {
            message: 'update Sift to Basalt 1.6.0\n\nDetails line',
            author: { date: '2026-12-24T04:00:00Z' },
          },
        },
        { sha: '', commit: { message: 'broken', author: { date: '2026-12-24T03:00:00Z' } } },
        {
          sha: '2222222abcdef',
          html_url: 'https://example.com/evil',
          commit: {
            message: 'fix Chop batch export',
            committer: { date: '2026-12-24T02:00:00Z' },
          },
        },
        {
          sha: '3333333abcdef',
          commit: {
            message: 'third commit should be excluded',
            author: { date: '2026-12-24T01:00:00Z' },
          },
        },
      ],
      2,
    );

    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      sha: '1111111abcdef',
      shortSha: '1111111',
      message: 'update Sift to Basalt 1.6.0',
      dateIso: '2026-12-24T04:00:00Z',
      url: 'https://github.com/cassieorcasey/csOS/commit/1111111abcdef',
      projectId: 'sift',
    });
    expect(items[1].url).toBe('https://github.com/cassieorcasey/csOS/commit/2222222abcdef');
    expect(items[1].projectId).toBe('chop');
  });

  it('formats relative times in English and Indonesian without dashes', () => {
    const now = Date.parse('2026-12-24T04:00:00Z');
    expect(formatRelativeTime('2026-12-24T03:59:40Z', now, 'en')).toBe('just now');
    expect(formatRelativeTime('2026-12-24T03:59:40Z', now, 'id')).toBe('baru saja');
    expect(formatRelativeTime('2026-12-24T03:45:00Z', now, 'en')).toBe('15m ago');
    expect(formatRelativeTime('2026-12-24T03:45:00Z', now, 'id')).toBe('15 mnt lalu');
    expect(formatRelativeTime('2026-12-24T01:00:00Z', now, 'en')).toBe('3h ago');
    expect(formatRelativeTime('2026-12-24T01:00:00Z', now, 'id')).toBe('3 jam lalu');
    expect(formatRelativeTime('2026-12-21T04:00:00Z', now, 'en')).toBe('3d ago');
    expect(formatRelativeTime('2026-12-21T04:00:00Z', now, 'id')).toBe('3 hari lalu');
  });

  it('ships valid fallback snapshot commits', () => {
    expect(FALLBACK_DESK_COMMITS.length).toBe(2);
    for (const item of FALLBACK_DESK_COMMITS) {
      expect(item.shortSha.length).toBe(7);
      expect(item.url.startsWith('https://github.com/cassieorcasey/csOS/commit/')).toBe(true);
    }
  });
});
