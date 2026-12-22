import { expect, test } from 'vitest';
import {
  featuredProjects,
  filterProjectsByPillar,
  HERO_FEATURED_LIMIT,
  heroProjects,
  otherProjects,
  projects,
  readmeUrl,
  repoUrl,
  searchProjects,
  zipUrl,
} from './projects';
import {
  entriesForFolder,
  isRunnable,
  itemsForFolder,
  itemsForSubfolder,
  runnableById,
  runnables,
  subfolderById,
  subfolders,
  subfoldersForFolder,
  workspaceFolders,
} from './tools';

const names = (q: string) => searchProjects(projects, q).map((p) => p.name);

test('search matches name, tagline, domain, or highlights, ignoring case', () => {
  expect(names('key')).toEqual(['LocalKey']);
  expect(names('PASSWORD')).toEqual(['LocalKey']);
  expect(names('security')).toEqual(['LocalKey']);
  expect(names('mind map')).toEqual(['IdeaVault']);
  expect(names('webp')).toEqual(['Chop']);
});

test('search with no match is empty', () => expect(names('xyz')).toEqual([]));

test('blank search lists every project', () => expect(names('  ')).toEqual(projects.map((p) => p.name)));

test('featuredProjects curates LocalKey and IdeaVault, leaving Calculator, Chop and Sift in otherProjects', () => {
  expect(featuredProjects.map((p) => p.id)).toEqual(['localkey', 'ideavault']);
  expect(otherProjects.map((p) => p.id)).toEqual(['calculator', 'chop', 'sift']);
});

test('heroProjects caps featured hero slots and maps each pillar to its tool', () => {
  expect(heroProjects.length).toBeLessThanOrEqual(HERO_FEATURED_LIMIT);
  expect(heroProjects.map((p) => [p.pillar, p.id])).toEqual([
    ['focus', 'localkey'],
    ['system', 'ideavault'],
    ['math', 'calculator'],
  ]);
  expect(filterProjectsByPillar(projects, 'all')).toHaveLength(projects.length);
  expect(filterProjectsByPillar(projects, 'focus').map((p) => p.id)).toEqual(['localkey']);
  expect(filterProjectsByPillar(projects, 'system').map((p) => p.id)).toEqual(['ideavault', 'chop', 'sift']);
  expect(filterProjectsByPillar(projects, 'math').map((p) => p.id)).toEqual(['calculator']);
});

test('every project provides complete editorial metadata and two highlights', () => {
  for (const p of projects) {
    expect(p.year).toMatch(/^\d{4}$/);
    expect(p.domain.length).toBeGreaterThan(0);
    expect(p.outcomeTitle.length).toBeGreaterThan(10);
    expect(p.summary.length).toBeGreaterThan(20);
    expect(p.architectureNote.length).toBeGreaterThan(20);
    expect(p.highlights).toHaveLength(2);
  }
});

test('LocalKey links point at its repo on main', () => {
  const lk = projects.find((p) => p.id === 'localkey')!;
  expect(readmeUrl(lk)).toBe('https://raw.githubusercontent.com/cassieorcasey/localkey/main/README.md');
  expect(zipUrl(lk)).toBe('https://github.com/cassieorcasey/localkey/archive/refs/heads/main.zip');
  expect(repoUrl(lk)).toBe('https://github.com/cassieorcasey/localkey');
});

test('search finds the calculator by name or tagline', () => {
  expect(names('calc')).toEqual(['Calculator']);
  expect(names('parser')).toEqual(['Calculator']);
});

test('Calculator links point at its repo on main, with no separate web demo', () => {
  const c = projects.find((p) => p.id === 'calculator')!;
  expect(readmeUrl(c)).toBe('https://raw.githubusercontent.com/cassieorcasey/calculator/main/README.md');
  expect(zipUrl(c)).toBe('https://github.com/cassieorcasey/calculator/archive/refs/heads/main.zip');
  expect(c.demoUrl).toBeNull();
  expect(c.install.unix).toContain('pip install -e .');
  expect(c.install.windows).toContain('.venv\\Scripts\\Activate.ps1');
});

test('IdeaVault is listed, points at its repo, and installs without dependencies', () => {
  const iv = projects.find((p) => p.id === 'ideavault')!;
  expect(iv).toBeDefined();
  expect(names('markdown')).toContain('IdeaVault');
  expect(readmeUrl(iv)).toBe('https://raw.githubusercontent.com/cassieorcasey/ideavault/main/README.md');
  expect(iv.demoUrl).toBeNull();
  expect(iv.install.windows).toContain('python idea.py add');
  expect(iv.install.unix).toContain('python3 idea.py add');
});

test('Sift is listed in Projects, runs locally, and points at cassieorcasey/sift', () => {
  const sift = projects.find((p) => p.id === 'sift')!;
  expect(sift).toBeDefined();
  expect(sift.pillar).toBe('system');
  expect(sift.featuredInHero).toBe(false);
  expect(sift.demoUrl).toBeNull();
  expect(repoUrl(sift)).toBe('https://github.com/cassieorcasey/sift');
  expect(isRunnable('sift')).toBe(true);
});

test('Chop is listed in Projects, runs locally, and points at cassieorcasey/chop', () => {
  const chop = projects.find((p) => p.id === 'chop')!;
  expect(chop).toBeDefined();
  expect(chop.pillar).toBe('system');
  expect(chop.featuredInHero).toBe(false);
  expect(chop.featured).toBe(false);
  expect(chop.demoUrl).toBeNull();
  expect(readmeUrl(chop)).toBe('https://raw.githubusercontent.com/cassieorcasey/chop/main/README.md');
  expect(zipUrl(chop)).toBe('https://github.com/cassieorcasey/chop/archive/refs/heads/main.zip');
  expect(repoUrl(chop)).toBe('https://github.com/cassieorcasey/chop');
  expect(chop.install.windows).toContain('requirements.txt');
  expect(chop.install.unix).toContain('python3 main.py');
});

test('projects that are also Tools can run here', () => {
  expect(isRunnable('localkey')).toBe(true);
  expect(isRunnable('calculator')).toBe(true);
  expect(isRunnable('ideavault')).toBe(true);
  expect(isRunnable('chop')).toBe(true);
  expect(isRunnable('vertex')).toBe(true);
  expect(isRunnable('nope')).toBe(false);
  for (const p of projects) expect(isRunnable(p.id)).toBe(true);
});

test('workspaceFolders and itemsForFolder separate 3 Python tools from Model Tools Vertex', () => {
  expect(workspaceFolders).toEqual({
    projects: 'Projects',
    tools: 'Python Tools',
    models: 'Model Tools',
  });
  const ids = runnables.map((r) => r.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(itemsForFolder('tools').map((r) => r.id)).toEqual(['localkey', 'calculator', 'ideavault']);
  expect(itemsForFolder('models').map((r) => r.id)).toEqual(['vertex']);
  expect(runnableById('vertex')).toEqual({
    id: 'vertex',
    name: 'Vertex',
    version: 'Vector 0.1.0',
    tagline: 'Explore ticket prices and overbooking risk.',
    folder: 'models',
    size: { w: 960, h: 700 },
  });
});

test('Media Tools subfolder nests inside Python Tools and holds Chop and Sift', () => {
  expect(subfolders.map((s) => s.id)).toEqual(['media']);
  expect(subfolderById('media')).toEqual({
    id: 'media',
    name: 'Media Tools',
    tagline: 'Resize images, stamp them, and save clips.',
    parent: 'tools',
  });
  expect(subfoldersForFolder('tools').map((s) => s.id)).toEqual(['media']);
  expect(subfoldersForFolder('models')).toEqual([]);
  expect(itemsForSubfolder('media').map((r) => r.id)).toEqual(['chop', 'sift']);
  expect(entriesForFolder('tools').map((e) => (e.kind === 'app' ? e.item.id : `sub:${e.folder.id}`))).toEqual([
    'localkey',
    'calculator',
    'ideavault',
    'sub:media',
  ]);
  expect(runnableById('chop')).toEqual({
    id: 'chop',
    name: 'Chop',
    version: 'Slice 2.0-beta.1',
    tagline: 'Verified multi-format image compression, resize, and marks.',
    folder: 'tools',
    subfolder: 'media',
    size: { w: 540, h: 720 },
  });
  expect(runnableById('sift')).toEqual({
    id: 'sift',
    name: 'Sift',
    version: 'Basalt 1.3.0',
    tagline: 'Save a public TikTok video, photo post, or audio.',
    folder: 'tools',
    subfolder: 'media',
    size: { w: 520, h: 720 },
  });
});

test('each tool and catalog project carries its official named version', () => {
  expect(runnables.map((r) => [r.id, r.version])).toEqual([
    ['localkey', 'Chipper 1.0'],
    ['calculator', 'Sigma 0.1.0'],
    ['ideavault', 'Neuron 1.5'],
    ['chop', 'Slice 2.0-beta.1'],
    ['sift', 'Basalt 1.3.0'],
    ['vertex', 'Vector 0.1.0'],
  ]);
  expect(projects.map((p) => [p.id, p.version])).toEqual([
    ['localkey', 'Chipper 1.0'],
    ['ideavault', 'Neuron 1.5'],
    ['calculator', 'Sigma 0.1.0'],
    ['chop', 'Slice 2.0-beta.1'],
    ['sift', 'Basalt 1.3.0'],
  ]);
});
