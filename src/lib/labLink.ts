import type { CatalogProjectId } from '../config/catalog';
import type { HomeLang } from './homeCopy';

export type LabOpenId = CatalogProjectId | 'projects';
export type LabFolderId = 'projects' | 'tools' | 'models' | 'media';

export interface LabTarget {
  open?: LabOpenId;
  preset?: string;
  folder?: LabFolderId;
  lang?: HomeLang;
}

const VALID_OPEN: ReadonlySet<string> = new Set<LabOpenId>([
  'localkey',
  'calculator',
  'ideavault',
  'chop',
  'sift',
  'vertex',
  'projects',
]);

const VALID_FOLDERS: ReadonlySet<string> = new Set<LabFolderId>(['projects', 'tools', 'models', 'media']);

export function readLangFromSearch(search: string): HomeLang {
  return new URLSearchParams(search).get('lang') === 'id' ? 'id' : 'en';
}

export function buildHomeUrl(baseUrl: string, lang?: HomeLang): string {
  return lang === 'id' ? `${baseUrl}?lang=id` : baseUrl;
}

export function buildLabUrl(target: LabTarget, baseUrl?: string): string {
  const params = new URLSearchParams();
  if (target.open && VALID_OPEN.has(target.open)) params.set('open', target.open);
  if (target.preset && target.preset.trim()) params.set('preset', target.preset.trim());
  if (target.folder && VALID_FOLDERS.has(target.folder)) params.set('folder', target.folder);
  if (target.lang === 'id') params.set('lang', 'id');
  const qs = params.toString();
  const root = baseUrl !== undefined ? `${baseUrl}tools/` : '/lab';
  return qs ? `${root}?${qs}` : root;
}

export function parseLabTarget(search: string): LabTarget {
  const params = new URLSearchParams(search);
  const rawOpen = params.get('open');
  const rawPreset = params.get('preset')?.trim();
  const rawFolder = params.get('folder');

  return {
    open: rawOpen && VALID_OPEN.has(rawOpen) ? (rawOpen as LabOpenId) : undefined,
    preset: rawPreset ? rawPreset : undefined,
    folder: rawFolder && VALID_FOLDERS.has(rawFolder) ? (rawFolder as LabFolderId) : undefined,
  };
}
