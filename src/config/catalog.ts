export type FolderId = 'models' | 'math' | 'notes' | 'utilities';
export type WorkspaceFolderId = 'projects' | 'tools' | 'models';
export type CatalogTag = 'All' | 'Models' | 'Math' | 'Systems' | 'Security';
export type CatalogProjectId = 'localkey' | 'ideavault' | 'vertex' | 'calculator' | 'chop' | 'sift';

export interface PresetDef {
  id: string;
  label: string;
  params: Record<string, number | string | boolean>;
}

export interface ProjectItem {
  id: CatalogProjectId;
  indexNum: string;
  title: string;
  tagline: string;
  summary: string;
  architecture: string;
  runtime: string;
  tags: readonly Exclude<CatalogTag, 'All'>[];
  folder: FolderId;
  workspaceFolder: WorkspaceFolderId;
  hasLabTool: boolean;
  defaultPresetId?: string;
  presets?: readonly PresetDef[];
  noteSlug?: string;
  repoUrl?: string;
  featuredInStage?: boolean;
  stageChapter?: string;
  stageHook?: string;
  stageMarginalia?: string;
  codeLanguage?: string;
  codeSnippet?: string;
  notesInsight?: string;
}

export interface FolderDef {
  id: FolderId;
  workspaceFolder: WorkspaceFolderId;
  label: string;
  description: string;
}

export interface NoteSection {
  heading: string;
  paragraphs: readonly string[];
  formula?: string;
}

export interface CatalogNote {
  slug: string;
  title: string;
  subtitle: string;
  date: string;
  readTime: string;
  projectId: CatalogProjectId;
  presetId?: string;
  tags: readonly Exclude<CatalogTag, 'All'>[];
  sections: readonly NoteSection[];
}

export interface CurrentlyBuildingItem {
  id: string;
  title: string;
  status: string;
  projectId: CatalogProjectId;
  presetId?: string;
}

export const CATALOG_TAGS: readonly CatalogTag[] = ['All', 'Models', 'Math', 'Systems', 'Security'];

export const CATALOG_FOLDERS: readonly FolderDef[] = [
  {
    id: 'models',
    workspaceFolder: 'models',
    label: 'Models',
    description: 'Dynamic pricing & stochastic overbooking simulations.',
  },
  {
    id: 'math',
    workspaceFolder: 'tools',
    label: 'Math',
    description: 'Zero-eval scientific expression parser & step evaluator.',
  },
  {
    id: 'notes',
    workspaceFolder: 'tools',
    label: 'Notes',
    description: 'Local-first thought capture, Markdown export & mind maps.',
  },
  {
    id: 'utilities',
    workspaceFolder: 'tools',
    label: 'Utilities',
    description: 'Offline password auditing and batch WebP image processing.',
  },
];

export const CURRENTLY_BUILDING: readonly CurrentlyBuildingItem[] = [
  {
    id: 'build-vertex',
    title: 'Vertex · Vector 0.1.0',
    status: 'Quadratic overbooking risk frontier',
    projectId: 'vertex',
    presetId: 'base-optimal',
  },
  {
    id: 'build-ideavault',
    title: 'IdeaVault · Neuron 1.5',
    status: 'Voice structure & experimental local transcription',
    projectId: 'ideavault',
    presetId: 'research',
  },
];

export const CATALOG_PROJECTS: readonly ProjectItem[] = [
  {
    id: 'vertex',
    indexNum: '01',
    title: 'Vertex',
    tagline: 'Dynamic pricing and stochastic overbooking capacity simulator.',
    summary:
      'Models ticket revenue against quadratic overflow penalties under uncertain passenger show-up rates. Searches feasible (price, quota) pairs that keep bump probability under a 5% risk cap.',
    architecture: 'Direct binomial distribution + Monte Carlo cross-check with chunked optimization jobs.',
    runtime: 'TypeScript Simulation Engine',
    tags: ['Models', 'Math'],
    folder: 'models',
    workspaceFolder: 'models',
    hasLabTool: true,
    defaultPresetId: 'base-optimal',
    presets: [
      {
        id: 'base-optimal',
        label: 'Base 88% · Optimal',
        params: { price: 107, quota: 112, mode: 'base' },
      },
      {
        id: 'stress-peak',
        label: 'Stress 93% · Peak',
        params: { price: 118, quota: 108, mode: 'stress' },
      },
      {
        id: 'conservative',
        label: 'Zero Overbook',
        params: { price: 112, quota: 100, mode: 'base' },
      },
    ],
    noteSlug: 'quadratic-overbooking-risk',
    repoUrl: 'https://github.com/cassieorcasey/vertex',
    featuredInStage: true,
    stageChapter: 'Ch. 01',
    stageHook: 'Move price and sales quota to see where profit bends and bump risk crosses 5%.',
    stageMarginalia: 'Fig. 1. Profit drops sharply once expected overflow incurs quadratic bump penalties past 100 seats.',
    codeLanguage: 'ts',
    codeSnippet: `// Core expected profit with quadratic overflow penalty
const sold = Math.min(quota, Math.max(0, 200 - price));
const mu = sold * showUpRate;
const sigma = Math.sqrt(Math.max(sold * showUpRate * (1 - showUpRate), 0.25));
const z = (capacity + 0.5 - mu) / sigma;
const overflowProb = 1 - normalCdf(z);
const expectedOverflow = sigma * phi(z) + (mu - capacity) * overflowProb;
const penalty = expectedOverflow * 150 + expectedOverflow ** 2 * 25;
const profit = sold * (price - 20) - 3000 - penalty;`,
    notesInsight:
      'Overbooking raises load factor when passengers no-show, but bump costs are convex: a 2-seat overflow costs far more than twice a 1-seat overflow. Constraining P(showUps > capacity) <= 0.05 prevents tail-risk blowups during stress scenarios.',
  },
  {
    id: 'localkey',
    indexNum: '02',
    title: 'LocalKey',
    tagline: 'Offline password and EFF passphrase generator with exact entropy planning.',
    summary:
      'Runs Chipper 1.1 inside a dedicated Pyodide Web Worker, counting constrained random passwords exactly with per-class quotas and uniform rank sampling, plus EFF passphrases, before issuing a secret on demand.',
    architecture: 'Bundled Chipper 1.1 Python core (constraints DP + EFF wordlist) in an isolated Pyodide Web Worker.',
    runtime: 'Python / Pyodide Worker',
    tags: ['Security', 'Systems'],
    folder: 'utilities',
    workspaceFolder: 'tools',
    hasLabTool: true,
    defaultPresetId: 'strong-16',
    presets: [
      {
        id: 'strong-16',
        label: '16 chars · Full mix',
        params: { length: 16, upper: true, lower: true, digits: true, symbols: true },
      },
      {
        id: 'passphrase-24',
        label: '24 chars · High entropy',
        params: { length: 24, upper: true, lower: true, digits: true, symbols: false },
      },
      {
        id: 'compact-12',
        label: '12 chars · Alphanumeric',
        params: { length: 12, upper: true, lower: true, digits: true, symbols: false },
      },
    ],
    noteSlug: 'offline-password-entropy',
    repoUrl: 'https://github.com/cassieorcasey/localkey',
    featuredInStage: true,
    stageChapter: 'Ch. 02',
    stageHook: 'Adjust length and character classes. Entropy and pattern checks update immediately.',
    stageMarginalia: 'Checks run strictly inside this browser tab with zero external API calls.',
    codeLanguage: 'python',
    codeSnippet: `# Exact pool entropy & adjacent-duplicate rejection
pool_size = sum(len(alphabet) for alphabet in active_sets)
entropy_bits = round(length * math.log2(max(pool_size, 2)))
has_repeat = any(a == b for a, b in zip(password, password[1:]))
is_strong = entropy_bits >= 88 and length >= 16 and not has_repeat`,
    notesInsight:
      'Entropy grows linearly with length (L * log2(N)) but only logarithmically with alphabet size. Adding 4 characters beats adding obscure symbols every time, while chi-square sampling confirms uniform character selection.',
  },
  {
    id: 'ideavault',
    indexNum: '03',
    title: 'IdeaVault',
    tagline: 'Local-first thought capture that turns raw fragments into Markdown and mind maps.',
    summary:
      'Captures quick typed notes or browser dictation into localStorage immediately, then uses an off-thread Python engine to organize tagged fragments into clean Markdown documents and branchable mind maps.',
    architecture: 'Vault-first write persistence + Pyodide Web Worker for Markdown parsing and graph generation.',
    runtime: 'Python / Pyodide Worker',
    tags: ['Systems'],
    folder: 'notes',
    workspaceFolder: 'tools',
    hasLabTool: true,
    defaultPresetId: 'research',
    presets: [
      {
        id: 'research',
        label: 'Research Notes',
        params: { preset: 'research' },
      },
      {
        id: 'study',
        label: 'Study Outline',
        params: { preset: 'study' },
      },
      {
        id: 'decision',
        label: 'Decision Log',
        params: { preset: 'decision' },
      },
    ],
    noteSlug: 'local-first-note-graphs',
    repoUrl: 'https://github.com/cassieorcasey/ideavault',
    featuredInStage: true,
    stageChapter: 'Ch. 03',
    stageHook: 'Pick a topic preset or capture a line to see how rough fragments connect.',
    stageMarginalia: 'Built for low-friction drafts before promoting them into structured Markdown.',
    codeLanguage: 'ts',
    codeSnippet: `// Write vault first, then clear inbox so partial failures never lose data
export function persistConversion(store: Storage, nextVault: Note[], nextInbox: Idea[]) {
  writeKey(store, VAULT_KEY, nextVault);
  writeKey(store, INBOX_KEY, nextInbox);
}`,
    notesInsight:
      'Most note apps fail during capture because they force hierarchy too early. Separating a zero-latency inbox from an explicit Markdown conversion step keeps capture fast while guaranteeing zero data loss on write.',
  },
  {
    id: 'calculator',
    indexNum: '04',
    title: 'Calculator',
    tagline: 'Scientific expression evaluator with its own Python parser and zero eval().',
    summary:
      'Tokenizes and evaluates implicit multiplication, trigonometric angle modes (Deg/Rad), and scientific functions step-by-step in Python without ever calling eval().',
    architecture: 'Custom recursive-descent parser in Pyodide Worker with stale-request cancellation.',
    runtime: 'Python / Pyodide Worker',
    tags: ['Math', 'Systems'],
    folder: 'math',
    workspaceFolder: 'tools',
    hasLabTool: true,
    defaultPresetId: 'trig-deg',
    presets: [
      {
        id: 'trig-deg',
        label: 'Trig · Degrees',
        params: { expr: '2sin(30) + cos(60)', angle: 'deg' },
      },
      {
        id: 'euler-rad',
        label: 'Calculus · Radians',
        params: { expr: 'ln(e^3) + sin(pi/2)', angle: 'rad' },
      },
    ],
    noteSlug: 'zero-eval-expression-parser',
    repoUrl: 'https://github.com/cassieorcasey/calculator',
    featuredInStage: false,
  },
  {
    id: 'chop',
    indexNum: '05',
    title: 'Chop',
    tagline: 'Adaptive WebP compression, batch resize, and editorial marks inside the browser.',
    summary:
      'Compresses JPG, PNG, BMP, and WebP batches using verified Visual (SSIM/PSNR) or pixel-exact Lossless search, manual quality, EXIF handling, collision checks, and STORE ZIP export.',
    architecture: 'Isolated Pillow + lazy NumPy Pyodide Worker with MemFS cleanup and Transferable ArrayBuffer outputs.',
    runtime: 'Python / Pillow Worker',
    tags: ['Systems'],
    folder: 'utilities',
    workspaceFolder: 'tools',
    hasLabTool: true,
    defaultPresetId: 'web-editorial',
    presets: [
      {
        id: 'web-editorial',
        label: 'Web 1600px · Q84',
        params: { width: 1600, quality: 84 },
      },
    ],
    repoUrl: 'https://github.com/cassieorcasey/chop',
    featuredInStage: false,
  },
  {
    id: 'sift',
    indexNum: '06',
    title: 'Sift',
    tagline: 'Save a public TikTok video, photo post, or MP3 inside the browser.',
    summary:
      'Validates video, photo, and short TikTok links in Python, fetches from TikWM with polite retries, and saves MP4, verified photo albums (image or ZIP with optional audio), or original MP3 sound.',
    architecture: 'Pyodide Worker for link rules and parsing; page-side fetch with rate limiting, image verification, ZIP packing, and a 500 MB cap.',
    runtime: 'Python Worker + fetch',
    tags: ['Systems'],
    folder: 'utilities',
    workspaceFolder: 'tools',
    hasLabTool: true,
    repoUrl: 'https://github.com/cassieorcasey/sift',
    featuredInStage: false,
  },
];

export const CATALOG_NOTES: readonly CatalogNote[] = [
  {
    slug: 'quadratic-overbooking-risk',
    title: 'Why Overbooking Risk Is Asymmetric',
    subtitle: 'Balancing seat utilization against convex bump penalties under uncertain show-up rates.',
    date: '2026',
    readTime: '3 min read',
    projectId: 'vertex',
    presetId: 'base-optimal',
    tags: ['Models', 'Math'],
    sections: [
      {
        heading: 'The Core Trade-off',
        paragraphs: [
          'When selling fixed-capacity seats with a non-zero no-show rate, stopping sales at physical capacity leaves expected seats empty. Selling slightly above capacity recovers lost revenue, but every passenger who shows up past the seat limit triggers a bump penalty.',
          'In Vertex, demand responds linearly to ticket price while show-ups follow a binomial distribution. Even small shifts in the show-up probability (for example, 88% baseline moving to a 93% holiday stress regime) rapidly push tail overflow risk past acceptable bounds.',
        ],
        formula: 'E[Profit] = Q_sold · (p - c) - F - (150 · E[O] + 25 · E[O]^2)',
      },
      {
        heading: 'Risk-Constrained Frontier',
        paragraphs: [
          'Instead of maximizing unconstrained expected profit, Vertex enforces a hard 5% overflow probability limit. Decisions that look profitable on average but violate the 5% bump cap are marked infeasible on the price curve.',
          'You can inspect the full Monte Carlo cross-check and two-stage solver directly in the Lab workspace using the preset below.',
        ],
      },
    ],
  },
  {
    slug: 'offline-password-entropy',
    title: 'Length Beats Complexity in Password Entropy',
    subtitle: 'Measuring real bit strength locally without trusting third-party password APIs.',
    date: '2026',
    readTime: '2 min read',
    projectId: 'localkey',
    presetId: 'strong-16',
    tags: ['Security', 'Math'],
    sections: [
      {
        heading: 'Linear vs. Logarithmic Growth',
        paragraphs: [
          'Password search space scales as N^L, where N is the active character pool and L is password length. Taking log2 gives L · log2(N) bits of entropy.',
          'Doubling the symbol pool adds only 1 bit per character, whereas adding 4 extra characters to a mixed alphabet adds over 25 bits immediately.',
        ],
        formula: 'H = L · log2(|Alphabet|)',
      },
      {
        heading: 'Offline Verification',
        paragraphs: [
          'LocalKey runs its Python generator and validator inside a dedicated Web Worker using Pyodide. No generated credential ever leaves browser memory or touches a network socket.',
        ],
      },
    ],
  },
  {
    slug: 'local-first-note-graphs',
    title: 'Separating Capture From Structure',
    subtitle: 'A vault-first write pattern for turning rough notes into Markdown and mind maps.',
    date: '2026',
    readTime: '2 min read',
    projectId: 'ideavault',
    presetId: 'research',
    tags: ['Systems'],
    sections: [
      {
        heading: 'Zero-Latency Inbox',
        paragraphs: [
          'Most thinking tools slow down capture by asking for folders, tags, and templates upfront. IdeaVault keeps an instant localStorage inbox so ideas are saved immediately, without waiting for Python to initialize.',
          'When you convert drafts into structured Markdown notes, the vault is written before the inbox is cleared, ensuring a partial failure can never drop an idea.',
        ],
      },
    ],
  },
  {
    slug: 'zero-eval-expression-parser',
    title: 'Building a Scientific Parser Without eval()',
    subtitle: 'Explicit tokenization, implicit multiplication, and stale-request cancellation in a Web Worker.',
    date: '2026',
    readTime: '2 min read',
    projectId: 'calculator',
    presetId: 'trig-deg',
    tags: ['Math', 'Systems'],
    sections: [
      {
        heading: 'Why Skip eval()',
        paragraphs: [
          'Mathematical notation like 2sin(30) or 3pi/2 is natural for humans but invalid in raw Python syntax. Writing an explicit tokenizer and recursive-descent parser supports implicit multiplication safely while returning structured error codes.',
        ],
      },
    ],
  },
];

export const STAGE_PROJECTS: readonly ProjectItem[] = CATALOG_PROJECTS.filter((p) => p.featuredInStage);

export function getProjectById(id: string): ProjectItem | undefined {
  return CATALOG_PROJECTS.find((p) => p.id === id);
}

export function getPresetById(projectId: string, presetId?: string): PresetDef | undefined {
  const project = getProjectById(projectId);
  if (!project?.presets?.length) return undefined;
  if (!presetId) return project.presets.find((p) => p.id === project.defaultPresetId) ?? project.presets[0];
  return project.presets.find((p) => p.id === presetId);
}

export function getNoteBySlug(slug: string): CatalogNote | undefined {
  return CATALOG_NOTES.find((n) => n.slug === slug);
}

export function filterCatalogByTag(tag: CatalogTag): readonly ProjectItem[] {
  if (tag === 'All') return CATALOG_PROJECTS;
  return CATALOG_PROJECTS.filter((p) => p.tags.includes(tag));
}

export function searchCatalog(query: string): readonly ProjectItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return CATALOG_PROJECTS;
  return CATALOG_PROJECTS.filter((p) =>
    `${p.indexNum} ${p.title} ${p.tagline} ${p.summary} ${p.tags.join(' ')} ${p.runtime}`.toLowerCase().includes(q),
  );
}
