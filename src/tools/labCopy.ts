import type { HomeLang } from '../lib/homeCopy';
import type { PillarId, ProjectId } from './projects';
import type { Runnable, SubfolderId, WorkspaceFolder } from './tools';

export interface ProjectCopyItem {
  tagline: string;
  summary: string;
  domain: string;
  format: string;
}

export interface LabCopy {
  folders: Record<WorkspaceFolder, string>;
  subfolders: Record<SubfolderId, { name: string; tagline: string }>;
  runnableTaglines: Record<Runnable['id'], string>;
  pillars: Record<PillarId, string>;
  projectItems: Record<ProjectId, ProjectCopyItem>;
  presetLabels: Record<string, string>;
  clock: {
    ariaLabel: string;
    eyebrow: string;
    switchZone: string;
    switchZoneSr: (zone: string) => string;
  };
  dock: {
    ariaLabel: string;
    restore: (label: string) => string;
  };
  zoneNav: {
    left: string;
    right: string;
  };
  folderModal: {
    backAria: string;
    backTitle: string;
    closeAria: (title: string) => string;
    closeTitle: string;
  };
  window: {
    loading: (name: string) => string;
    reset: string;
    minimize: (title: string) => string;
    minimizeTitle: string;
    close: (title: string) => string;
    closeTitle: string;
    presetAria: (title: string) => string;
  };
  projects: {
    windowTitle: string;
    searchLabel: string;
    searchPlaceholder: string;
    filterLabel: string;
    allCount: (count: number) => string;
    emptyQuery: (q: string) => string;
    emptyPillar: string;
    back: string;
    backAria: string;
    version: string;
    language: string;
    format: string;
    runHere: string;
    openNewTab: string;
    installTitle: string;
    readmeTitle: string;
    copy: string;
    copied: string;
    copyAria: string;
    downloadZip: string;
    viewOnGithub: string;
  };
}

export const LAB_COPY: Record<HomeLang, LabCopy> = {
  en: {
    folders: {
      projects: 'Projects',
      tools: 'Python Tools',
      models: 'Model Tools',
    },
    subfolders: {
      media: {
        name: 'Media Tools',
        tagline: 'Resize images, watermark them, and save TikTok clips.',
      },
    },
    runnableTaglines: {
      localkey: 'Generate passwords and passphrases offline.',
      calculator: 'Scientific calculator powered by Python.',
      ideavault: 'Jot ideas fast and turn them into Markdown.',
      chop: 'Adaptive WebP compression, resize, and watermarks.',
      sift: 'Save a public TikTok video, photo post, or audio.',
      vertex: 'Test ticket prices and overbooking risk.',
    },
    pillars: {
      focus: 'Focus',
      system: 'System',
      math: 'Math',
    },
    projectItems: {
      localkey: {
        tagline: 'Make strong passwords and EFF passphrases offline.',
        summary: 'Plans exact entropy and generates random passwords or EFF passphrases locally in your browser.',
        domain: 'Security',
        format: 'CLI & Web',
      },
      ideavault: {
        tagline: 'Capture quick ideas and turn them into Markdown.',
        summary: 'Write or dictate rough thoughts, save them locally, then turn them into clean Markdown notes and mind maps.',
        domain: 'Notes',
        format: 'CLI & Web',
      },
      calculator: {
        tagline: 'Scientific calculator with its own safe parser.',
        summary: 'Calculates math and trigonometry live as you type in Python, with Degree and Radian modes.',
        domain: 'Math',
        format: 'Library & Web',
      },
      chop: {
        tagline: 'Adaptive WebP compression, resize, and watermarks.',
        summary: 'Compresses JPG, PNG, BMP, and WebP locally with verified Visual, Lossless, or Manual quality modes, plus text or PNG watermarks.',
        domain: 'Images',
        format: 'CLI & Web',
      },
      sift: {
        tagline: 'Save a public TikTok video, photo post, or audio.',
        summary: 'Saves public TikTok videos (MP4), photo albums (image or ZIP with optional audio), or original MP3 sound directly in your browser.',
        domain: 'Media',
        format: 'CLI & Web',
      },
    },
    presetLabels: {
      'base-optimal': 'Normal 88% · Optimal',
      'stress-peak': 'High 93% · Peak',
      conservative: 'No Overbook',
      'strong-16': '16 chars · Full',
      'passphrase-24': '24 chars · Letters & digits',
      'compact-12': '12 chars · Simple',
      'trig-deg': 'Trig · Degrees',
      'euler-rad': 'Math · Radians',
    },
    clock: {
      ariaLabel: 'Clock',
      eyebrow: 'My time right now:',
      switchZone: 'Switch time zone',
      switchZoneSr: (zone) => `. Switch time zone, currently ${zone}`,
    },
    dock: {
      ariaLabel: 'App dock',
      restore: (label) => `Restore ${label}`,
    },
    zoneNav: {
      left: 'Slide left',
      right: 'Slide right',
    },
    folderModal: {
      backAria: 'Back to previous folder',
      backTitle: 'Back',
      closeAria: (title) => `Close ${title} folder`,
      closeTitle: 'Close',
    },
    window: {
      loading: (name) => `Loading ${name}…`,
      reset: 'Reset',
      minimize: (title) => `Minimize ${title}`,
      minimizeTitle: 'Minimize (Esc)',
      close: (title) => `Close ${title}`,
      closeTitle: 'Close',
      presetAria: (title) => `${title} preset`,
    },
    projects: {
      windowTitle: 'Projects',
      searchLabel: 'Search projects',
      searchPlaceholder: 'Search projects…',
      filterLabel: 'Filter projects',
      allCount: (count) => `All (${count})`,
      emptyQuery: (q) => `No project matches “${q}”.`,
      emptyPillar: 'No projects here yet.',
      back: 'Back',
      backAria: 'Back to project list',
      version: 'Version',
      language: 'Language',
      format: 'Format',
      runHere: 'Open tool',
      openNewTab: 'Open web demo',
      installTitle: 'Install locally',
      readmeTitle: 'README',
      copy: 'Copy',
      copied: 'Copied',
      copyAria: 'Copy command',
      downloadZip: 'Download ZIP',
      viewOnGithub: 'GitHub',
    },
  },
  id: {
    folders: {
      projects: 'Proyek',
      tools: 'Alat Python',
      models: 'Alat Model',
    },
    subfolders: {
      media: {
        name: 'Alat Media',
        tagline: 'Ubah ukuran gambar, beri tanda air, dan simpan klip TikTok.',
      },
    },
    runnableTaglines: {
      localkey: 'Buat kata sandi dan frasa sandi secara offline.',
      calculator: 'Kalkulator ilmiah berbasis Python.',
      ideavault: 'Catat ide cepat lalu ubah jadi Markdown.',
      chop: 'Kompresi WebP adaptif, ubah ukuran, dan tanda air.',
      sift: 'Simpan video, foto, atau audio TikTok publik.',
      vertex: 'Simulasi harga tiket dan risiko overbooking.',
    },
    pillars: {
      focus: 'Fokus',
      system: 'Sistem',
      math: 'Matematika',
    },
    projectItems: {
      localkey: {
        tagline: 'Buat kata sandi kuat dan frasa sandi EFF secara offline.',
        summary: 'Merencanakan entropi presisi dan membuat sandi acak atau frasa sandi EFF langsung di browser.',
        domain: 'Keamanan',
        format: 'CLI & Web',
      },
      ideavault: {
        tagline: 'Catat ide cepat lalu ubah jadi catatan Markdown.',
        summary: 'Tulis atau dikte ide mentah, simpan lokal di perangkat, lalu ubah jadi catatan Markdown dan peta pikiran.',
        domain: 'Catatan',
        format: 'CLI & Web',
      },
      calculator: {
        tagline: 'Kalkulator ilmiah dengan parser sendiri yang aman.',
        summary: 'Menghitung matematika dan trigonometri langsung saat mengetik di Python, dengan mode Derajat dan Radian.',
        domain: 'Matematika',
        format: 'Library & Web',
      },
      chop: {
        tagline: 'Kompresi WebP adaptif, ubah ukuran, dan tanda air.',
        summary: 'Mengompres JPG, PNG, BMP, dan WebP langsung di perangkat dengan mode Visual terverifikasi, Lossless, atau Manual, plus tanda air teks atau PNG.',
        domain: 'Gambar',
        format: 'CLI & Web',
      },
      sift: {
        tagline: 'Simpan video, foto, atau audio TikTok publik.',
        summary: 'Menyimpan video (MP4), album foto (gambar atau ZIP dengan audio opsional), atau suara asli (MP3) TikTok publik langsung dari browser.',
        domain: 'Media',
        format: 'CLI & Web',
      },
    },
    presetLabels: {
      'base-optimal': 'Normal 88% · Optimal',
      'stress-peak': 'Tinggi 93% · Ramai',
      conservative: 'Tanpa Overbook',
      'strong-16': '16 karakter · Lengkap',
      'passphrase-24': '24 karakter · Huruf & angka',
      'compact-12': '12 karakter · Ringkas',
      'trig-deg': 'Trig · Derajat',
      'euler-rad': 'Hitung · Radian',
    },
    clock: {
      ariaLabel: 'Jam',
      eyebrow: 'Waktuku sekarang:',
      switchZone: 'Ganti zona waktu',
      switchZoneSr: (zone) => `. Ganti zona waktu, sekarang ${zone}`,
    },
    dock: {
      ariaLabel: 'Dok aplikasi',
      restore: (label) => `Pulihkan ${label}`,
    },
    zoneNav: {
      left: 'Geser ke kiri',
      right: 'Geser ke kanan',
    },
    folderModal: {
      backAria: 'Kembali ke folder sebelumnya',
      backTitle: 'Kembali',
      closeAria: (title) => `Tutup folder ${title}`,
      closeTitle: 'Tutup',
    },
    window: {
      loading: (name) => `Memuat ${name}…`,
      reset: 'Atur ulang',
      minimize: (title) => `Kecilkan ${title}`,
      minimizeTitle: 'Kecilkan (Esc)',
      close: (title) => `Tutup ${title}`,
      closeTitle: 'Tutup',
      presetAria: (title) => `Preset ${title}`,
    },
    projects: {
      windowTitle: 'Proyek',
      searchLabel: 'Cari proyek',
      searchPlaceholder: 'Cari proyek…',
      filterLabel: 'Saring proyek',
      allCount: (count) => `Semua (${count})`,
      emptyQuery: (q) => `Tidak ada proyek yang cocok dengan “${q}”.`,
      emptyPillar: 'Belum ada proyek di sini.',
      back: 'Kembali',
      backAria: 'Kembali ke daftar proyek',
      version: 'Versi',
      language: 'Bahasa',
      format: 'Format',
      runHere: 'Buka alat',
      openNewTab: 'Buka demo web',
      installTitle: 'Pasang di komputer',
      readmeTitle: 'README',
      copy: 'Salin',
      copied: 'Tersalin',
      copyAria: 'Salin perintah',
      downloadZip: 'Unduh ZIP',
      viewOnGithub: 'GitHub',
    },
  },
};

export function getLabCopy(lang: HomeLang): LabCopy {
  return LAB_COPY[lang];
}
