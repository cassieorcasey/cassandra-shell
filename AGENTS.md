# AGENTS.md: csOS (cassandra.suite)

Acuan kebenaran adalah kode di `src/`. `docs/superpowers/` hanya riwayat desain; jangan menyalin klaim dari sana tanpa mengecek kodenya.

## 1. Ringkasan proyek & penamaan

- Peluncur bergaya OS untuk lima web app (Lemma, Synthesis, Conway, Subset, Wishy) yang dibuka sebagai jendela iframe, plus desktop kedua di `/tools/` berisi project pribadi dan tiga tool Python native (LocalKey, Calculator, IdeaVault).
- Stack (`package.json`): react / react-dom `^19.3.1`, typescript `~7.0.2`, vite `^8.4.0` + `@vitejs/plugin-react` `^6.3.0`, motion `^14.14.0`, marked `^18.3.0`, dompurify `^3.5.0`, vitest `^5.1.2`, oxlint `^1.94.0`. Python berjalan lewat Pyodide dari CDN, bukan dependensi npm.
- Dua entry Vite (`vite.config.ts`, `build.rolldownOptions.input`): `index.html` → `src/main.tsx` (Home), `tools/index.html` → `src/tools/main.tsx` (desktop Tools). Base `/csOS/`.
- Deploy: `.github/workflows/deploy.yml` (push ke `main` atau dispatch manual, Node 22, `npm ci`, `npm run check`, unggah `dist` ke GitHub Pages).

| Label yang tampil ke pengguna | Id / file / URL internal (dilarang diganti, supaya tautan lama tetap jalan) |
|---|---|
| Tab **Vault** / **Projects** di pulau sistem | `.home-tab` di `Island.tsx`; `.home-tab.is-active` = ruang yang sedang dibuka (Vault di Home, Projects di `/tools/`). `.quick-apps` di `Launchpad.tsx` |
| Tab Home **Projects**, judul dialog gate **Projects**, `<title>` "Projects · cassandra.suite" | `ToolsGate`, `TOOLS_URL` = `${BASE_URL}tools/`, `ToolsDesktop`, `.tools-*` |
| Folder **Projects** (perkenalan) | `data-folder="projects"`, jendela `id="projects"` |
| Folder **Python Tools** | `data-folder="tools"`, `runnables` di `src/tools/tools.ts` |

## 2. Perintah verifikasi

Wajib lolos sebelum menyatakan selesai:

- `npm run check` — gerbang tunggal (`lint` + `test` + `build`), sama dengan CI (`.github/workflows/deploy.yml`).
  - Aturan lint (`.oxlintrc.json`: `denyWarnings: true`, larangan impor React/motion di `src/lib/`), tipe (`tsconfig.app.json`: `strict`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `noUnused*`), dan kontrak kunci `localStorage` (`src/tools/storage.test.ts`) semuanya dipaksa otomatis di sini.
- `npm ci` (Node 22 seperti CI), `npm run dev`, `npm run preview`. Selalu buka di path `/csOS/`. Fokus satu berkas tes: `npx vitest run src/tools/windows.test.ts`.
- Regresi browser `scripts/tbstale.py` (Playwright Python, tidak dijalankan CI):
  - Langkah: jalankan `npm run dev`, lalu `python scripts/tbstale.py [URL]` (bawaan `http://localhost:5173/csOS/`). Butuh `pip install playwright && python -m playwright install chromium`.
  - Skenarionya: tutup jendela Synthesis lalu kembalikan fokus ke iframe-nya. Sesudah itu setiap ketukan tile harus menghasilkan tepat 1 jendela dan 1 tab. Diulang 3 siklus di 390×844, sekali dengan gerak normal dan sekali dengan reduced motion. Keluar dengan kode 1 bila gagal.
  - Jalankan bila menyentuh `launch`/`focus`/`close` di reducer, `useIframeFocus`, atau exit `StageWindow`.
- Aset `public/` dirujuk lewat `import.meta.env.BASE_URL` (`AppTile.tsx`, `ToolsGate.tsx`, `ToolsDesktop.tsx`), tidak dengan path absolut.
- Interaksi (morph, bar, seret, resize, ganti layar/zona, sheet IdeaVault) tidak dicakup Vitest. Periksa manual di `npm run preview` pada 1440×900, 768 dan 390, lalu sekali lagi dengan `prefers-reduced-motion: reduce`.

## 3. Arsitektur & pembagian lapisan

### Logika murni (wajib diuji Vitest; `src/lib/` bebas React/motion via `.oxlintrc.json`)

| Modul | Isi |
|---|---|
| `lib/screens.ts` | `gridCells`, `splitLines`, `clampRatio`, `screenLayout`, `screenFrame`, `screenShift`, `resizeRect`, `MIN_WIN` 360×260, `EVEN` |
| `lib/taskbar.ts` | `screenCapacity`, `pageCount`/`pageOf`/`clampPage`, `nextPageFromSwipe`, `slotsWidth`, `pageSlots`, `tabSlotRect` |
| `lib/flip.ts` | `boxTransform`, `cancelAnimations`, `sameBox`, `IDENTITY`, `MIN_SCALE` 0.04 |
| `lib/wave.ts` | `squigglePath`, `liveWave` |
| `lib/dock.ts` | auto-hide Multitask Bar: `dockStep`, `dockInitial`, `dockDeadline`, `inEdgeZone`, `DOCK` (`hideAfterMinimizeMs` 600, `edgeZonePx` 24, `dwellMs` 150, `leaveGraceMs` 900) |
| `hooks/useViewport.ts` | `stageRect`, `BAR_RESERVED`, `ISLAND_RESERVED_DESKTOP` 56 / `ISLAND_RESERVED_MOBILE` 48, `islandReserve`, `MOBILE_MAX` |
| `hooks/useWindowManager.ts` | `reducer`, `initial`, `isLive`, `tabIds` |
| `tools/windows.ts` | `windowRect`, `layoutWindows`, `capacity`, `zoneForNew`, `compactZones`, `layoutZones`, `clampDrag` (batas atas `top`, ToolWindow: `ISLAND_RESERVED_DESKTOP`), `resizeBounds`, `EDGE` 16 / `PHONE_EDGE` 10, `MIN_TOOL_WIN` 320×260, `clockShift`, `DOCK_SPACE` |
| `tools/localkey.ts` | `LOCALKEY_VERSION` (`Chipper 1.1`), `validate`, `clampLength` (`LENGTH_MIN` 4–`LENGTH_MAX` 64), `clampWords` (`WORD_MIN` 3–`WORD_MAX` 12), `clampTarget` (`TARGET_MIN` 40–`TARGET_MAX` 256), `clampQuota` (`QUOTA_MIN` 0–`QUOTA_MAX` 256), `enabledClasses`, `activeClassLimits`, `toChipperRequest`, `formatMargin`, `strategyLabel`, `formatKeyError`, `strengthEn`, `pickLang`, `STRINGS` EN/ID, `PYODIDE_URL`, `CORE_URL`, `CORE_FILES` |
| `tools/calculator.ts` | `KEYS`, `insertKey`/`insertText`/`deleteBack`, `smartParen`, `toInput`/`fullInput`, `MAX_INPUT` 200, `MESSAGES`, `parseAngle`, `ANGLE_KEY`, `CORE_URL` |
| `tools/ideavault.ts` | `addIdea`/`removeIdea`/`restoreIdea`, `readKey`/`writeKey`/`tryReadKey`, `parseDraft`, `mergeLists`, `applyConversion`, `persistConversion`, `escAction`, `noteSource`, `replaceIdea`/`replaceNote`, `boardItems`, `noteMarkdownParts`, `parseMindmap` (cabang kosong tetap jadi simpul tanpa anak), `downloadName` (nama file unduhan = judul catatan, tanpa cap tanggal), `MAX_IDEA` 5000, `BRANCH_HINT`, kunci storage |
| `tools/ideavaultTheme.ts` | `IV`, `IV_SHAPE`, `IV_STATE`, `ivStyle`, `contrastRatio` |
| `tools/chop.ts` | `CHOP_VERSION` (`Slice 2.0-beta.1`), `isSupportedImage` (JPG/PNG/BMP/WebP), `clampWidth`/`clampQuality`/`clampOpacity`, `validateChopOptions` (validasi kompatibilitas `format`/`mode`/`strategy`), `outputWebpName`/`outputNameForFormat`/`outputDisplayName`, `candidateFormatsFor`, `planChopBatch` (deteksi benturan nama multi-format & kebijakan `replace`/`skip`/`error`), `formatBytes`, `savingsPercent`, `summarizeResults`, `crc32`, `buildStoredZip` (ZIP metode STORE), `ACCEPTED_EXTENSIONS`, `WIDTH_PRESETS`, `DEFAULTS` (`format`: `auto`/`webp`/`jpeg`/`png`/`avif`, `compatibility`: `universal`/`web`/`archive`, `strategy`: `exhaustive`/`adaptive`, mode `visual`/`lossless`/`legacy`, `effort`, `metadata`, `ifNotSmaller`) |
| `tools/sift.ts` | `SIFT_VERSION` (`Basalt 1.5.0`), `HISTORY_KEY` (`tools.sift.history`), `GALLERY_TTL_MS` 10 mnt, `COMPARISON_TTL_MS` 30 mnt, `MAX_BYTES` 500 MB, `MAX_PHOTOS` 100, `MAX_IMAGE_PIXELS` 50M, `MAX_HISTORY` 50, `normalizePhotoIndices`, `formatSelectionRange`, `sameSelection`, `looksLikeMedia`, `detectImageExt`, `inspectMp4` (+ `timeline`/`avSync`), `computeAvSync`, `strongEtag`, `validContentRange`, `candidateIdFromHash`, `isComparisonExpired`, `selectComparisonCandidate`, `compareFidelityInspections`, `explainFidelityChoice`, `formatFidelitySummary`, `formatTransferSummary`, `sha256Hex`, `computeAlbumFingerprint`, `nextKeepFilename`, `matchesHistoryEntry` (`source_verified` untuk `quality='source'`), `filterHistory`, `parseHistory`/`readHistory`/`writeHistory`, `parseReply`, `tikwmUrl`, aturan retry/rate limit TikWM, `siftErrorMessage` EN/ID (`E_QUALITY`, `E_INTEGRITY`, `E_COMPARISON_STALE`, `E_BUSY`) |
| `tools/projects.ts`, `clock.ts` (`readZone`, `ZONE_KEY`), `readme.ts` (`absolutize`) | data project (penamaan versi resmi tanpa awalan `v`: LocalKey `Chipper 1.1`, IdeaVault `Neuron`, Calculator `Sigma`, Vertex `Vector`, Chop `Slice`), jam/zona waktu, tautan README |
| `lib/vault.ts` | halaman Vault: `promptFor(hour, runningName)` (sapaan pagi 5–11 / siang 12–17 / malam, atau "Welcome back, X is still open."), `lightOffset` + `LIGHT_SIZE` 420 (sorot kursor, dijepit ke area desk; sama dengan `.desk-light` di CSS), `followStep` + `LIGHT_FOLLOW_MS` 70 (sorot menyusul kursor secara eksponensial, tidak bergantung frame rate, menempel bila sisa < 0,5 px) |
| `lib/contextMenu.ts` | menu klik kanan Vault: `menuItems` (ikon bebas: Buka · Buka di tab baru · Pindahkan; ikon grid: tanpa Pindahkan; wallpaper: Rapikan ikon · Cari app), `menuPosition` (balik + jepit `MENU_EDGE` 8), `moveStep` (panah 8 px, Shift 32 px, lewat `clampPos`) |
| `lib/welcome.ts` | layar sambut: `shouldWelcome`, `WELCOME_KEY`, `WELCOME_AUTO_MS` 2400, `WELCOME_FLY_MS` 420 |
| `lib/desk.ts` | posisi ikon Vault: `defaultLayout`, `clampPos`, `parseLayout`, `serializeLayout`, `isDrag`, `DESK_KEY`, `DRAG_THRESHOLD_PX` 6. Posisi = pusat wajah ikon sebagai pecahan 0..1 area desk |
| `tools/palette.ts` | palet **Mist segar** desktop Projects: `MIST` (langit, matahari, bukit, tint ubin, `glyphInk`/`glyphAccent` terang + gelap); tes kontras glyph ≥ 3:1. Nilainya ditulis ulang di `tools.css` (`--tw-*`, `--glyph-*`) dan tint ubin di `globals.css`, jadi ubah bersamaan |
| `tools/arrival.ts` | koreografi masuk desktop Projects ("Kabut terangkat"): `ARRIVAL` (tirai 560 ms, bukit 640 ms jeda 70, matahari 200, jam 260, folder 380/440, `riseMs` 520, `hillLift` 48) dan `arrivalSchedule()`; semuanya selesai < 1,1 dtk |
| `tools/poke.ts` | `shouldPoke`, `installPoke`, `POKE_MS` 640: ikon (`svg.glyph`) bergerak saat hover mouse/pen atau ditekan/disentuh; reduced motion tidak memasang apa pun |

Aturan baru untuk geometri, state, atau parsing masuk ke modul di atas beserta tesnya. Lapisan React di bawah tidak boleh menyimpan aturan geometri sendiri.

### Home (orkestrasi & animasi)

- `App.tsx` menurunkan layar, sel, dan rasio. Ia juga mengurus gestur (garis pembatas, seret tukar + tahan tepi `ARRANGE_EDGE` 52 px / 380 ms, swipe layar), sensor tepi, dan aksi stabil.
- Hook yang berdiri sendiri:
  - `useShortcuts`: Ctrl/Cmd+K, Ctrl+←/→, Esc; juga mengembalikan handler bridge iframe.
  - `useIframeFocus`: fokus iframe → jendela aktif, lewat blur + polling 200 ms.
  - `useWheelSwitch`: geser dua jari trackpad.
  - `useDock`: lapisan React untuk `lib/dock.ts` (kursor di tepi bawah, geser sentuh, fokus keyboard, satu timer ke tenggat terdekat). `shown` diturunkan seketika dari hitungan jendela.
  - `usePerfLite`, `useStable`.
- `components/os/StageWindow.tsx`: jendela, seret header, handle `.rz-*`, bridge keyboard.
- `TaskBar.tsx`: Multitask Bar, satu baris berisi tab app yang berjalan (geser halaman). Tidak ada baris peluncur: app baru hanya dibuka dari ikon di halaman (atau Spotlight).
- `Launchpad.tsx` + `DeskIcon.tsx` + `SpaceCard.tsx`: kartu `.app-card` (logo asli lewat `AppTile`), jangkar morph `.app-card-face`. `DeskIcon` meletakkan kartu bebas di area desk `.quick-apps-grid.is-free`.
  - Hero: `h1.sr-only` + judul tetap `.title` (`Split` gradasi + `Squiggle`, `aria-hidden`; `.is-veiled` = `visibility: hidden` selama layar sambut) + ajakan `promptFor` (jam di state, diperbarui saat tab kembali terlihat; prop `recentId` dari App = app berjalan yang terakhir difokus). Di ponsel tinggi ajakan dicadangkan 2 baris supaya ikon tidak bergeser saat teksnya berganti.
  - `.desk-light`: sorot `--glow-lavender` menyusul kursor lewat `followStep` (mouse/pen, loop rAF yang berhenti saat tiba, `transform` saja, masuk/keluar lewat opacity; masuk pertama langsung di bawah kursor) di dalam area desk bebas, di bawah ikon. Tidak dipasang saat reduced motion, lite, atau grid ponsel/sentuh. Sorot melebar keluar viewport, jadi `.launchpad` memakai `overflow-x: clip` (jangan dihapus: tanpa itu halaman bisa tergeser ke samping).
  - Gelombang muncul: saat layar sambut ditutup, tiap `.app-card` naik dari `translateY(14px) scale(0.97)` + opacity 0 (`REVEAL_MS` 520, jeda 140 + i × `REVEAL_STAGGER_MS` 45, `EASE`, WAAPI). Ajakan memakai `Split` dengan prop `step` 14 ms. Reduced motion / lite: tanpa gelombang.
  - Hover ikon (hanya `(hover: hover) and (pointer: fine)`): `.app-card-face` terangkat `translateY(-3px) scale(1.04)` 280 ms `EASE`; bayangannya lapisan `.app-card-face::after` yang dipudarkan lewat opacity, bukan transisi `box-shadow`.
  - `SpaceCard`: `.app-card-hint` (tagline, kaca kecil di bawah nama, hover/fokus-visible mouse & pen, jeda 300 ms, `aria-hidden`; ponsel/sentuh tidak ada), `.app-card-dot` bernapas 2,4 dtk (mati di lite & reduced motion), `data-recent` = kilau lavender statis di belakang ikon.
- `Island.tsx`: pulau sistem di tengah atas (z 36), hanya berisi pengalih ruang Vault | Projects (`.home-tab`; tab aktif = kapsul terangkat). Tanpa judul (cassandra.suite sudah tampil besar di halaman) dan tanpa jam. Permukaannya kaca timbul seperti `.app-tile` (kilau atas, garis cahaya `inset`, bayangan dua lapis) lewat variabel lokal `--island-*` yang hanya menunjuk token yang ada (tema gelap: `color-mix` dari `--ink`). Tanpa tombol pencarian: Spotlight hanya lewat Ctrl/Cmd+K dan "Cari app" di menu klik kanan. Dirender sebelum `Launchpad` dan di luarnya, jadi tidak ikut `inert`. Dipakai juga di desktop Projects (`space="projects"`): Vault menjadi tautan `leaveTo(BASE_URL)` (klik dengan modifier tetap tab baru), Projects aktif, `inert` hanya saat modal folder memblokir.
- Palet merek **Lavender Frost** (`globals.css`): `--brand-a/m/b` (`#7b6aa6` → `#8f7bb5` → `#6f78a8`, gelap `#e3dbee` → `#d8cfe6` → `#c9d3e6`; teks besar ≥ 3:1) dipakai wordmark, squiggle, outline fokus, gelombang gate. `--wp-glow-a/b` (lavender & mist blue) di wallpaper/latar sambut, `--glow-lavender` untuk sorot kursor, kilau `data-recent`, dan bayangan judul. Swatch app & `--bg-*` tidak ikut.
- `SpotlightModal.tsx`, `ToolsGate.tsx`. `components/stage/IconFlight.tsx`: ikon terbang (lintasan Bézier disampel jadi keyframe).
- Gerak jendela meniru `window-manager.js` cutefish:
  - Semuanya Web Animations API pada `transform` + `opacity` saja, `transform-origin: 0 0`. Kurva `EASE` = `cubic-bezier(0.16, 1, 0.3, 1)` (`config/motion.ts`).
  - Posisi dan ukuran dipasang langsung (`left/top/width/height`) sekali per perubahan.
  - Buka: dari kartu/tab, opacity 0.2 → 1, `WINDOW_MORPH.openMs` 280.
  - Minimize: ke kotak `tabSlotRect`, opacity → 0, 280 ms. `wm.landed(key)` dipanggil saat selesai, dengan cadangan `SAFETY_MS` 1400.
  - Tata letak berubah: FLIP 280 ms dari kotak yang terlihat. Interupsi selalu berangkat dari `visualOf` (matriks animasi yang berjalan).
- Menutup **tidak** memakai morph. App selalu memanggil `wm.close(id, null, next)`: jendela langsung dibuang dari state, lalu `usePresence` di StageWindow memudarkan dan mengecilkannya ke 0.85 di tempat (`WINDOW_CLOSE`, 220 ms).
- Ganti layar = satu `translateX` pada `.stage-track` (`SCREEN_MS` 420, `slideTrack` di App).
  - Jendela diposisikan di koordinat lapisan, jadi tidak ada jendela yang dianimasikan satu per satu. Seret layar menulis transform lapisan langsung.
  - `.stage-track` selalu punya `transform: translateX(0px)` (bukan `none`) supaya containing block jendela fixed tidak berganti.
  - Layout effect `slideTrack` sengaja berjalan setelah layout effect jendela (anak dulu).
- Split: `.split-line` (`splitLines` + `clampRatio`, `MIN_SPLIT` 320×200, klik dua kali = rata). Resize jendela tunggal: `resizeRect`, `.rz-e/w/s/se/sw`, `MIN_WIN`. Keduanya perilaku yang berlaku sekarang.
- `ContextMenu.tsx`: menu klik kanan (portal ke `body`, z 50, `role="menu"`), dibuka dari `Launchpad`: klik kanan ikon/wallpaper desktop, tekan lama 500 ms pada ikon (sentuh; batal bila bergeser > 10 px), Shift+F10 / tombol menu. Masuk: opacity + scale 0.96 → 1, 120 ms (`reduced`: opacity saja). Mode Pindahkan milik `Launchpad`: `.desk-icon.is-moving` (garis putus, tanpa transform), panah menggeser lewat `left/top`, Enter/klik menyimpan (`onPlace`), Tab menyimpan, Esc membatalkan.
- `Welcome.tsx`: layar sambut sekali per sesi browser (portal ke `body`, z 80). Berisi sapaan (`RotatingGreeting`) dan wordmark (`Split` dari `ui/SplitText.tsx` + `Squiggle`); `Launchpad` punya judul tetap yang sama (`.hero .title`). Ditutup dengan ketuk, tombol apa pun (listener capture + `stopImmediatePropagation`), atau sendiri setelah `WELCOME_AUTO_MS`. Wordmark lalu terbang ke `.hero .title` (ukurannya sama, jadi hanya bergeser; `boxTransform`, 420 ms `EASE`) sementara latar memudar; tanpa judul hero cukup memudar; reduced motion / lite: crossfade 120 ms. Selama tampil, pulau dan `Launchpad` `inert` (`veiled`).
- Pintu ke Tools: `ToolsGate`, dipasang dari `App.tsx` (tombol Projects di pulau; fokus kembali ke tombol itu saat dialog ditutup). Dialog muncul sendiri sesudah layar sambut ditutup (atau saat dimuat bila sambutan sudah dilihat), kecuali referrer `/tools/`. `App` juga memasang `clearExitOnRestore` dan listener `pageshow`.
  - Hitung mundur `GATE_SECONDS` 3 dengan gelombang `liveWave` yang ditulis ke path per frame lewat ref. Saat dialog dibuka, halaman Tools di-prefetch.
  - `body.has-gate` membuat `#root` mundur (scale 0.94, 400 ms) di atas bingkai `--veil-lavender` (`#ece6f4`, gelap `#221d2b`); scrim `.gate-backdrop` = `--brand-a` 16 %.
  - Dialog di-portal ke `body` di luar `#root` dan mengurung fokus Tab di dalamnya.
  - Reduced motion: tanpa animasi dan tanpa pindah otomatis.

### Desktop Tools (`src/tools/`)

- Halaman ini tidak memuat App, window manager, maupun iframe. Tool adalah UI native.
- Pulau sistem (`Island`) menggantikan tombol Home lama. `ToolsDesktop` menambah ruang pulau ke `vp.insets.top` (`islandReserve(mobile)` − `EDGE`/`PHONE_EDGE`), sehingga `windowRect`/`layoutZones` menaruh jendela di y 56 (ponsel 48 + safe area), sama dengan `stageRect` Home. Modal folder dijepit di bawah pulau; `.tools-desktop` `padding-top` minimum 64 px.
- `main.tsx` membungkus `ToolsDesktop` dengan `MotionConfig reducedMotion="user"`.
- Kedatangan "Kabut terangkat" (jadwal `arrival.ts`): `Wallpaper` (prop `reduced`, `lite`) menjalankan WAAPI sekali saat mount: `.tools-veil` (z 5, gradasi `--veil-lavender` → `--veil-mist`, diam = opacity 0) memudar, `.tw-hill-3/2/1` naik bergiliran (`translateY` + opacity, `transform-box: fill-box`), lalu `.tw-sun` (scale 0.85 → 1). Jam & folder memakai `tools-in` dengan jeda `--arrive-*` yang dipasang `ToolsDesktop` dari `ARRIVAL`. Reduced motion: tanpa kedatangan, veil `display: none`; lite: veil saja, bukit diam; forced-colors: veil `display: none`.
- State `ToolsDesktop`: `Desk { ws: PlacedWin[]; cur }`. `PlacedWin` berisi `key, win, origin, closing, z, custom, zone, frozen?`.
  - Diubah bersama dan dirapatkan `normalize` (→ `compactZones`) di setiap aksi.
  - Kotak dihitung murni oleh `placeWins`; `shut` membekukan kotak jendela yang menutup tanpa membaca DOM.
  - Zona yang dilihat dihitung ulang setiap render, karena kapasitas berubah saat layar diputar.
  - `custom` (hasil seret/resize) hanya berlaku selama semua jendela muat di satu zona (`shift === 0`) dan bukan di ponsel.
- Multitask: jendela baru masuk ke zona yang dilihat atau zona berikut yang masih ada ruang (`zoneForNew`, `capacity` 4/2). Tidak ada jendela yang ditutup karena penuh.
  - `.tools-stage` digeser `translateX(−cur × shift)` 420 ms.
  - Membuka jendela yang sudah ada = maju ke depan dan pindah ke zonanya. Ketuk jendela di zona lain = pindah ke zonanya.
  - Di ponsel, `.tools-zone-btn` muncul bila ada zona di sisinya.
- Folder ↔ dock (`flyFolders` di `ToolsDesktop`): `.tools-dock` selalu terpasang (tanpa jendela: `visibility: hidden` + `inert`) supaya kotak ikonnya bisa diukur. Saat ada/tidaknya jendela berganti, elemen tujuan di-FLIP dari kotak asal yang terlihat (`boxTransform`, `DOCK_MORPH_MS` 420, `DOCK_STAGGER_MS` 30, `DOCK_EASE`). Pil latar `.dock-bg` terpisah dari ikon. Reduced motion: crossfade 120 ms.
- `ToolWindow.tsx`:
  - Buka: tumbuh dari kotak ikon (`origin` + `stageX`), `WIN_OPEN_MS` 280. Selama tumbuh, `.tw-splash` (prop `icon`, ikon tool di tengah, di atas isi lewat `isolation` lokal `.tw-body`) menutupi isi lalu memudar keluar dan dilepas (`hidden`). Reduced motion: tanpa splash.
  - Tutup: origin tengah, scale 0.85 + pudar, 220 ms; jendela tetap terpasang sampai `onExited`.
  - Desktop: seret kepala dan `.tw-rz` (`data-edge`) ditulis ke style per rAF, lalu `onBounds` saat dilepas.
  - Pergeseran tata letak memakai transisi CSS 280 ms (lihat pengecualian di §8).
  - Jendela Projects memakai `focusClose={false}`.
- `FolderModal.tsx` (Web Animations API):
  - Scrim pucat, permukaan tumbuh dari kartu, baris dari ikon mini. Mendukung subfolder (`Media Tools`, `id: media`) di dalam `Python Tools` dengan tombol kembali `.fm-back`.
  - `closing: 'card'` mengalir balik ke kartu (saat menutup dari subfolder, baris diarahkan ke ikon mini subfolder agar tidak meleset).
  - Saat tool dipilih, modal turun ke `belowWindows` (z 25) lalu menutup di belakang jendela yang tumbuh.
- Palet **Mist segar** (`tools/palette.ts`, `tools.css`): wallpaper langit `#f7fbff` → `#d6e4f2`, matahari putih, bukit `#b9cde4`/`#a3bcda`/`#8ea9cc` (gelap: navy). Glyph duotone `--glyph-ink` `#4f6386` + `--glyph-accent` `#8fa5c6`; ubin project tetap terang di tema gelap, jadi `.app-tile` selalu memakai nilai terang, sedangkan glyph folder Projects di kartu gelap memakai `#d6e0ee`/`#7f95ba`. Isi jendela tool satu keluarga: LocalKey/Calculator memakai `--mist-1/2/3` (`#eef4fa`/`#d6e4f2`/`#b9cde4`, gelap `#1a2333`/`#243450`/`#2f4566`; teks tetap `--ink`, ≥ 4.5:1 dijaga `palette.test.ts`), Chop menambah aksen stempel merah bata (`--chop-accent`), IdeaVault memakai Material 3 seed mist blue.
- Lainnya: `ProjectsContent`, `ProjectDetail` ("Run it here" untuk `isRunnable`), `Readme` (README diambil dari `raw.githubusercontent.com`, lalu melewati `render()`: marked → `absolutize` → `DOMPurify.sanitize`), `Clock`, `Wallpaper`, `ProjectTile`.

### Tool Python (Pyodide di Web Worker)

| Tool | UI | Worker + engine (satu worker per halaman, dibuat saat jendela pertama dibuka) | Inti Python |
|---|---|---|---|
| LocalKey | `LocalKeyTool.tsx` | `localkey.worker.ts` + `localkeyEngine.ts` (`ensureEngine`, `subscribeEngine`, `engineStatus`, `planKey`, `generateKey`, `retryEngine`) | Salinan lokal `src/tools/localkey/` (Chipper 1.1 + `constraints.py` + wordlist EFF 7.776 kata, dimuat ke `/localkey_core/`); `browser.dispatch(payload, issue)` mendukung `class_limits`, `strategy`, margin entropi, `possibilities`, dan `reason` |
| Calculator | `CalculatorTool.tsx` | `calculator.worker.ts` + `calculatorEngine.ts` (`ensureCalcEngine`, `evaluateExpr`, `retryCalcEngine`, …) | `…/calculator/py/calculator/`: `evaluate`; helper `_calc_run` (`CalcError` → kode, `JsNull` → `None`) |
| IdeaVault | `IdeaVaultTool.tsx`, `IdeaSheet.tsx`, `ImportSheet.tsx`, `IdeaMap.tsx` | `ideavault.worker.ts` + `ideavaultEngine.ts` (`convertIdeas`, `renderNote`, `importMarkdown`, `retryIdeaEngine`, …) | `…/ideavault/py/ideavault/` (`__init__.py`, `core.py`); helper `_iv_run`, `_iv_render`, `_iv_import`, `_iv_note` |
| Chop (`Media Tools`) | `ChopTool.tsx` | `chop.worker.ts` + `chopEngine.ts` (`ensureChopEngine`, `subscribeChopEngine`, `chopEngineStatus`, `chopAvailableFormats`, `processChopBatch`, `retryChopEngine`) | Salinan lokal `src/tools/chop/` (`processor.py`, `encoder.py`, `optimizer.py`, `search.py`, `search-profile.json`, `codecs/` WebP/JPEG/PNG/optional AVIF tanpa JXL CLI, dan `quality.py` NumPy murni) + paket `pillow` (+ `numpy` untuk mode non-legacy) di MemFS; probe format saat runtime, pembersihan file sementara di `finally`, output lewat `Transferable ArrayBuffer`, tanpa `localStorage` |
| Sift (`Media Tools`) | `SiftTool.tsx` (memakai kelas `chop-*`, CSS `:is([data-win='chop'], [data-win='sift'])` + `.sift-*`) | `sift.worker.ts` + `siftEngine.ts` (`ensureSiftEngine`, `resolveClip`, `downloadClip`, `verifyBlobSha256`, `retrySiftEngine`) | Salinan lokal `src/tools/sift/core.py` (stdlib saja): validasi URL, parsing TikWM, `pick`, validasi seleksi foto, metadata pratinjau, penamaan. Fetch TikWM, unduhan CDN, galeri pilih foto (`GALLERY_TTL_MS`), hash SHA-256/fingerprint album, deteksi duplikat (`auto`/`reuse`/`keep`), dan riwayat metadata (`tools.sift.history`) dikerjakan JS; blob hanya disimpan di memori sesi |

- Python wajib tetap di worker supaya animasi jendela tidak patah. Jangan memindahkannya ke thread utama, dan jangan menggabungkan worker antar-tool.
- Status engine (`EngineStatus` `'loading' | 'ready' | 'failed'`) dibaca lewat `useSyncExternalStore`. Hanya jawaban permintaan terakhir yang dipakai (pola `latest` di Calculator).
- `PYODIDE_URL` (`https://cdn.jsdelivr.net/pyodide/v314.0.8/full/`) didefinisikan di `localkey.ts` dan diimpor oleh ketiga worker. Mengubahnya berarti mengubah ketiganya.
- Aturan hitung dan konversi milik repo aslinya (`cassieorcasey/localkey`, `calculator`, `ideavault`) beserta tes pytest-nya. Jangan ditulis ulang di sini.
- Calculator:
  - Keypad pil memanggil `preventDefault` di `pointerdown` agar kursor tetap; kolom masukan `.calc-input` memakai `inputMode="none"`.
  - Panel ilmiah tertutup memakai `.calc-sci-panel[hidden] { display: none }`, karena `display: grid` mengalahkan atribut `hidden`.
  - Hasil dihitung langsung setiap teks/sudut berubah. Galat hanya dipasang bila teks belum diedit sejak permintaan dikirim.
- IdeaVault:
  - Ide disimpan langsung ke `localStorage` tanpa menunggu Python; Python hanya dipakai saat konversi, render, dan impor.
  - Akses storage dibungkus `storage()` karena bisa melempar di Safari privat. Event `storage` menyinkronkan antartab lewat `tryReadKey` + `mergeLists`.
  - `persistConversion` menulis vault dulu, baru inbox: gagal di tengah membuat ide dobel, tidak pernah hilang.
  - Draft disimpan dengan debounce 300 ms.
  - Hapus = ikon tempat sampah (`.iv-delete`) di kepala sheet detail, di samping Tutup (prop `onDelete` `SheetFrame`); tanpa konfirmasi, Urungkan lewat snackbar.
  - Tema Material 3 seed mist blue (`IV` primary `#3D5F90`, `IV_DARK` `#A7C8FF`), terang dan gelap lewat `light-dark()`: `ivStyle()` memasang `--iv-<peran>` inline di `.iv`. Warna baru ditambahkan ke `IV`, bukan di-hardcode di CSS. Kurva `EASE_SUITE` ada di `tools/motion.ts`.

### Kunci `localStorage`

- Kontrak prefix `tools.<id>.`, pengecualian desktop tunggal (`tools.zone`), serta batas akses `localStorage` (hanya di `src/tools/`, tanpa `Chop`) dipaksa oleh `src/tools/storage.ts` (`toolStorageKey`) dan `src/tools/storage.test.ts`.
- Hanya isi LocalKey yang berganti bahasa; sisa UI Tools tetap berbahasa Inggris.

## 4. Kopling geometri JS ↔ CSS (ubah kedua sisi bersamaan)

`tabSlotRect` **menghitung** posisi tab, tidak membacanya dari DOM, supaya morph minimize dan IconFlight bisa berangkat selagi bar masih beranimasi. Kalau CSS berubah sendirian, morph meleset tanpa ada tes yang gagal.

| TS | CSS |
|---|---|
| `BAR_H = 64` (`lib/taskbar.ts`) | `taskbar.css`: `height: 64px` pada `.taskbar` dan baris di dalamnya |
| `TB_ICON = 44`, `TB_GAP = 14`, `TB_RADIUS = 13` | ikon tab `44px`, `gap: 14px`, `border-radius: 13px`, `margin-left: -14px` |
| `BAR_PAD = 10`, `BAR_BOTTOM = 12`, `DOTS_W = 15` | `.taskbar` `padding: 0 10px`; `.taskbar-slot` `bottom: calc(12px + env(safe-area-inset-bottom, 0px))`; titik 5 px + jarak 10 |
| `BAR_RESERVED = BAR_H + 24` = 88 (`useViewport.ts`) | hanya `stageRect` (ruang jendela di atas bar); bar melayang dan tidak mengubah tata letak `.launchpad` |
| `ISLAND_RESERVED_DESKTOP = 56`, `ISLAND_RESERVED_MOBILE = 48` (`useViewport.ts`; `stageRect.y`, ponsel + `sat`) | `.island` `top: 10px` + `height: 40px` (ponsel `6px` + safe area atas + `36px`); `.launchpad` `--island-space: 56px` (ponsel `48px`) di `padding-top` |
| `MOBILE_MAX = 767` | `@media (max-width: 767px)`. Batas 639 hanya ada di CSS. |
| ruang pulau Tools: `vp.insets.top` + `islandReserve(mobile)` − `EDGE`/`PHONE_EDGE` (`ToolsDesktop`) | `.island` sama dengan Home (`globals.css`, diimpor `tools/main.tsx`) |
| `DOCK_SPACE = 88` (`tools/windows.ts`: dock 64 + 12 + 12) | `.tools-dock` `bottom: calc(12px + env(safe-area-inset-bottom, 0px))` + tinggi dock |
| `clockShift` → `--clock-dy` (ToolsDesktop) | `.tools-desktop.has-window .tools-clock { transform: translateY(var(--clock-dy, 0px)) }` |

- Tepi `.taskbar` dibuat dengan `box-shadow: 0 0 0 1px`, **bukan** `border`. Border 1 px menggeser isi pil sehingga ikon tidak lagi di posisi yang dihitung `tabSlotRect`.
- Sensor `.edge-sensor` lebar 72 px harus sama dengan komentar dan logikanya di App.
- `.screen-arrow` (34×52, `top: 30%`) dan `.tools-zone-btn` (34×52, `top: calc(50% − 46px)`, 6 px dari tepi) diletakkan supaya tidak menutupi header jendela ponsel.
- Probe safe area: `#safe-probe` / `#safe-probe-top` (Home, dibaca `useViewport`) dan `#tools-safe` (Tools). Jangan dihapus.

## 5. Invarian DOM, sesi iframe & memoisasi

- Jendela Home dirender dari `[...state.wins].sort((a, b) => a.session - b.session)`, **bukan** urutan tab. `reorder` dan pindah layar mengubah urutan tab; kalau node DOM ikut berpindah, pointer capture jendela yang sedang diseret putus.
- `key={`${win.id}-${win.session}`}`: `session` naik setiap app dibuka dari keadaan tertutup, jadi membuka ulang saat exit masih berjalan selalu memasang iframe baru. Iframe ber-`key={win.nonce}`, dan hanya Refresh (`refresh`) yang menaikkannya.
- Sesi hanya berakhir lewat `close`. Minimize, `Placement` `'offscreen'`/`'hidden'`, dan intip (`peekTo`) tetap memasang iframe. Jangan menambah render bersyarat di jalur itu.
- `focus` dan `launch` mengabaikan jendela yang sudah dibuang (`isLive`); `activeId` basi tidak boleh membuat tile gagal membuka. Ini dijaga tes reducer dan `tbstale.py`.
- Geometri tidak disimpan di reducer (tes `windows carry no free-form rect any more`). Hanya ada satu `flight`. `settle()` menuntaskan flight app lain; flight app yang sama dilanjutkan dari `visualOf`. `focus` tidak menyentuh flight.
- `StageWindow = memo(StageWindowView, propsEqual)`, dengan rect dibandingkan per nilai (`sameRect`). **Prop baru wajib ditambahkan ke `propsEqual`.**
- `wm` (aksi stabil lewat `actionsRef`) dan callback lewat `useStable` menjaga identitas props, sehingga render App tidak merender ulang semua jendela. `Launchpad` dan `TaskBar` juga ber-memo.
- Seret header (desktop: atur posisi, ponsel: tarik ke bawah `SWIPE_DOWN_MIN` 96), resize Home, dan seret/resize `ToolWindow` ditulis langsung ke style, satu kali per `requestAnimationFrame`. React baru diberi tahu saat dilepas (`dragDrop`, `minimize`, `setCustomSize`, `onBounds`). Garis split memakai pola `splitPending`/`splitRaf`.
- Ukuran jendela dipasang sekali di awal perubahan dan animasinya hanya transform, jadi iframe di-relayout sekali.
- Pegangan DOM yang dipakai skrip, tes browser, atau selector fokus (jangan diganti):
  - Home: `.app-card[data-app]`, `.stage-window.is-placed[data-app]`, `.tb-tab[data-app]`, `.tb-tab[data-min]` (tidak dipakai CSS), `.tl-close`.
  - Tools: `.tool-window[data-win]`, `.tools-folder[data-folder]`, `.dock-item[data-folder="tools"]`, `.calc-input`, `.iv-input`, `.tw-close`.
  - IdeaVault: `[data-key] .iv-card`.
- `// oxlint-disable-next-line react-hooks/exhaustive-deps` disengaja (efek yang hanya boleh jalan sekali atau per kunci tertentu). Menghapusnya memunculkan warning.
- Iframe wajib `title={app.name}`.

## 6. Susunan z-index & stacking context

Home:

| z | Lapisan |
|---|---|
| 0 | `.wallpaper` |
| 10 | `.launchpad` |
| 30 | `.stage-track`, berisi semua jendela. Di dalamnya (inline di StageWindow): lain 20, tampil 30, fokus+perbesar/flight 31, diseret 33. `.rz` 5, `.rz-se/.rz-sw` 6 |
| 32 | `.split-line` (di luar track) |
| 35 | `.edge-sensor`, `.screen-arrow`, `.dock-handle` (pegangan bar tersembunyi, tengah bawah) |
| 36 | `.island` (pulau sistem; `stageRect` menyisakan ruangnya sehingga tidak menutupi jendela) |
| 40 | `.taskbar-slot` |
| 45 | `.icon-flight` |
| 50 | `.ctx-menu` (menu klik kanan, portal ke body) |
| 80 | `.welcome` (layar sambut, portal ke body) |
| 90 | `.gate-backdrop` (portal ke body) |
| 100 | `.spotlight-backdrop` |

Tools:

| z | Lapisan |
|---|---|
| 0 | `.tools-wallpaper` |
| 5 | `.tools-veil` (tirai kedatangan, `pointer-events: none`, diam = opacity 0) |
| 10 | `.tools-desktop` |
| 25 | `.fm-scrim` / `.folder-modal` dengan `.is-below-windows` (folder yang turun saat tool dipilih) |
| 30 | `.tools-stage` (semua `.tool-window`; z tumpuk antarjendela inline dari `PlacedWin.z`; `.tw-rz` 5, sudut 6) |
| 35 | `.tools-zone-nav` |
| 36 | `.island` (pulau sistem, sama dengan Home) |
| 40 | `.tools-dock` |
| 50 | `.fm-scrim`, `.folder-modal` |

Di dalam jendela IdeaVault tidak ada z-index global:

- `.iv-main` memakai `isolation: isolate`, sehingga z di dalamnya (`.iv-upload` z 3, menu Unggah) tidak pernah naik ke atas sheet.
- `.iv-main` diberi `inert` selama sheet atau import terbuka.
- `.iv-sheet-layer` (absolut, `inset: 0`) dirender sesudah `.iv-main`. Snackbar dirender sesudah sheet karena `.iv-sheet-layer ~ .iv-snackbar` bergantung pada urutan itu.

Elemen baru dipilih slotnya dari tabel ini. Jangan di atas 40 kecuali memang menutupi bar/dock, dan jangan di 30–35 bila bisa menghalangi jendela atau sensor.

## 7. Kontrak perilaku & interaksi

- Multitask Bar auto-hide (aturan di `lib/dock.ts`, dipasang lewat `useDock`):
  - Tanpa sesi: tidak ada bar. Ada jendela terlihat: bar menetap dan `BAR_RESERVED` tetap dicadangkan untuk jendela.
  - Jendela terakhir diperkecil: bar turun 600 ms kemudian (220 ms), lalu `.dock-handle` (titik hijau) tampil. Bar naik lagi lewat kursor diam 150 ms di 24 px terbawah, geser ke atas dari tepi bawah, ketuk pegangan, atau fokus keyboard; turun 900 ms setelah kursor/sentuhan pergi.
  - Memulihkan jendela (Spotlight, tab, ikon di halaman) menampilkan bar pada render yang sama, karena `tabSlotRect` menganggap bar menetap.
  - Bar tersembunyi **tidak** `inert` dan tidak `aria-hidden`; ia hanya digeser keluar layar (`.taskbar-slot.is-away`), sehingga Tab tetap sampai ke sana. Hanya fokus `:focus-visible` yang menahan bar terbuka.
  - Tab berdenyut (scale 1 → 1.08 → 1, 200 ms) saat ikon terbang atau jendela yang diperkecil mendarat di sana; reduced motion: tanpa denyut, bar hanya memudar 120 ms.
- Ikon Vault (desktop + mouse/pen, bukan `max-width: 767px` / `pointer: coarse`):
  - Diletakkan lewat `left/top` persen dari area desk, **tanpa transform saat diam**, supaya `restSnapshot` membaca kotak `.app-card-face` yang tepat. Posisi dijepit `clampPos` (kotak 92 px) setiap render, jadi resize/putar layar tidak membawa ikon keluar area.
  - Seret mulai setelah `isDrag` (6 px), ditulis ke `transform` sekali per rAF, React diberi tahu saat dilepas (`onPlace` → simpan). Klik sesudah seret ditelan; di bawah ambang klik membuka app.
  - Urutan DOM tetap urutan app (Lemma → Wishy); posisi visual tidak memengaruhi Tab.
  - App berjalan: `.app-card-icon` (di dalam wajah) terangkat 4 px + titik hijau; wajah tetap diam. Reduced motion: tanpa angkat.
  - Ponsel/layar sentuh: grid `.quick-apps-grid` biasa tanpa seret.
- Home: satu app = satu jendela = satu tab. Satu halaman bar = satu layar, kapasitas `screenCapacity(mobile)`: 4 desktop/tablet, 2 ponsel. Layar adalah potongan urutan tab.
- Tools: kapasitas zona `capacity(mobile)` sama (4/2). Intip zona 24 px ponsel / 54 px desktop (`PEEK`), `shift = lebar − 2·intip − celah`.
- Pintasan Home (`useShortcuts`):
  - `Ctrl/Cmd+K` membuka/menutup Spotlight.
  - `Ctrl+←/→` ganti layar, diabaikan di kolom teks.
  - Bridge iframe satu origin (`attachBridge`) mengabaikan `keydown` yang `defaultPrevented`.
- **Esc berlapis**, yang pertama berlaku menang:
  - Home:
    1. Layar sambut (listener capture + `stopImmediatePropagation`): tombol apa pun, termasuk Esc, hanya menutup sambutan.
    2. Dialog gate (listener capture + `stopImmediatePropagation`) membatalkan pengalihan.
    3. Menu klik kanan atau mode Pindahkan (listener capture + `stopImmediatePropagation`): menutup menu / membatalkan pindah.
    4. Spotlight terbuka → tutup Spotlight.
    5. Selain itu, perkecil jendela terfokus (atau jendela asal iframe) ke tabnya. Esc **tidak pernah** mengakhiri sesi.
  - Tools:
    1. Listener capture IdeaVault: menu Unggah ditutup; `ImportSheet` dibatalkan; sheet detail mengikuti `escAction`: `close-sheet`, `swallow` (sheet masih beranimasi keluar, jadi Esc kedua tidak menembus), atau `hold` (suntingan belum disimpan: sheet ditahan dan diberi tanda).
    2. Semua langkah di atas memanggil `preventDefault`. `ToolsDesktop` mengabaikan `defaultPrevented`, sama seperti `ProjectsContent` yang memakai Esc untuk mengosongkan pencarian.
    3. Modal folder: jika sedang di dalam subfolder (`Media Tools`), kembali ke folder induk (`Python Tools`) dulu; Esc berikutnya menutup modal folder (juga menahan Esc saat sedang menutup).
    4. Jendela terdepan.
  - Handler Esc baru di dalam jendela wajib memanggil `preventDefault` agar tidak ikut menutup jendela.
- Sensor tepi aktif seketika (`pointerType === 'mouse'`, tanpa tombol ditekan), tetapi diam `SENSOR_SETTLE_MS = 450` setelah ganti layar atau seretan dilepas. `lostpointercapture` hanya ditangani bila `e.target === e.currentTarget`.
- History guard ponsel (Tools):
  - Jendela pertama memasang `history.pushState({ toolsWindow: true })`. Back (`popstate`) menutup jendela yang terakhir dibuka.
  - Menutup jendela terakhir dengan × membuang entri itu lewat `history.back()` yang diabaikan (`ignorePop`).
- Fokus:
  - Minimize → tab di bar. Menutup app terakhir → kartunya (`focusEl`).
  - Tools: semua lapisan tertutup → folder pembukanya. Modal ditutup sementara jendela terbuka → ikon dock Tools, atau kolom masukan tool yang dipilih.
- Dihapus permanen: Side Stage Strip dan state `deck` (dijaga tes `state has no deck`), serta morph tutup ke kartu. Jangan dihadirkan lagi.

## 8. Performa, aksesibilitas & transisi halaman

- Animasi hanya `transform` + `opacity` lewat Web Animations API / transisi CSS (compositor). Tidak ada pegas, `clip-path`, atau `border-radius` per frame. Animasi lama di-`cancel()` (`cancelAnimations`) sebelum yang baru.
- **Pengecualian yang disetujui** (jangan diperluas):
  - lebar `.tb-viewport` 380 ms (seperti dock cutefish);
  - `.tool-window` men-transisi `left/top/width/height` 280 ms saat tata letak Tools bergeser (`.is-dragging` mematikannya).
- `data-perf="lite"` dipasang `lib/perfProbe.ts`:
  1. `startPerfProbe` saat load: median 60 frame > 24 ms.
  2. `probeBusy()` saat app pertama dibuka: median 30 frame > max(20 ms, 2,5× interval layar).

  Baca lewat `usePerfLite()` (MutationObserver), jangan dibaca sekali. Lite mematikan grain wallpaper, blur `.glass`, animasi huruf `.ch`, IconFlight, rotasi sapaan, serta animasi dekoratif IdeaVault (`.iv[data-lite]`). Morph jendela tetap jalan. Efek mahal baru ikut dimatikan di lite.
- Ponsel/layar sentuh (`max-width: 767px` atau `pointer: coarse`): `.glass` tanpa `backdrop-filter` dan wallpaper tanpa grain.
- `prefers-reduced-motion`:
  - Pakai `MotionConfig reducedMotion="user"` + `useReducedMotion()`.
  - Jendela cukup crossfade `WINDOW_MORPH.reducedFadeMs` (120 ms), tanpa flight dan tanpa IconFlight. `leaveTo` langsung pindah.
  - Setiap animasi baru butuh cabang JS **dan** blok `@media (prefers-reduced-motion: reduce)`.
- Permukaan baru wajib mengikuti blok `prefers-reduced-transparency`, `prefers-contrast: more`, dan `forced-colors: active` yang sudah ada di `globals.css` dan `tools.css`.
- Perpindahan halaman Home ↔ Tools:
  - `leaveTo()` (`lib/leave.ts`) memasang `body.page-is-exiting` + `html.is-leaving` (latar html jadi tirai lavender → mist, jadi body yang memudar tidak menampilkan putih), lalu pindah setelah `EXIT_MS` 220. Ditambah `@view-transition` di `globals.css`. `clearExitOnRestore()` membuang keduanya.
  - `clearExitOnRestore()` membuang sisa fade saat halaman dipulihkan dari bfcache (`pageshow` `persisted`); dipasang di `ToolsDesktop`. Halaman baru wajib memasangnya juga.
  - Skrip inline di `<head>` `index.html` dan `tools/index.html` menangkap promise `pageswap`/`pagereveal` View Transition yang dibatalkan browser. Jangan dihapus.

## 9. Prosedur menambah

### App baru di Home

1. `src/types/os.ts`: tambahkan id ke union `AppId`.
2. `src/config/apps.config.ts`: isi `id`, `name`, `tagline`, `category`, `url`, `embedMode`. Pakai origin `https://cassieorcasey.github.io` agar bridge keyboard/fokus berfungsi; pakai `'preview-card'` bila situs menolak di-frame. `featured` menentukan urutan di Home.
3. `public/icons/<id>-mark.webp` (dipakai `AppTile`), plus `<id>.webp` seperti app lain.
4. `src/styles/globals.css`: `--swatch-<id>` dan blok `.app-tile[data-app='<id>']` (`--mark`, `--tile-tint`, `--tile-glow`). Warna ditanyakan ke pengguna, jangan dikarang.
5. Bar hanya memuat tab app yang berjalan (maks. `screenCapacity` per halaman), jadi app baru tidak memperlebar bar. Pastikan ikon desktop Vault masih muat dan tidak bertumpuk di `defaultLayout()` (`lib/desk.ts` + tesnya).
6. Perbarui daftar app di README dan `<meta name="description">` di `index.html`, cek Home di tiga lebar, lalu jalankan `npm run check`.

### Project di folder Projects

1. `src/tools/projects.ts`: tambahkan id ke union `Project['id']` dan entrinya (`repo`, `branch`, `version`, `language`, `format`, `demoUrl` atau `null`, `install.windows` / `install.unix` disalin dari README project). Perbarui `projects.test.ts`.
2. `src/styles/globals.css`: blok `.app-tile[data-app='<id>']` (warna ditanyakan ke pengguna). Ikonnya glyph datar duotone di `ProjectTile.tsx` lewat `Glyph` (`kind`, `body` terisi `currentColor` = `--glyph-ink`, `accent` = warna kedua `--glyph-accent`, detail dilubangi lewat `holes`; tanpa bayangan, kedalaman, kilap, atau gradasi). Gerak hover/sentuh: tambahkan keyframes `.glyph[data-glyph='<id>'].is-poked .glyph-move` di `tools.css` (dipicu `tools/poke.ts`).
3. README dibaca saat detail dibuka. Jangan memasukkan HTML README tanpa melewati `render()` di `Readme.tsx`.

### Tool baru di folder Python Tools

1. `src/tools/tools.ts`: tambahkan id ke union `Runnable['id']` dan entri `runnables` (`id`, `name`, `tagline`, `size`). Folder menampilkan maksimal 4 ikon mini (grid 2×2).
2. Logika murni di `src/tools/<id>.ts` + `<id>.test.ts` (`CORE_URL`, `CORE_FILES`; kunci storage lewat `toolStorageKey` di `src/tools/storage.ts`).
3. Bila memakai Python: worker module **baru** `<id>.worker.ts` (impor `PYODIDE_URL` dari `localkey.ts`) + `<id>Engine.ts` dengan pola `ensure*` / `subscribe*` / `*Status` / `retry*`. Jangan berbagi worker dengan tool lain.
4. Komponen native `<Nama>Tool.tsx`, dirender `ToolWindowFor` di `ToolsDesktop.tsx`. Bila fokus awal bukan tombol tutup, tambahkan selector-nya di efek fokus `ToolsDesktop` (lihat `.calc-input` / `.iv-input`).
5. Esc internal wajib `preventDefault` (§7). Lapisan di dalam jendela memakai `isolation` lokal, bukan z global.
6. Blok warna `.app-tile[data-app='<id>']` dan entri `projects.ts` bila juga punya perkenalan (memicu "Run it here").
7. Perbarui README (tabel Python Tools) dan `<meta name="description">` di `tools/index.html`.

## Konvensi bahasa

Komentar kode, `aria-label`, `title`, teks `sr-only` dan pesan UI ditulis dalam bahasa Indonesia (contoh: "Perkecil ke bar", "Muat ulang"). Nama tes Vitest berbahasa Inggris, mengikuti yang ada. Warna, teks dan susunan Home tidak diubah tanpa diminta.

## Git: commit & push (wajib)

Berlaku untuk semua agent dan semua perubahan, sekecil apa pun.

1. **Sebelum commit & push, tanya dulu** ke pengguna: mau commit & push sendiri, atau agent yang melakukannya? Tunggu jawabannya.
2. Bila pengguna memilih sendiri: jangan jalankan `git commit` atau `git push`. Cukup sebutkan file yang berubah.
3. Bila agent yang melakukannya: **tanya lagi mau diisi apa pesan commit-nya**, lalu pakai pesan itu persis. Jangan mengarang pesan, dan jangan commit sebelum dijawab.
4. Persetujuan hanya berlaku untuk commit & push saat itu. Untuk perubahan berikutnya, tanya lagi.
5. Branch kerja: **`octopath`**. Semua commit dan push masuk ke `octopath` (`git push -u origin octopath`), bukan ke branch lain. Gabung ke `main` hanya bila pengguna memintanya: fast-forward (`git merge-base --is-ancestor origin/main HEAD`, lalu `git push origin HEAD:main`), tanpa force push.

### Identitas (bila agent yang commit & push)

Author **dan** committer harus `cassieorcasey <sheishirorakki@gmail.com>`. Atur di repo ini (tanpa `--global`):

```bash
git config user.name "cassieorcasey"
git config user.email "sheishirorakki@gmail.com"
git commit -m "<pesan dari pengguna>"
git log -1 --format='%an <%ae> | %cn <%ce>'
```

Variabel lingkungan `GIT_AUTHOR_*` dan `GIT_COMMITTER_*` mengalahkan `git config`. Bila `git log` menampilkan identitas lain, hapus variabel itu, jalankan `git commit --amend --reset-author --no-edit` pada commit yang belum di-push, lalu periksa lagi sebelum push.

### Verifikasi lewat API GitHub (wajib, setelah push)

Jalankan untuk setiap commit yang baru di-push (ganti `HEAD` dengan SHA lain bila lebih dari satu):

```bash
gh api "repos/cassieorcasey/csOS/commits/$(git rev-parse HEAD)" --jq '[.author.login, .committer.login, .commit.author.email, .commit.committer.email]'
```

Hasil yang benar:

```json
["cassieorcasey","cassieorcasey","sheishirorakki@gmail.com","sheishirorakki@gmail.com"]
```

`author.login` harus `cassieorcasey` (id akun 217584528). Tanpa `gh`, pakai `GET https://api.github.com/repos/cassieorcasey/csOS/commits/<sha>` (repo privat perlu autentikasi) atau tool `get_commit` bila tersedia.

Laporkan hasilnya ke pengguna. Bila tidak cocok, atau API tidak bisa diakses, katakan apa adanya dan jangan menyebutnya terverifikasi. Jangan rewrite history atau force push tanpa izin.
