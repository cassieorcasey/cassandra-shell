# cassandra.suite

[English](#english) · [Bahasa Indonesia](#bahasa-indonesia)

Live: https://cassieorcasey.github.io/csOS/

---

<a id="english"></a>

## English

### What this is

cassandra.suite is the landing page for my web apps: Lemma, Synthesis, Conway, Subset and Wishy. It looks like a small operating system. Each app opens in its own window that grows out of its card, and when you close it, the window shrinks back to the same card.

There is a second desktop at `/tools/` for my Python projects, which run in the browser.

### Contents

1. [The two pages](#the-two-pages)
2. [Home: the Vault](#home-the-vault)
3. [Projects desktop](#projects-desktop)
4. [Keyboard and accessibility](#keyboard-and-accessibility)
5. [Stack](#stack)
6. [Folder map](#folder-map)
7. [Adding an app](#adding-an-app)
8. [Adding a project to Projects](#adding-a-project-to-projects)
9. [Running it locally](#running-it-locally)

### The two pages

| Page | URL | What it holds |
| --- | --- | --- |
| Home | `/` | The Vault tab: five web apps as cards, opened as windows |
| Projects | `/tools/` | A second desktop with a clock, two folders and a dock |

The tab pill on Home switches between them. Choosing Projects opens a dialog with a 3-second countdown, then loads the second desktop.

### Home: the Vault

The Vault opens with the cassandra.suite wordmark and a greeting that follows the time of day, or names the app you left open. Each app is a glass icon with its name underneath; hover it to read its tagline. A breathing green dot marks an app whose session is still running, and a soft lavender light follows the cursor.

Opening an app:

- The window grows out of the card (the tile-to-window morph, 280 ms, cancellable) and goes back into the card when closed.
- Apps are iframes. They are never reloaded when you move between windows or screens.
- Apps hosted on `cassieorcasey.github.io/<repo>/` share the origin, so login sessions and keyboard shortcuts keep working inside the window.

Working with several windows:

| Action | Desktop and tablet | Phone |
| --- | --- | --- |
| Windows per screen | Up to 4: 1 is full, 2 are side by side, 3 are one big plus two stacked, 4 are a 2×2 grid | 2, stacked |
| Resize | Drag the gap between windows, double-click the gap to reset | Not available |
| Move a window | Drag its header. Drop it on another window to swap. Hold at the screen edge to move it to the next screen | Swipe sideways to change screen |
| Minimize | `Esc` or the − button | Swipe the header down |
| End the session | The × button | The × button |
| Temporary full screen | The ⤢ button | Not available |

A single window can also be pulled from its edges to resize it. Edges of the neighbouring screens peek in, and you can switch screens by hovering them, with a two-finger swipe, with the arrows, or with `Ctrl+←` and `Ctrl+→`.

The Multitask Bar is a pill with one tab per open app, one page per screen. New apps open from their icons on the page. When you minimize a window, its icon flies to its tab.

Spotlight opens with `⌘K` or `Ctrl+K`.

### Projects desktop

The second desktop has a large running clock. Click the date to switch between WIB, WITA and WIT. A dock sits at the bottom, and there are two folders.

**Projects folder.** Introductions to my repos. Each one shows the version, install commands for Windows and Unix, a ZIP download and the project's own README, fetched from GitHub every time the detail opens.

**Python Tools folder.** Python tools that run real Python in the browser through Pyodide, inside dedicated web workers:

| Tool | What it does |
| --- | --- |
| LocalKey | Generates passwords with LocalKey's Python code. It refuses weak ones. |
| Calculator | A scientific calculator with its own parser and no `eval`, taken from `cassieorcasey/calculator`. |
| IdeaVault | Capture ideas fast and turn them into markdown notes, using the core of `cassieorcasey/ideavault`. Notes are stored in your browser. |
| Chop (`Media Tools`) | Shrinks images, adds a text or transparent PNG mark, and saves them as WebP with Pillow in Pyodide. Multiple files download as a ZIP. |

IdeaVault details:

- Lines that start with `## ` open branches, so one note can become a small tree. The board draws each idea as a little tree.
- Optional voice capture (`Neuron 1.5`, `Alt+Shift+V`) supports Indonesian (`ID`) and English (`EN`). Structure mode reviews one spoken title, branch, point or subpoint before appending Markdown to the draft. Experimental Whisper Tiny runs locally through a worker (30-second recordings, no audio upload). The runtime and model require an initial network download and may be cached; offline availability is not guaranteed. Browser dictation remains available on supported browsers.
- You can upload a markdown file. A summary appears before you save it.
- Ideas and notes can be edited from the detail sheet. Notes saved before editing existed do not keep their original text, so those cannot be edited.
- The Markdown view shows only the note body. Frontmatter is left out of copies and downloads.

On desktop the Projects page allows up to 4 windows, and 2 stacked on a phone. Windows can be dragged and resized. `Esc` closes the front window.

### Keyboard and accessibility

| Key | Where | Effect |
| --- | --- | --- |
| `⌘K` / `Ctrl+K` | Home | Open Spotlight |
| `Esc` | Home window | Minimize without ending the session |
| `Ctrl+←` / `Ctrl+→` | Home | Move between screens |
| `Esc` | Projects window | Close the front window |

If an app inside a window uses `Esc` and calls `preventDefault()`, the window will not minimize.

The page follows these system settings: reduced motion (the morph becomes a 120 ms crossfade), reduced transparency, increased contrast and forced colors.

### Stack

- React 19, TypeScript, Vite 8 with two pages (`index.html` and `tools/index.html`)
- `motion` for animation, plus the Web Animations API for window morphs
- `marked` and `dompurify` to render project READMEs in Projects
- Pyodide for the Python tools
- Vitest for tests, oxlint for linting
- GitHub Actions deploys to GitHub Pages on every push to `main`

### Folder map

| Path | Holds |
| --- | --- |
| `src/config/apps.config.ts` | The list of apps on Home |
| `src/components/os/` | Launchpad, cards and window pieces for Home |
| `src/hooks/useWindowManager.ts` | The window state reducer |
| `src/tools/` | Everything for the Projects page, including the three Python tools |
| `src/styles/globals.css` | Shared styles and per-app colours |
| `public/icons/` | App icons |
| `docs/superpowers/` | Design notes and plans |

### Adding an app

1. Add the app to `src/config/apps.config.ts`.
2. Put its icon, without a background, at `public/icons/<id>-mark.webp`.

### Adding a project to Projects

1. Add an entry to `src/tools/projects.ts`: repo, branch, version, install commands and demo URL.
2. For a tool that runs in the page, also add:
   - an entry in `src/tools/tools.ts` with the id, name and window `size`
   - the native component in `ToolWindowFor` (`ToolsDesktop.tsx`)
   - a `.app-tile[data-app='<id>']` color block in `src/styles/globals.css`

### Running it locally

```bash
npm install
npm run dev      # development server
npm test         # Vitest
npm run lint     # oxlint
npm run build    # type check and production build
```

---

<a id="bahasa-indonesia"></a>

## Bahasa Indonesia

### Ini apa

cassandra.suite adalah halaman depan untuk aplikasi web saya: Lemma, Synthesis, Conway, Subset, dan Wishy. Tampilannya seperti sistem operasi kecil. Setiap aplikasi terbuka di jendela sendiri yang tumbuh dari kartunya, dan saat ditutup, jendela itu menyusut kembali ke kartu yang sama.

Ada desktop kedua di `/tools/` untuk proyek Python saya, yang jalan langsung di browser.

### Isi

1. [Dua halaman](#dua-halaman)
2. [Home: Vault](#home-vault)
3. [Desktop Projects](#desktop-projects)
4. [Keyboard dan aksesibilitas](#keyboard-dan-aksesibilitas)
5. [Stack](#stack-1)
6. [Peta folder](#peta-folder)
7. [Menambah aplikasi](#menambah-aplikasi)
8. [Menambah project di Projects](#menambah-project-di-projects)
9. [Menjalankan lokal](#menjalankan-lokal)

### Dua halaman

| Halaman | URL | Isinya |
| --- | --- | --- |
| Home | `/` | Tab Vault: lima aplikasi web sebagai kartu, dibuka sebagai jendela |
| Projects | `/tools/` | Desktop kedua dengan jam, dua folder, dan dock |

Pil tab di Home berpindah di antara keduanya. Memilih Projects membuka dialog dengan hitung mundur 3 detik, lalu desktop kedua dimuat.

### Home: Vault

Vault dibuka dengan wordmark cassandra.suite dan sapaan yang mengikuti waktu, atau menyebut app yang masih terbuka. Tiap aplikasi tampil sebagai ikon kaca dengan namanya di bawah; arahkan kursor untuk membaca taglinenya. Titik hijau yang bernapas menandai aplikasi yang sesinya masih berjalan, dan cahaya lavender lembut mengikuti kursor.

Membuka aplikasi:

- Jendela tumbuh dari kartunya (morph tile ke jendela, 280 ms, bisa dibatalkan) dan kembali ke kartu saat ditutup.
- Aplikasi berupa iframe. Iframe tidak dimuat ulang saat kamu berpindah jendela atau layar.
- Aplikasi yang ada di `cassieorcasey.github.io/<repo>/` berbagi origin, jadi sesi login dan pintasan keyboard tetap jalan di dalam jendela.

Bekerja dengan beberapa jendela:

| Aksi | Desktop dan tablet | Ponsel |
| --- | --- | --- |
| Jendela per layar | Sampai 4: 1 penuh, 2 berdampingan, 3 berupa satu besar dan dua bertumpuk, 4 berupa grid 2×2 | 2, bertumpuk |
| Ubah ukuran | Tarik celah di antara jendela, klik dua kali pada celah untuk mengembalikan | Tidak tersedia |
| Pindahkan jendela | Tarik headernya. Lepas di atas jendela lain untuk bertukar. Tahan di tepi layar untuk pindah ke layar berikutnya | Geser ke samping untuk ganti layar |
| Minimalkan | `Esc` atau tombol − | Geser header ke bawah |
| Akhiri sesi | Tombol × | Tombol × |
| Layar penuh sementara | Tombol ⤢ | Tidak tersedia |

Satu jendela juga bisa ditarik dari tepinya untuk mengubah ukuran. Tepi layar di sebelahnya mengintip, dan kamu bisa berpindah layar dengan mengarahkan kursor ke sana, geser dua jari, tombol panah, atau `Ctrl+←` dan `Ctrl+→`.

Multitask Bar adalah pil berisi satu tab per aplikasi yang terbuka, satu halaman per layar. Aplikasi baru dibuka dari ikonnya di halaman. Saat jendela diminimalkan, ikonnya terbang ke tabnya.

Spotlight terbuka dengan `⌘K` atau `Ctrl+K`.

### Desktop Projects

Desktop kedua punya jam besar yang berjalan. Klik tanggalnya untuk berganti antara WIB, WITA, dan WIT. Dock ada di bawah, dan ada dua folder.

**Folder Projects.** Perkenalan repo saya. Tiap proyek menampilkan versi, perintah instal untuk Windows dan Unix, unduhan ZIP, dan README proyek itu sendiri, yang diambil dari GitHub setiap kali detailnya dibuka.

**Folder Python Tools.** Alat yang menjalankan Python sungguhan di browser lewat Pyodide, di dalam web worker terpisah:

| Alat | Fungsinya |
| --- | --- |
| LocalKey | Membuat password dengan kode Python LocalKey. Password lemah ditolak. |
| Calculator | Kalkulator ilmiah dengan parser sendiri dan tanpa `eval`, dari `cassieorcasey/calculator`. |
| IdeaVault | Catat ide dengan cepat lalu ubah jadi catatan markdown, memakai inti `cassieorcasey/ideavault`. Catatan disimpan di browsermu. |
| Chop (`Media Tools`) | Mengecilkan gambar, memberi watermark teks atau PNG transparan, dan menyimpannya ke WebP memakai Pillow di Pyodide. Banyak file bisa diunduh sekaligus sebagai ZIP. |

Rincian IdeaVault:

- Baris yang diawali `## ` membuka cabang, jadi satu catatan bisa menjadi pohon kecil. Papan menggambar tiap ide sebagai pohon mungil.
- Dikte suara opsional (`Neuron 1.5`, `Alt+Shift+V`) mendukung bahasa Indonesia (`ID`) dan Inggris (`EN`). Mode Struktur meninjau satu perintah judul, cabang, poin atau subpoin sebelum menambahkan Markdown ke draf. Whisper Tiny lokal eksperimental memakai worker (rekaman 30 detik, tanpa unggah audio). Runtime dan model perlu unduhan awal dan bisa masuk cache; akses luring tidak dijamin. Dikte peramban tetap tersedia jika didukung.
- Kamu bisa mengunggah file markdown. Ringkasannya muncul sebelum disimpan.
- Ide dan catatan bisa diedit dari lembar detail. Catatan yang disimpan sebelum fitur edit ada tidak menyimpan teks aslinya, jadi tidak bisa diedit.
- Tampilan Markdown hanya menunjukkan isi catatan. Frontmatter tidak ikut tersalin atau terunduh.

Di desktop, halaman Projects mengizinkan sampai 4 jendela, dan 2 bertumpuk di ponsel. Jendela bisa ditarik dan diubah ukurannya. `Esc` menutup jendela paling depan.

### Keyboard dan aksesibilitas

| Tombol | Di mana | Efek |
| --- | --- | --- |
| `⌘K` / `Ctrl+K` | Home | Buka Spotlight |
| `Esc` | Jendela di Home | Minimalkan tanpa mengakhiri sesi |
| `Ctrl+←` / `Ctrl+→` | Home | Pindah antar layar |
| `Esc` | Jendela di Projects | Tutup jendela paling depan |

Kalau aplikasi di dalam jendela memakai `Esc` dan memanggil `preventDefault()`, jendela tidak akan terminimalkan.

Halaman mengikuti pengaturan sistem ini: kurangi gerakan (morph menjadi crossfade 120 ms), kurangi transparansi, kontras tinggi, dan forced colors.

<a id="stack-1"></a>

### Stack

- React 19, TypeScript, Vite 8 dengan dua halaman (`index.html` dan `tools/index.html`)
- `motion` untuk animasi, ditambah Web Animations API untuk morph jendela
- `marked` dan `dompurify` untuk menampilkan README proyek di Projects
- Pyodide untuk alat Python
- Vitest untuk tes, oxlint untuk lint
- GitHub Actions mendeploy ke GitHub Pages setiap push ke `main`

### Peta folder

| Path | Isinya |
| --- | --- |
| `src/config/apps.config.ts` | Daftar aplikasi di Home |
| `src/components/os/` | Launchpad, kartu, dan bagian jendela untuk Home |
| `src/hooks/useWindowManager.ts` | Reducer status jendela |
| `src/tools/` | Semua yang dipakai halaman Projects, termasuk tiga alat Python |
| `src/styles/globals.css` | Gaya bersama dan warna tiap aplikasi |
| `public/icons/` | Ikon aplikasi |
| `docs/superpowers/` | Catatan desain dan rencana |

### Menambah aplikasi

1. Daftarkan aplikasinya di `src/config/apps.config.ts`.
2. Taruh ikonnya, tanpa latar, di `public/icons/<id>-mark.webp`.

### Menambah project di Projects

1. Tambah satu entri di `src/tools/projects.ts`: repo, branch, versi, perintah instal, dan URL demo.
2. Untuk alat yang jalan di halaman, tambahkan juga:
   - entri di `src/tools/tools.ts` berisi id, nama, dan `size` jendela
   - komponen native di `ToolWindowFor` (`ToolsDesktop.tsx`)
   - blok warna `.app-tile[data-app='<id>']` di `src/styles/globals.css`

### Menjalankan lokal

```bash
npm install
npm run dev      # server pengembangan
npm test         # Vitest
npm run lint     # oxlint
npm run build    # cek tipe dan build produksi
```
