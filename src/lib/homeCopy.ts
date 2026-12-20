import type { CatalogProjectId, CatalogTag } from '../config/catalog';

export type HomeLang = 'en' | 'id';
export type IntroPromptId = 'story' | 'local' | 'building';
export type StageToolId = 'vertex' | 'localkey' | 'ideavault';
export type StageViewTab = 'model' | 'code' | 'notes';

export interface IntroPromptItem {
  id: IntroPromptId;
  tabLabel: string;
  question: string;
  answer: string;
}

export interface CurrentlyTinkeringItem {
  id: string;
  title: string;
  note: string;
  projectId: CatalogProjectId;
  presetId?: string;
}

export interface HomeCopyBundle {
  langToggleLabel: string;
  nav: {
    read: string;
    play: string;
  };
  hero: {
    greetingPrefix: string;
    name: string;
    role: string;
    headline: string;
    lead: string;
    primaryCta: string;
    secondaryCta: string;
    aboutCta: string;
    introCardKicker: string;
    introCardHint: string;
    introPrompts: readonly IntroPromptItem[];
    tinkeringLabel: string;
    tinkeringItems: readonly CurrentlyTinkeringItem[];
    moreAboutCta: string;
  };
  stage: {
    eyebrow: string;
    inviteLead: string;
    tablistLabel: string;
    viewTabs: Record<StageViewTab, string>;
    presetLabel: string;
    openInLab: string;
    copy: string;
    copied: string;
    readFullNote: string;
    runtimeLabel: string;
    architectureLabel: string;
    tools: Record<
      StageToolId,
      {
        chapter: string;
        label: string;
        hook: string;
        marginalia: string;
      }
    >;
  };
  vertex: {
    sellUpTo: string;
    seatsAt: string;
    expectedProfitIs: string;
    withA: string;
    bumpRisk: string;
    showUpRate: string;
    baseLabel: string;
    stressLabel: string;
    ticketPrice: string;
    salesQuota: string;
    seatsUnit: string;
    profitAndRisk: string;
    withinLimit: string;
    aboveLimit: string;
    profitKpi: string;
    expectedFillKpi: string;
    bumpRiskKpi: string;
    priceAxis: string;
  };
  localkey: {
    generateA: string;
    charPassword: string;
    estimatedStrength: string;
    refresh: string;
    length: string;
    charsUnit: string;
    characterSets: string;
    auditTitle: string;
    strengthLabels: readonly [string, string, string, string];
    checks: {
      len: string;
      mix: string;
      seq: string;
      loc: string;
    };
  };
  ideavault: {
    quickCapture: string;
    pickHint: string;
    placeholder: string;
    add: string;
    connectedNotes: string;
    linkedSuffix: string;
    presets: readonly {
      id: string;
      label: string;
      root: string;
      nodes: readonly string[];
    }[];
  };
  contents: {
    heading: string;
    filterLabel: string;
    tags: Record<CatalogTag, string>;
    dossierCta: string;
    projectTaglines: Record<CatalogProjectId, string>;
  };
  about: {
    subtitle: string;
    greeting: string;
    story: string;
    interestsTitle: string;
    interests: readonly string[];
    craftTitle: string;
    craftRows: readonly { label: string; value: string }[];
    stageToolsTitle: string;
    openLab: string;
    copyEmail: string;
    copiedEmail: string;
    github: string;
  };
  projectDossier: {
    architectureTitle: string;
    runtimeLabel: string;
    designLabel: string;
    presetsTitle: string;
    openInLab: string;
    readNote: string;
    source: string;
  };
  noteArticle: {
    backToIndex: string;
    companionKicker: string;
    presetPrefix: string;
    openInLab: string;
  };
  footer: {
    lead: string;
    note: string;
    quickJump: string;
    copyEmail: string;
    copiedEmail: string;
    github: string;
    openLab: string;
  };
}

export const HOME_COPY: Record<HomeLang, HomeCopyBundle> = {
  en: {
    langToggleLabel: 'Switch Home language',
    nav: {
      read: 'Read',
      play: 'Play',
    },
    hero: {
      greetingPrefix: 'Hi, I’m',
      name: 'Cassandra Su Karpathy',
      role: 'Applied science student',
      headline: 'Study notes I turned into small tools.',
      lead: 'I study applied science. Whenever a formula or idea from class makes more sense by poking at it, I build a small browser app around it. Everything runs offline on your device, with no accounts or servers.',
      primaryCta: 'Try a tool',
      secondaryCta: 'Open Lab',
      aboutCta: 'About me',
      introCardKicker: 'Quick hello',
      introCardHint: 'Pick a question',
      introPrompts: [
        {
          id: 'story',
          tabLabel: 'Why notes?',
          question: 'Why turn class notes into apps?',
          answer:
            'Reading probability or linear algebra on paper only gets me halfway there. Moving a slider and watching the numbers break makes the idea click much faster, so I keep turning my notes into little tools.',
        },
        {
          id: 'local',
          tabLabel: 'Why offline?',
          question: 'Why run everything inside this tab?',
          answer:
            'No login walls, no tracking, and nothing waiting on a backend. TypeScript handles the live math models while Python runs inside browser workers, so your notes and passwords never leave your device.',
        },
        {
          id: 'building',
          tabLabel: 'Right now',
          question: 'What am I working on lately?',
          answer:
            'Mostly tuning the 5% bump risk limit in Vertex and making IdeaVault turn rough voice drafts into clean Markdown notes. You can try either one right below.',
        },
      ],
      tinkeringLabel: 'On my desk lately',
      tinkeringItems: [
        {
          id: 'build-vertex',
          title: 'Vertex',
          note: 'Checking how far airline overbooking math can stretch before bump risk spikes.',
          projectId: 'vertex',
          presetId: 'base-optimal',
        },
        {
          id: 'build-ideavault',
          title: 'IdeaVault',
          note: 'Turning rough typed or spoken notes into tidy Markdown and mind maps.',
          projectId: 'ideavault',
          presetId: 'research',
        },
      ],
      moreAboutCta: 'Read more about me',
    },
    stage: {
      eyebrow: 'Interactive Notebook',
      inviteLead: 'Pick a chapter below. Drag any dashed number or flip the switches to watch the math respond live.',
      tablistLabel: 'Choose a tool to test',
      viewTabs: {
        model: 'Model',
        code: 'Code',
        notes: 'Notes',
      },
      presetLabel: 'Preset',
      openInLab: 'Open in Lab',
      copy: 'Copy',
      copied: 'Copied',
      readFullNote: 'Read full note →',
      runtimeLabel: 'Runtime',
      architectureLabel: 'Architecture',
      tools: {
        vertex: {
          chapter: 'Ch. 01',
          label: 'Vertex',
          hook: 'Move price and sales quota to see where profit bends and bump risk crosses 5%.',
          marginalia: 'Fig. 1. Profit drops sharply once expected overflow hits quadratic bump penalties past 100 seats.',
        },
        localkey: {
          chapter: 'Ch. 02',
          label: 'LocalKey',
          hook: 'Adjust length and character sets. Entropy and pattern checks update right away.',
          marginalia: 'Checks run strictly inside this browser tab with no external API calls.',
        },
        ideavault: {
          chapter: 'Ch. 03',
          label: 'IdeaVault',
          hook: 'Pick a topic preset or add a quick line to see how rough fragments link together.',
          marginalia: 'Made for quick drafts before organizing them into tidy Markdown.',
        },
      },
    },
    vertex: {
      sellUpTo: 'Sell up to',
      seatsAt: 'seats at',
      expectedProfitIs: 'Expected profit is',
      withA: 'with a',
      bumpRisk: 'bump risk.',
      showUpRate: 'Attendance rate',
      baseLabel: 'Base 88%',
      stressLabel: 'Stress 93%',
      ticketPrice: 'Ticket price',
      salesQuota: 'Sales quota',
      seatsUnit: 'seats',
      profitAndRisk: 'Profit & bump risk',
      withinLimit: 'Within 5% limit',
      aboveLimit: 'Above 5% limit',
      profitKpi: 'Profit',
      expectedFillKpi: 'Expected fill',
      bumpRiskKpi: 'Bump risk',
      priceAxis: 'Price',
    },
    localkey: {
      generateA: 'Make a password with',
      charPassword: 'characters using the sets below. Estimated strength:',
      estimatedStrength: 'Estimated strength:',
      refresh: 'Refresh',
      length: 'Length',
      charsUnit: 'chars',
      characterSets: 'Character sets',
      auditTitle: 'Pattern & entropy check',
      strengthLabels: ['Weak', 'Fair', 'Good', 'Strong'],
      checks: {
        len: 'Length at least 16 characters',
        mix: '3+ character classes enabled',
        seq: 'No adjacent duplicate characters',
        loc: 'Validated strictly on this device',
      },
    },
    ideavault: {
      quickCapture: 'Quick capture',
      pickHint: 'Pick a topic or add a line',
      placeholder: 'Write a quick note and press Enter…',
      add: 'Add',
      connectedNotes: 'Connected notes',
      linkedSuffix: 'linked',
      presets: [
        {
          id: 'research',
          label: 'Research Notes',
          root: 'Applied Math Notes',
          nodes: ['Define core assumptions', 'Run local check', 'Export clean Markdown'],
        },
        {
          id: 'study',
          label: 'Study Outline',
          root: 'Linear Algebra Review',
          nodes: ['Eigenvalues intuition', 'Matrix decomposition', 'Practice sheet'],
        },
        {
          id: 'decision',
          label: 'Decision Log',
          root: 'Tooling Tradeoffs',
          nodes: ['Keep no backend', 'Run Python in Worker', 'Store drafts offline'],
        },
      ],
    },
    contents: {
      heading: 'Contents',
      filterLabel: 'Filter projects by tag',
      tags: {
        All: 'All',
        Models: 'Models',
        Math: 'Math',
        Systems: 'Systems',
        Security: 'Security',
      },
      dossierCta: 'Dossier',
      projectTaglines: {
        vertex: 'Dynamic pricing and stochastic overbooking capacity simulator.',
        localkey: 'Offline password generator and entropy checker that rejects weak patterns.',
        ideavault: 'Offline thought capture that turns rough fragments into Markdown and mind maps.',
        calculator: 'Scientific expression evaluator with its own Python parser and no eval().',
        chop: 'Resize images in batches, add editorial marks, and export WebP inside the browser.',
        sift: 'Save a public TikTok video, photo post, or MP3 inside the browser.',
      },
    },
    about: {
      subtitle: 'Applied science student',
      greeting: 'Hi, I’m Cassandra.',
      story:
        'I study applied science and learn fastest when I can build something small and poke at it. Whenever a note on probability, optimization, or parsing feels too useful to leave static, I turn it into an offline browser tool with no accounts and no backend.',
      interestsTitle: 'Topics I spend time on',
      interests: ['Statistical Modeling', 'Decision Modeling', 'Pricing & Risk', 'Optimization', 'Offline Tools'],
      craftTitle: 'How I build',
      craftRows: [
        { label: 'Habit', value: 'Turn study notes into working apps' },
        { label: 'Runtime', value: 'Python in Web Workers + React' },
        { label: 'Rule', value: 'Offline in this tab, no backend' },
      ],
      stageToolsTitle: 'Jump straight into a tool',
      openLab: 'Open Lab',
      copyEmail: 'Copy email',
      copiedEmail: 'Copied email',
      github: 'GitHub',
    },
    projectDossier: {
      architectureTitle: 'Architecture & Runtime',
      runtimeLabel: 'Runtime',
      designLabel: 'Design',
      presetsTitle: 'Launch Presets in Lab',
      openInLab: 'Open in Lab',
      readNote: 'Read Note',
      source: 'Source',
    },
    noteArticle: {
      backToIndex: 'Back to Index',
      companionKicker: 'Interactive Companion',
      presetPrefix: 'Preset',
      openInLab: 'Open in Lab',
    },
    footer: {
      lead: 'Cassandra Su Karpathy. Study notes turned into small browser tools.',
      note: 'Set in Fraunces, Bricolage Grotesque, and JetBrains Mono. Runs locally on your device.',
      quickJump: 'Quick Jump',
      copyEmail: 'Copy email',
      copiedEmail: 'Email copied',
      github: 'GitHub',
      openLab: 'Open Lab',
    },
  },
  id: {
    langToggleLabel: 'Ubah bahasa Home',
    nav: {
      read: 'Baca',
      play: 'Main',
    },
    hero: {
      greetingPrefix: 'Halo, aku',
      name: 'Cassandra Su Karpathy',
      role: 'Mahasiswa applied science',
      headline: 'Catatan kuliah yang kubuat jadi alat kecil.',
      lead: 'Aku kuliah di bidang applied science. Kalau ada rumus atau konsep yang lebih enak dipahami sambil diutak atik, biasanya sekalian kubuatkan versi web kecilnya. Semuanya jalan offline di browser, tanpa akun dan tanpa server.',
      primaryCta: 'Coba alatnya',
      secondaryCta: 'Buka Lab',
      aboutCta: 'Tentang aku',
      introCardKicker: 'Sapaan singkat',
      introCardHint: 'Pilih pertanyaan',
      introPrompts: [
        {
          id: 'story',
          tabLabel: 'Kenapa catatan?',
          question: 'Kenapa catatan kuliah dibuat jadi aplikasi?',
          answer:
            'Buatku, baca rumus probabilitas atau aljabar linear di kertas saja sering belum cukup kebayang. Begitu bisa geser angkanya dan lihat hasilnya berubah, konsepnya jadi jauh lebih masuk akal.',
        },
        {
          id: 'local',
          tabLabel: 'Kenapa offline?',
          question: 'Kenapa semuanya jalan di tab ini saja?',
          answer:
            'Supaya tidak perlu login, tidak ada pelacakan, dan tidak bergantung ke server. Model matematikanya jalan di TypeScript, lalu Python jalan lokal lewat worker browser, jadi catatan dan password tetap aman di perangkatmu.',
        },
        {
          id: 'building',
          tabLabel: 'Lagi dikerjakan',
          question: 'Lagi ngulik apa belakangan ini?',
          answer:
            'Lagi merapikan batas risiko 5% di Vertex dan bikin IdeaVault makin enak dipakai untuk mengubah draf suara jadi catatan Markdown. Kamu bisa langsung coba keduanya di bawah.',
        },
      ],
      tinkeringLabel: 'Lagi di meja kerjaku',
      tinkeringItems: [
        {
          id: 'build-vertex',
          title: 'Vertex',
          note: 'Menguji batas matematika overbooking tiket sebelum risiko penumpang ditolak melonjak.',
          projectId: 'vertex',
          presetId: 'base-optimal',
        },
        {
          id: 'build-ideavault',
          title: 'IdeaVault',
          note: 'Mengubah potongan ide ketikan atau suara jadi catatan Markdown dan peta pikiran.',
          projectId: 'ideavault',
          presetId: 'research',
        },
      ],
      moreAboutCta: 'Kenal lebih dekat',
    },
    stage: {
      eyebrow: 'Buku Catatan Interaktif',
      inviteLead: 'Pilih satu bab di bawah. Seret angka bergaris putus atau ubah tombolnya untuk melihat modelnya bereaksi.',
      tablistLabel: 'Pilih alat untuk dicoba',
      viewTabs: {
        model: 'Model',
        code: 'Kode',
        notes: 'Catatan',
      },
      presetLabel: 'Preset',
      openInLab: 'Buka di Lab',
      copy: 'Salin',
      copied: 'Tersalin',
      readFullNote: 'Baca catatan lengkap →',
      runtimeLabel: 'Runtime',
      architectureLabel: 'Arsitektur',
      tools: {
        vertex: {
          chapter: 'Bab 01',
          label: 'Vertex',
          hook: 'Geser harga dan kuota penjualan untuk melihat di mana profit melengkung dan risiko bump melewati 5%.',
          marginalia: 'Gbr. 1. Profit turun tajam begitu kelebihan penumpang memicu penalti kuadratik di atas 100 kursi.',
        },
        localkey: {
          chapter: 'Bab 02',
          label: 'LocalKey',
          hook: 'Ubah panjang dan kelas karakter. Entropi dan pemeriksaan pola langsung diperbarui.',
          marginalia: 'Pemeriksaan berjalan sepenuhnya di dalam tab browser ini tanpa panggilan API luar.',
        },
        ideavault: {
          chapter: 'Bab 03',
          label: 'IdeaVault',
          hook: 'Pilih topik preset atau ketik satu baris catatan untuk melihat bagaimana potongan ide saling terhubung.',
          marginalia: 'Dirancang untuk draf cepat sebelum dirapikan menjadi dokumen Markdown.',
        },
      },
    },
    vertex: {
      sellUpTo: 'Jual hingga',
      seatsAt: 'kursi seharga',
      expectedProfitIs: 'Perkiraan profit adalah',
      withA: 'dengan risiko bump',
      bumpRisk: '',
      showUpRate: 'Tingkat hadir',
      baseLabel: 'Normal 88%',
      stressLabel: 'Padat 93%',
      ticketPrice: 'Harga tiket',
      salesQuota: 'Kuota jual',
      seatsUnit: 'kursi',
      profitAndRisk: 'Profit & risiko bump',
      withinLimit: 'Di bawah batas 5%',
      aboveLimit: 'Melewati batas 5%',
      profitKpi: 'Profit',
      expectedFillKpi: 'Terisi',
      bumpRiskKpi: 'Risiko bump',
      priceAxis: 'Harga',
    },
    localkey: {
      generateA: 'Buat password sepanjang',
      charPassword: 'karakter dengan pilihan di bawah. Perkiraan kekuatan:',
      estimatedStrength: 'Perkiraan kekuatan:',
      refresh: 'Acak lagi',
      length: 'Panjang',
      charsUnit: 'karakter',
      characterSets: 'Pilihan karakter',
      auditTitle: 'Cek pola & entropi',
      strengthLabels: ['Lemah', 'Cukup', 'Baik', 'Kuat'],
      checks: {
        len: 'Panjang minimal 16 karakter',
        mix: '3+ kelas karakter aktif',
        seq: 'Tidak ada huruf berurutan yang sama',
        loc: 'Divalidasi penuh di perangkat ini',
      },
    },
    ideavault: {
      quickCapture: 'Tangkap cepat',
      pickHint: 'Pilih topik atau tambah baris',
      placeholder: 'Tulis ide singkat lalu tekan Enter…',
      add: 'Tambah',
      connectedNotes: 'Catatan terhubung',
      linkedSuffix: 'terkait',
      presets: [
        {
          id: 'research',
          label: 'Catatan Riset',
          root: 'Catatan Matematika Terapan',
          nodes: ['Tetapkan asumsi inti', 'Jalankan cek lokal', 'Ekspor Markdown rapi'],
        },
        {
          id: 'study',
          label: 'Ringkasan Kuliah',
          root: 'Review Aljabar Linear',
          nodes: ['Intuisi nilai eigen', 'Dekomposisi matriks', 'Lembar latihan'],
        },
        {
          id: 'decision',
          label: 'Log Keputusan',
          root: 'Pertimbangan Alat',
          nodes: ['Tanpa backend', 'Python di Web Worker', 'Simpan draf offline'],
        },
      ],
    },
    contents: {
      heading: 'Daftar Isi',
      filterLabel: 'Saring proyek menurut tag',
      tags: {
        All: 'Semua',
        Models: 'Model',
        Math: 'Matematika',
        Systems: 'Sistem',
        Security: 'Keamanan',
      },
      dossierCta: 'Detail',
      projectTaglines: {
        vertex: 'Simulator dynamic pricing dan kapasitas overbooking stokastik.',
        localkey: 'Pembuat password offline dan auditor entropi yang menolak pola lemah.',
        ideavault: 'Catatan cepat offline yang mengubah potongan ide jadi Markdown dan peta pikiran.',
        calculator: 'Kalkulator ilmiah dengan parser Python sendiri tanpa eval().',
        chop: 'Ubah ukuran banyak gambar sekaligus, beri watermark, dan ekspor WebP di browser.',
        sift: 'Simpan video, foto, atau MP3 TikTok publik di browser.',
      },
    },
    about: {
      subtitle: 'Mahasiswa applied science',
      greeting: 'Halo, aku Cassandra.',
      story:
        'Aku belajar applied science dan paling cepat paham waktu langsung bikin alat kecil yang bisa diutak atik. Tiap kali catatan probabilitas, optimasi, atau parser terasa sayang kalau cuma diam di kertas, aku buat versi web offline yang jalan di browser tanpa akun dan tanpa backend.',
      interestsTitle: 'Topik yang sering kupelajari',
      interests: ['Pemodelan Statistik', 'Pemodelan Keputusan', 'Pricing & Risiko', 'Optimasi', 'Alat Offline'],
      craftTitle: 'Cara membangunnya',
      craftRows: [
        { label: 'Kebiasaan', value: 'Ubah catatan kuliah jadi aplikasi kecil' },
        { label: 'Mesin', value: 'Python di Web Worker + React' },
        { label: 'Prinsip', value: 'Offline di tab ini, tanpa backend' },
      ],
      stageToolsTitle: 'Langsung coba salah satu alat',
      openLab: 'Buka Lab',
      copyEmail: 'Salin email',
      copiedEmail: 'Email tersalin',
      github: 'GitHub',
    },
    projectDossier: {
      architectureTitle: 'Arsitektur & Runtime',
      runtimeLabel: 'Runtime',
      designLabel: 'Desain',
      presetsTitle: 'Buka Preset di Lab',
      openInLab: 'Buka di Lab',
      readNote: 'Baca Catatan',
      source: 'Kode Sumber',
    },
    noteArticle: {
      backToIndex: 'Kembali ke Daftar Isi',
      companionKicker: 'Alat Pendamping Interaktif',
      presetPrefix: 'Preset',
      openInLab: 'Buka di Lab',
    },
    footer: {
      lead: 'Cassandra Su Karpathy. Catatan kuliah yang dibuat jadi alat kecil di browser.',
      note: 'Ditata dengan Fraunces, Bricolage Grotesque, dan JetBrains Mono. Berjalan lokal di perangkatmu.',
      quickJump: 'Lompat Cepat',
      copyEmail: 'Salin email',
      copiedEmail: 'Email tersalin',
      github: 'GitHub',
      openLab: 'Buka Lab',
    },
  },
};

export function getHomeCopy(lang: HomeLang): HomeCopyBundle {
  return HOME_COPY[lang];
}

export function detectInitialHomeLang(navigatorLanguage?: string): HomeLang {
  if (!navigatorLanguage) return 'en';
  return navigatorLanguage.toLowerCase().startsWith('id') ? 'id' : 'en';
}
