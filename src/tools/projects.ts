export type ProjectId = 'localkey' | 'calculator' | 'ideavault' | 'chop' | 'sift';
export type PillarId = 'focus' | 'system' | 'math';

export const PILLARS: readonly { id: PillarId; label: string }[] = [
  { id: 'focus', label: 'Focus' },
  { id: 'system', label: 'System' },
  { id: 'math', label: 'Math' },
];

export const HERO_FEATURED_LIMIT = 4;

export interface Project {
  id: ProjectId;
  name: string;
  pillar: PillarId;
  featuredInHero: boolean;
  tagline: string;
  year: string;
  domain: string;
  featured?: boolean;
  outcomeTitle: string;
  summary: string;
  highlights: readonly [string, string];
  architectureNote: string;
  previewImage: string | null;
  repo: string;
  branch: string;
  version: string;
  language: string;
  format: string;
  demoUrl: string | null;
  install: { windows: string; unix: string };
}

export const projects: readonly Project[] = [
  {
    id: 'localkey',
    name: 'LocalKey',
    pillar: 'focus',
    featuredInHero: true,
    tagline: 'Password generator that refuses weak passwords.',
    year: '2026',
    domain: 'Security Utility',
    featured: true,
    outcomeTitle: 'Strong passwords and EFF passphrases planned offline in a Web Worker.',
    summary:
      'Browser password tools often rely on shallow regex checks or external APIs. LocalKey runs Chipper 1.1 locally via Pyodide, counting valid constrained passwords exactly with integer DP and sampling uniformly before issuing a secret on demand.',
    highlights: ['Per-class quotas & exact DP', 'Random + EFF passphrases'],
    architectureNote:
      'The Chipper 1.1 Python core (with exact constraint counting and uniform rank sampling) and EFF wordlist are bundled into a dedicated Web Worker. Edits preview non-secret entropy diagnostics; secrets are issued only when you click Generate.',
    previewImage: null,
    repo: 'cassieorcasey/localkey',
    branch: 'main',
    version: 'Chipper 1.1',
    language: 'Python 3.10+',
    format: 'CLI + Web Tool',
    demoUrl: 'https://cassieorcasey.github.io/localkey/',
    install: {
      windows: [
        'git clone https://github.com/cassieorcasey/localkey.git',
        'cd localkey',
        'python -m venv .venv',
        '.venv\\Scripts\\Activate.ps1',
        'pip install -e .',
      ].join('\n'),
      unix: [
        'git clone https://github.com/cassieorcasey/localkey.git',
        'cd localkey',
        'python3 -m venv .venv',
        'source .venv/bin/activate',
        'pip install -e .',
      ].join('\n'),
    },
  },
  {
    id: 'ideavault',
    name: 'IdeaVault',
    pillar: 'system',
    featuredInHero: true,
    tagline: 'Capture ideas fast, turn them into markdown notes.',
    year: '2026',
    domain: 'Note & Thinking Tool',
    featured: true,
    outcomeTitle: 'Turn raw fragments into structured markdown notes and mind maps.',
    summary:
      'Quick thoughts usually get buried in messy scratchpads or heavy note suites. IdeaVault accepts typed ideas or optional browser dictation, saves drafts locally, then converts tagged notes into clean markdown and branchable mind maps on demand.',
    highlights: ['Local-first capture', 'Markdown + mind map'],
    architectureNote:
      'Conversions persist to vault storage before clearing the inbox so partial failures never lose an idea; Python parsing, rendering, and .md imports run off the main thread.',
    previewImage: null,
    repo: 'cassieorcasey/ideavault',
    branch: 'main',
    version: 'Neuron 1.5',
    language: 'Python 3.9+',
    format: 'CLI + Web Tool',
    demoUrl: null,
    install: {
      windows: ['git clone https://github.com/cassieorcasey/ideavault.git', 'cd ideavault', 'python idea.py add "first idea #test"'].join('\n'),
      unix: ['git clone https://github.com/cassieorcasey/ideavault.git', 'cd ideavault', 'python3 idea.py add "first idea #test"'].join('\n'),
    },
  },
  {
    id: 'calculator',
    name: 'Calculator',
    pillar: 'math',
    featuredInHero: true,
    tagline: 'A scientific calculator with its own parser, no eval.',
    year: '2026',
    domain: 'Math & Parsing',
    outcomeTitle: 'Scientific expression evaluation with a custom parser, zero eval.',
    summary:
      'Designed to evaluate implicit multiplication, trig modes, and scientific functions safely without Python eval(). Expressions compute live in a worker on every keystroke.',
    highlights: ['Zero-eval custom parser', 'Live Deg/Rad engine'],
    architectureNote:
      'Tokenizes and evaluates expressions explicitly in Python, mapping CalcError codes cleanly while keeping only the latest worker response in sync.',
    previewImage: null,
    repo: 'cassieorcasey/calculator',
    branch: 'main',
    version: 'Sigma 0.1.0',
    language: 'Python 3.10+',
    format: 'Python library + Web Tool',
    demoUrl: null,
    install: {
      windows: [
        'git clone https://github.com/cassieorcasey/calculator.git',
        'cd calculator',
        'python -m venv .venv',
        '.venv\\Scripts\\Activate.ps1',
        'pip install -e .',
        `python -c "from calculator import evaluate; print(evaluate('2sin(30)')['display'])"`,
      ].join('\n'),
      unix: [
        'git clone https://github.com/cassieorcasey/calculator.git',
        'cd calculator',
        'python3 -m venv .venv',
        'source .venv/bin/activate',
        'pip install -e .',
        `python3 -c "from calculator import evaluate; print(evaluate('2sin(30)')['display'])"`,
      ].join('\n'),
    },
  },
  {
    id: 'chop',
    name: 'Chop',
    pillar: 'system',
    featuredInHero: false,
    featured: false,
    tagline: 'Verified multi-format image compression, resize, and marks.',
    year: '2026',
    domain: 'Image Tool',
    outcomeTitle: 'Verified multi-format compression, resize, and marks right in the browser.',
    summary:
      'Compresses JPG, PNG, BMP, and WebP files to WebP, JPEG, PNG, optional AVIF, or Auto best-size search using verified Visual (SSIM/PSNR) or pixel-exact Lossless checks, plus manual WebP quality, Editorial Seal marks, dry runs, and ZIP export.',
    highlights: ['Auto WebP/JPG/PNG/AVIF', 'Editorial Seal & ZIP export'],
    architectureNote:
      'Runs processor.py, encoder.py, optimizer.py, search.py, codecs/ (WebP/JPEG/PNG/optional AVIF; JXL CLI omitted in browser), and pure-NumPy quality.py in a dedicated Pyodide worker (lazy-loading NumPy for non-legacy modes), cleaning temporary MemFS files in finally blocks and packing multi-file outputs into a STORE ZIP.',
    previewImage: null,
    repo: 'cassieorcasey/chop',
    branch: 'main',
    version: 'Slice 2.0-beta.1',
    language: 'Python 3.10+',
    format: 'CLI + Web Tool',
    demoUrl: null,
    install: {
      windows: [
        'git clone https://github.com/cassieorcasey/chop.git',
        'cd chop',
        'python -m pip install -r requirements.txt -r requirements-quality.txt',
        'python main.py -i ./sample -o ./output --mode visual --effort balanced --dry-run',
        'python main.py -i ./sample -o ./output --mode lossless --effort balanced',
      ].join('\n'),
      unix: [
        'git clone https://github.com/cassieorcasey/chop.git',
        'cd chop',
        'python3 -m pip install -r requirements.txt -r requirements-quality.txt',
        'python3 main.py -i ./sample -o ./output --mode visual --effort balanced --dry-run',
        'python3 main.py -i ./sample -o ./output --mode lossless --effort balanced',
      ].join('\n'),
    },
  },
  {
    id: 'sift',
    name: 'Sift',
    pillar: 'system',
    featuredInHero: false,
    featured: false,
    tagline: 'Save a public TikTok video, photo post, or audio.',
    year: '2026',
    domain: 'Media Tool',
    outcomeTitle: 'Preview, pick photos, save, and track public TikTok posts.',
    summary:
      'Validates video, photo, and short TikTok links, previews metadata and slideshow galleries, compares and ranks watermark-free MP4 candidates (Source Fidelity + manual comparison with AV timing and resumable Range/ETag transfers), detects duplicates with SHA-256 and album fingerprints, and saves MP4, photos, or MP3 with local history metadata.',
    highlights: ['Source Fidelity & Compare', 'Resumable MP4 & SHA-256'],
    architectureNote:
      'Link validation, response parsing, selection rules, candidate planning, preview fields, and naming run in Python inside a dedicated Pyodide worker; network calls, Range/ETag resume, pure MP4 container/timeline/AV inspection, photo verification, SHA-256 hashing, ZIP packing, and history metadata (`tools.sift.history`) run in the page with a 500 MB cap.',
    previewImage: null,
    repo: 'cassieorcasey/sift',
    branch: 'main',
    version: 'Basalt 1.5.0',
    language: 'Python 3.11+',
    format: 'CLI + Web Tool',
    demoUrl: null,
    install: {
      windows: [
        'git clone https://github.com/cassieorcasey/sift.git',
        'cd sift',
        'python -m venv .venv',
        '.\\.venv\\Scripts\\python -m pip install ".[audio]"',
        '.\\.venv\\Scripts\\sift --web',
      ].join('\n'),
      unix: [
        'git clone https://github.com/cassieorcasey/sift.git',
        'cd sift',
        'python3 -m venv .venv',
        '.venv/bin/python -m pip install ".[audio]"',
        '.venv/bin/sift --web',
      ].join('\n'),
    },
  },
];

export const featuredProjects: readonly Project[] = projects.filter((p) => p.featured);
export const otherProjects: readonly Project[] = projects.filter((p) => !p.featured);
export const heroProjects: readonly Project[] = projects.filter((p) => p.featuredInHero).slice(0, HERO_FEATURED_LIMIT);

export function filterProjectsByPillar(list: readonly Project[], pillar: PillarId | 'all'): Project[] {
  if (pillar === 'all') return [...list];
  return list.filter((p) => p.pillar === pillar);
}

export function searchProjects(list: readonly Project[], q: string): Project[] {
  const t = q.trim().toLowerCase();
  if (!t) return [...list];
  return list.filter((p) => `${p.name} ${p.tagline} ${p.domain} ${p.pillar} ${p.highlights.join(' ')}`.toLowerCase().includes(t));
}

export const repoUrl = (p: Project) => `https://github.com/${p.repo}`;
export const zipUrl = (p: Project) => `https://github.com/${p.repo}/archive/refs/heads/${p.branch}.zip`;
export const readmeUrl = (p: Project) => `https://raw.githubusercontent.com/${p.repo}/${p.branch}/README.md`;
