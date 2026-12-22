export const workspaceFolders = {
  projects: 'Projects',
  tools: 'Python Tools',
  models: 'Model Tools',
} as const;
export type WorkspaceFolder = keyof typeof workspaceFolders;
export type RunnableFolder = Exclude<WorkspaceFolder, 'projects'>;

export type SubfolderId = 'media';

export interface Subfolder {
  id: SubfolderId;
  name: string;
  tagline: string;
  parent: RunnableFolder;
}

export const subfolders: readonly Subfolder[] = [
  {
    id: 'media',
    name: 'Media Tools',
    tagline: 'Resize images, stamp them, and save clips.',
    parent: 'tools',
  },
];

export interface Runnable {
  id: 'localkey' | 'calculator' | 'ideavault' | 'vertex' | 'chop' | 'sift';
  name: string;
  version: string;
  tagline: string;
  folder: RunnableFolder;
  subfolder?: SubfolderId;
  size: { w: number; h: number };
}

export type FolderEntry = { kind: 'app'; item: Runnable } | { kind: 'subfolder'; folder: Subfolder };

export const runnables: readonly Runnable[] = [
  {
    id: 'localkey',
    name: 'LocalKey',
    version: 'Chipper 1.0',
    tagline: 'Generate passwords and passphrases with exact entropy.',
    folder: 'tools',
    size: { w: 480, h: 720 },
  },
  {
    id: 'calculator',
    name: 'Calculator',
    version: 'Sigma 0.1.0',
    tagline: 'A scientific calculator, worked out in Python.',
    folder: 'tools',
    size: { w: 420, h: 680 },
  },
  {
    id: 'ideavault',
    name: 'IdeaVault',
    version: 'Neuron 1.5',
    tagline: 'Catch an idea, keep it as markdown.',
    folder: 'tools',
    size: { w: 460, h: 680 },
  },
  {
    id: 'chop',
    name: 'Chop',
    version: 'Slice 2.0-beta.1',
    tagline: 'Verified multi-format image compression, resize, and marks.',
    folder: 'tools',
    subfolder: 'media',
    size: { w: 540, h: 720 },
  },
  {
    id: 'sift',
    name: 'Sift',
    version: 'Basalt 1.3.0',
    tagline: 'Save a public TikTok video, photo post, or audio.',
    folder: 'tools',
    subfolder: 'media',
    size: { w: 520, h: 720 },
  },
  {
    id: 'vertex',
    name: 'Vertex',
    version: 'Vector 0.1.0',
    tagline: 'Explore ticket prices and overbooking risk.',
    folder: 'models',
    size: { w: 960, h: 700 },
  },
];

export const runnableById = (id: Runnable['id']) => runnables.find((r) => r.id === id)!;

export const subfolderById = (id: SubfolderId) => subfolders.find((s) => s.id === id)!;

export const itemsForFolder = (kind: RunnableFolder): readonly Runnable[] => runnables.filter((r) => r.folder === kind && !r.subfolder);

export const subfoldersForFolder = (kind: RunnableFolder): readonly Subfolder[] => subfolders.filter((s) => s.parent === kind);

export const itemsForSubfolder = (id: SubfolderId): readonly Runnable[] => runnables.filter((r) => r.subfolder === id);

export const entriesForFolder = (kind: RunnableFolder): readonly FolderEntry[] => [
  ...itemsForFolder(kind).map((item): FolderEntry => ({ kind: 'app', item })),
  ...subfoldersForFolder(kind).map((folder): FolderEntry => ({ kind: 'subfolder', folder })),
];

export const isRunnable = (id: string): id is Runnable['id'] => runnables.some((r) => r.id === id);
