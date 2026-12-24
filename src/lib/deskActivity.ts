import type { CatalogProjectId } from '../config/catalog';
import type { HomeLang } from './homeCopy';

export const DESK_REPO = 'cassieorcasey/csOS';
export const DESK_COMMITS_URL = `https://api.github.com/repos/${DESK_REPO}/commits?per_page=8`;
export const DESK_POLL_MS = 5 * 60 * 1000;

export interface DeskCommitItem {
  sha: string;
  shortSha: string;
  message: string;
  dateIso: string;
  url: string;
  projectId: CatalogProjectId | null;
}

export type DeskFeedStatus = 'loading' | 'live' | 'snapshot';

interface GitHubCommitPayload {
  sha?: unknown;
  html_url?: unknown;
  commit?: {
    message?: unknown;
    author?: { date?: unknown };
    committer?: { date?: unknown };
  };
}

const TOOL_KEYWORDS: readonly { id: CatalogProjectId; pattern: RegExp }[] = [
  { id: 'vertex', pattern: /\bvertex\b|\bvector\b|\boverbooking\b/i },
  { id: 'localkey', pattern: /\blocalkey\b|\bchipper\b|\bpassphrase\b/i },
  { id: 'ideavault', pattern: /\bideavault\b|\bneuron\b|\bmind\s?map\b/i },
  { id: 'calculator', pattern: /\bcalculator\b|\bsigma\b/i },
  { id: 'chop', pattern: /\bchop\b|\bslice\b|\bwebp\b/i },
  { id: 'sift', pattern: /\bsift\b|\bbasalt\b|\btiktok\b/i },
];

export const FALLBACK_DESK_COMMITS: readonly DeskCommitItem[] = [
  {
    sha: 'aa3fc3299ecb6879feccf06e5411410a1faaa555',
    shortSha: 'aa3fc32',
    message: 'apply Ceramic Mist design and clean up modes',
    dateIso: '2026-12-24T03:27:47Z',
    url: `https://github.com/${DESK_REPO}/commit/aa3fc3299ecb6879feccf06e5411410a1faaa555`,
    projectId: null,
  },
  {
    sha: '999ce2c',
    shortSha: '999ce2c',
    message: 'update Sift to Basalt 1.5.0',
    dateIso: '2026-12-24T02:46:07Z',
    url: `https://github.com/${DESK_REPO}/commit/999ce2c`,
    projectId: 'sift',
  },
];

export function detectProjectId(message: string): CatalogProjectId | null {
  for (const entry of TOOL_KEYWORDS) {
    if (entry.pattern.test(message)) return entry.id;
  }
  return null;
}

export function firstLine(message: string): string {
  return message.split(/\r?\n/, 1)[0]?.trim() ?? '';
}

export function parseGitHubCommits(payload: unknown, limit = 2): DeskCommitItem[] {
  if (!Array.isArray(payload) || limit <= 0) return [];
  const parsed: DeskCommitItem[] = [];
  for (const raw of payload as GitHubCommitPayload[]) {
    const sha = typeof raw?.sha === 'string' ? raw.sha.trim() : '';
    const rawMsg = typeof raw?.commit?.message === 'string' ? raw.commit.message : '';
    const message = firstLine(rawMsg);
    const dateIso =
      typeof raw?.commit?.author?.date === 'string'
        ? raw.commit.author.date
        : typeof raw?.commit?.committer?.date === 'string'
          ? raw.commit.committer.date
          : '';
    if (!sha || !message || !dateIso || Number.isNaN(Date.parse(dateIso))) continue;
    const url =
      typeof raw?.html_url === 'string' && raw.html_url.startsWith('https://github.com/')
        ? raw.html_url
        : `https://github.com/${DESK_REPO}/commit/${sha}`;
    parsed.push({
      sha,
      shortSha: sha.slice(0, 7),
      message,
      dateIso,
      url,
      projectId: detectProjectId(message),
    });
    if (parsed.length >= limit) break;
  }
  return parsed;
}

export function formatRelativeTime(dateIso: string, nowMs: number, lang: HomeLang): string {
  const ts = Date.parse(dateIso);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return lang === 'id' ? 'baru saja' : 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'id' ? `${diffMin} mnt lalu` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === 'id' ? `${diffHr} jam lalu` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return lang === 'id' ? `${diffDay} hari lalu` : `${diffDay}d ago`;
  const diffMo = Math.floor(diffDay / 30);
  if (diffMo < 12) return lang === 'id' ? `${diffMo} bln lalu` : `${diffMo}mo ago`;
  const diffYr = Math.floor(diffDay / 365);
  return lang === 'id' ? `${diffYr} thn lalu` : `${diffYr}y ago`;
}
