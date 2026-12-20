import type { ProjectId } from '../tools/projects';

export type OpenTarget = ProjectId | 'vertex' | 'projects';

const VALID_TARGETS: ReadonlySet<string> = new Set<OpenTarget>(['localkey', 'calculator', 'ideavault', 'chop', 'sift', 'vertex', 'projects']);

export const HOME_MOTION = {
  contourMs: 620,
  contourStepMs: 55,
  heroLineMs: 560,
  heroLineStepMs: 75,
  revealMs: 520,
} as const;

export function contourRingDelay(index: number, count = 5): number {
  const clamped = Math.max(0, Math.min(count - 1, index));
  return (count - 1 - clamped) * HOME_MOTION.contourStepMs;
}

export function toolsUrl(baseUrl: string, open?: OpenTarget): string {
  const root = `${baseUrl}tools/`;
  return open ? `${root}?open=${encodeURIComponent(open)}` : root;
}

export function parseOpenTarget(search: string): OpenTarget | null {
  const value = new URLSearchParams(search).get('open');
  if (!value || !VALID_TARGETS.has(value)) return null;
  return value as OpenTarget;
}
