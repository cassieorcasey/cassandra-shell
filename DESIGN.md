# DESIGN.md — csOS (`cskarpathy`)

> **Arah Desain Resmi**: **Ceramic Mist × Spatial Craft**
> **Status**: Spesifikasi visual acuan untuk Home (`index.html`), Tools Desktop (`tools/index.html`), dan seluruh tool native di `src/tools/`.
> **Format**: Standar 9 bagian Google Stitch / `awesome-design-md`.
> **Verifikasi Kontras**: Seluruh pasangan warna di dokumen ini telah diuji lolos WCAG AA (teks normal ≥ 4.5:1) dan 12/12 invarian [`src/tools/palette.test.ts`](./src/tools/palette.test.ts).

---

## 1. Visual Theme & Atmosphere

Bayangkan objek keramik matte yang dipoles halus di bawah cahaya pagi berkabut — bukan kaca bening yang silau dan bukan kertas datar yang kaku. Setiap komponen punya massa ringan yang menyenangkan saat disentuh, dengan **kilau tepi atas (*top specular rim*) `1px`** dan **ruang melingkar yang ramah**.

- **Tujuan arsitektural**: Menyatukan bahasa **Home** (`cskarpathy`) dan **Tools Desktop** (`/tools/`) ke dalam **satu DNA OS yang kohesif** — terinspirasi ketenangan Apple HIG, keanggunan lapisan Cutefish OS, serta sistem *tonal nesting* Material 3 yang sudah dipakai oleh IdeaVault (`src/tools/ideavaultTheme.ts`).
- **Suasana & kepadatan**: Sejuk, tenang, taktil, sedikit *playful* lewat gerak fisik glyph (`src/tools/poke.ts`) dan *morph* jendela mulus (`EASE = cubic-bezier(0.16, 1, 0.3, 1)`).
- **Keseimbangan tema**: Light & Dark otomatis mengikuti `prefers-color-scheme` dan fungsi CSS `light-dark()`. Tidak ada toggle manual di dalam pulau sistem.

---

## 2. Color Palette & Roles

Palet menyeimbangkan biru-abu mineral (*ceramic slate*) dengan aksen **Slate Iris** (`--paper-accent`) untuk kontrol utama dan **Terracotta Clay** (`--rose-clay`) untuk stempel Chop/Sift serta peringatan risiko.

### A. Token Utama & Home (`globals.css`, `suite.css`)

| Semantic Token | Light Hex | Dark Hex | Rasio Kontras (L / D) | Peran Fungsional |
|---|---|---|---|---|
| `--paper-bg` | `#f4f6f8` | `#131720` | Kanvas | Kanvas porselen sejuk (L) / obsidian matte (D) |
| `--paper-surface` | `#e9edf2` | `#1b212d` | Permukaan | Wadah tonal, dock pill, track tab, panel panggung, *proof tray* |
| `--paper-subtle` | `#dfe5ee` | `#242c3c` | Hover | Hover tab/tombol sekunder & latar tonal tipis |
| `--paper-raised` | `#ffffff` | `#242c3c` | Keramik timbul | Jendela, kartu dalam, tombol taktil, pulau sistem |
| `--paper-border` | `#d8e0ea` | `#2c3648` | — | Garis tepi lembut bila diperlukan (non-dekoratif) |
| `--paper-border-strong` | `#bcc8d8` | `#3f4c63` | — | Border fokus sekunder & garis putus angka *scrub* |
| `--paper-ink` | `#1a2230` | `#ebf0f7` | 14.74:1 / 15.66:1 | Teks utama, jam desktop, angka KPI, nama folder |
| `--paper-ink-2` | `#3a485e` | `#b8c4d6` | 8.55:1 / 10.17:1 | Subjudul, lead, isi kartu, label kontrol |
| `--paper-ink-3` | `#58687f` | `#8a9ab3` | 5.24:1 / 6.28:1 | Caption, marginalia, meta (`4.83` / `5.65` di atas `--paper-surface`) |
| `--paper-accent` | `#465678` | `#b8c9e8` | 6.77:1 / 10.72:1 | **Slate Iris**: CTA primer, tab aktif, tombol fokus, slider |
| `--paper-accent-ink` | `#f7f9fc` | `#131720` | 6.96:1 / 10.72:1 | Teks di atas `--paper-accent` |
| `--rose-clay` | `#8f4a43` | `#f2ada4` | 6.00:1 / 9.64:1 | **Terracotta Clay**: stempel Chop/Sift, batas risiko > 5% di Vertex |
| `--signal` | `#1d7258` | `#84d6b8` | 5.38:1 / 10.50:1 | Hijau mineral untuk worker ready & entropi kuat |

### B. Desktop Tools, Lanskap & Tangga Tonal (`tools.css`, `workspace-folder.css`, `palette.ts`)

Target nilai sinkron untuk `MIST` di `src/tools/palette.ts` (seluruh 12 pengecekan `palette.test.ts` LOLOS):

| Semantic Token | Light Hex | Dark Hex | Verifikasi |
|---|---|---|---|
| `--tw-sky-top` | `#f6f8fb` | `#131720` | Puncak langit wallpaper `/tools/` (`glyphInk` di atas langit = `8.96:1`) |
| `--tw-sky-bottom` | `#e0e7f0` | `#1c2433` | Cakrawala bawah wallpaper |
| `--tw-sun` | `#ffffff` | `#2d384d` | Cakram matahari lembut |
| `--tw-hill-3 / 2 / 1` | `#d2dbe8` / `#c3cfe0` / `#b4c3d8` | `#232c3d` / `#1c2433` / `#161c28` | Bukit makin gelap belakang → depan (`1.40 < 1.58 < 1.79`) |
| `--icon-bg` | `#dde5f0` | `#283244` | Latar ubin squircle `ProjectTile` |
| `--glyph-ink` | `#344663` | `#dde6f4` | `7.51:1` di atas tile (L), `12.83:1` di atas card dark (D) |
| `--glyph-accent` | `#859ab8` | `#91a6c7` | Rasio quiet accent `glyphInk / glyphAccent = 3.32` (> `1.8`) |
| `--mist-1 / 2 / 3` | `#eef1f6` / `#e3e8f0` / `#d3dce9` | `#1b212d` / `#242c3c` / `#2d384d` | Kontras ink L: `14.10 / 12.97 / 11.54` · D: `14.09 / 12.22 / 10.28` |
| `--veil-lavender` → `--veil-mist` | `#eff2f7` → `#dde5f0` | `#181e2a` → `#1e2636` | Tirai transisi *"Kabut terangkat"* Home ↔ Projects |

### C. Sub-Tema Khusus Tool (Terisolasi per Jendela)

- **IdeaVault (`[data-win='ideavault']`)**: Memakai sistem Material 3 dari `src/tools/ideavaultTheme.ts` (`light-dark()`) dengan `IV_SHAPE`: `field: 28px`, `card: 16px`, `chip: 8px`, `fab: 16px`, `sheet: 28px`; state layer: `hover 8%`, `focus 10%`, `pressed 10%`.
- **Chop & Sift (`:is([data-win='chop'], [data-win='sift'])`)**: Memakai aksen `--rose-clay` (`#8f4a43` / `#f2ada4`) sebagai tinta stempel, dengan varian soft `rgba(143, 74, 67, 0.12)` (L) / `rgba(242, 173, 164, 0.16)` (D).
- **LocalKey, Calculator, Vertex**: Mengikuti tangga tonal `--mist-1 / 2 / 3` dan `--paper-accent` (*Slate Iris*).

---

## 3. Typography Rules

Menggunakan ketiga Google Fonts yang sudah dimuat di `index.html` dan `tools/index.html` (tanpa menambah beban jaringan baru):

- **Primary OS & Display (`--font-body`)**: `'Bricolage Grotesque', system-ui, sans-serif` (`400–700`) sebagai suara utama dan seragam dari Island, Hero, Folder, Jam, hingga isi seluruh 6 tool.
- **Poetic Accent (`--font-serif`)**: `'Fraunces', Georgia, serif` (italic/soft) khusus kalimat sapaan, kutipan marginalia, dan catatan artikel *Dossier* — agar sisi editorial manusiawi `csOS` tetap terasa.
- **Mono & Data (`--font-mono`)**: `'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace` (`400–600`) untuk kode, password, ekspresi matematika, badge versi (`Chipper 1.0`, `Sigma 0.1.0`, `Neuron 1.5`, `Vector 0.1.0`, `Slice 2.0-beta.1`, `Basalt 1.5.0`), dan toggle `EN | ID`.

| Peran | Font | Ukuran | Weight | Line Height / Tracking |
|---|---|---|---|---|
| Jam Desktop (`/tools/`) | Bricolage Grotesque | `clamp(64px, 14vw, 114px)` | `600` | `0.92` / `-0.045em`, `tabular-nums` |
| Hero H1 (`.suite-h1`) | Bricolage Grotesque | `clamp(2.2rem, 4.6vw, 3.3rem)` | `600` | `1.06` / `-0.03em` |
| Judul Proyek Featured | Bricolage Grotesque | `clamp(22px, 4vw, 28px)` | `700` | `1.12` / `-0.025em` |
| Window Title (`.tw-title`) | Bricolage Grotesque | `14px` | `700` | `1.2` |
| Card Title | Bricolage Grotesque | `15.5–17px` | `600–700` | `1.25` |
| Body Copy | Bricolage Grotesque | `14–15px` (Home) / `13.5px` (Tools) | `400–500` | `1.45–1.58` |
| Marginalia / Notes | Fraunces Italic | `0.875–0.9rem` | `400` | `1.6` |
| Badge / Mono Data | JetBrains Mono | `11–12px` | `600` | `1.3` / `0.03–0.06em` |

---

## 4. Component Stylings

- **System Island (`.island`)**: Kapsul keramik *specular* `position: fixed; top: 10px; height: 40px` (`38px` mobile), `padding: 3px`, `border-radius: 9999px`, `background: var(--paper-raised)` (desktop boleh translucent `90%` + `blur(12px)`), `box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 4px 18px -6px rgba(26, 34, 48, 0.12)`. Berisi `Home | Projects`, pemisah `1px × 18px`, dan `EN | ID`. Tab aktif = pill solid `--paper-accent` + `--paper-accent-ink`.
- **Top Veil (`.suite-top-veil`)**: Gradasi `64px` (`56px` mobile) dari `--paper-bg` ke transparan.
- **Buttons**:
  - Primary (`.suite-btn--primary`): pill `9999px`, `min-height: 44px`, padding `0 22px`, `--paper-accent`, *inner rim* `inset 0 1px 0 rgba(255, 255, 255, 0.22)`. Hover: `translateY(-1px) scale(1.01)`. Active: `scale(0.97)`.
  - Secondary / Tactile Control (`.suite-btn--secondary`, `.tw-close`, `.fm-close`, `.fm-back`, `.pp-back`): gradasi halus `--paper-raised` → `--paper-surface`, bevel bawah `1.5px`, kilau atas `1px`.
- **Stage Showcase Panel (Home)**: Panel keramik matte besar (`border-radius: 28px`, `background: var(--paper-surface)`, padding `clamp(20px, 3vw, 32px)`) berisi kartu dalam `--paper-raised` (`border-radius: 20px`) untuk kalimat interaktif dan *proof surface*.
- **Explorable Scrub Number (`.explorable-num`)**: Inline token `border-radius: 8px`, latar `--paper-surface`, garis bawah `1.5px dashed var(--paper-border-strong)`, `tabular-nums`, `cursor: ew-resize`, `touch-action: none`.
- **ProjectTile Squircle (`.project-tile.app-tile`)**: `border-radius: 22.5%`, tanpa border, latar `--icon-bg`, kilau permukaan lembut di light mode (`linear-gradient(155deg, rgba(255, 255, 255, 0.35), transparent 60%)`), glyph SVG duotone datar dengan animasi `src/tools/poke.ts`.
- **Folder Card (`.tools-folder-card`)**: Kotak `1:1`, `clamp(112px, 16vw, 148px)`, `border-radius: 28px`, latar `--paper-surface` (atau `--icon-bg` untuk folder tunggal Model Tools), slot grid `2×2` berukuran `44px`, `gap: 10px`, `border-radius: 11px`.
- **Floating Dock (`.tools-dock`)**: Pill `height: 64px`, `border-radius: 9999px`, `DOCK_SPACE = 88px`. Transisi folder ↔ dock lewat FLIP `flyFolders` (`420ms`).
- **ToolWindow (`.tool-window`)**: `border-radius: 26px`, latar `--paper-raised` (L) / `--paper-surface` (D), header 3 kolom (`44px 1fr 44px`), *tonal nesting* di dalamnya tanpa border tebal ganda. Handle resize 5 sisi (`.tw-rz`).
- **Inputs & Recess (`.pp-search`, textarea)**: `border-radius: 9999px` (pencarian) atau `16–20px` (area teks), latar cekung `--paper-surface` dengan `inset 0 1.5px 4px -1px rgba(26, 34, 48, 0.08)` dan focus ring `2px solid var(--paper-accent)`.

---

## 5. Layout Principles

- **Hukum Radius Konsentris (*Nested Concentric Radii*)**: Selalu jaga rumus:
  $$R_{\text{dalam}} = R_{\text{luar}} - \text{padding}$$
  - Contoh: `ToolWindow` `26px` − padding `8px` = Kartu dalam `18px`.
  - Contoh: `Stage Panel` `28px` − padding `8–10px` = Kartu dalam `18–20px`.
  - Contoh: `Folder Card` `28px` − jarak tepi ≈ Slot mini `11px`.
- **Container Home (`.suite-wrap`)**: `width: min(1040px, calc(100% - 2 * clamp(16px, 4vw, 48px)))`, terpusat, `scrollbar-gutter: stable both-edges`.
- **Safe Area & Ruang Pulau**:
  - Desktop: `ISLAND_RESERVED_DESKTOP = 56px`.
  - Mobile (`≤ 767px`): `ISLAND_RESERVED_MOBILE = 48px` + `env(safe-area-inset-top)`.
  - Ruang dock Tools: `DOCK_SPACE = 88px`.
- **CLS = 0**: Tinggi `.stage-body` dikunci (`min-height: 400px` desktop, `680px` `< 960px`, `720px` `≤ 767px`).

---

## 6. Depth & Elevation

| Tingkat | Bentuk Fisik | Implementasi |
|---|---|---|
| **L0 — Horizon** | Latar Home / Lanskap bukit Tools | Gradient langit lembut tanpa noise berat |
| **L1 — Recessed Tray** | Area input, slot folder, track tab | `inset 0 1.5px 4px -1px rgba(26, 34, 48, 0.08)` |
| **L2 — Ceramic Surface** | Panel panggung, kartu tonal dalam jendela | Tonal solid `--paper-surface` tanpa shadow berat |
| **L3 — Raised Ceramic** | Folder card, tombol bulat, kartu dalam | `inset 0 1px 0 rgba(255, 255, 255, 0.92), 0 8px 22px -10px rgba(26, 34, 48, 0.14)` (gelap: rim `rgba(235, 240, 247, 0.10)`) |
| **L4 — Island & Dock** | Chrome sistem mengambang | `0 12px 30px -10px rgba(26, 34, 48, 0.16)` |
| **L5 — Active Window / Modal** | `.tool-window`, `.folder-modal`, `.dossier-drawer` | `0 28px 64px -16px rgba(20, 28, 44, 0.22)` (gelap: `0 28px 64px rgba(0, 0, 0, 0.58)`) |

**Skala Z-Index Resmi** (sinkron dengan `AGENTS.md`):
- Home: `0` background → `10` konten → `34` top veil → `36` island → `50+` drawer/overlay.
- Tools: `0` wallpaper → `5` arrival veil → `10` desktop → `25` folder modal turun → `30` stage/windows → `35` zone nav → `36` island → `40` dock → `50` folder modal.

---

## 7. Do's and Don'ts

**Do:**
- Patuhi hukum *concentric radius* ($R_{\text{dalam}} = R_{\text{luar}} - \text{padding}$).
- Gunakan **Web Animations API** (`transform` & `opacity`, `EASE = cubic-bezier(0.16, 1, 0.3, 1)` dari `src/config/motion.ts`) untuk morph jendela (`280ms`), tutup (`220ms`), zona (`420ms`), FLIP dock (`420ms`), dan kedatangan *"Kabut terangkat"* (`src/tools/arrival.ts`).
- Beri *inner top rim* `1px` terang di light mode, dan sangat tipis (`10–12%`) di dark mode.
- Matikan `backdrop-filter` di mobile (`≤ 767px` / `pointer: coarse`), saat `data-perf="lite"`, dan saat `prefers-reduced-transparency: reduce`.
- Sediakan selalu cabang `prefers-reduced-motion: reduce`, `prefers-contrast: more`, dan `forced-colors: active`.
- Gunakan `tabular-nums` pada setiap angka interaktif, jam, entropi, dan KPI.

**Don't:**
- Jangan memadukan border luar tebal `2px` di atas elemen yang sudah punya shadow lembut — pilih tonal + rim.
- Jangan memakai `#ffffff` murni sebagai latar kanvas halaman; simpan `#ffffff` khusus untuk permukaan terangkat di atas `#f4f6f8`.
- Jangan menambahkan lampu lalu lintas macOS di header jendela atau toggle dark mode di dalam `.island`.
- Jangan menghapus animasi mikro `poke.ts` pada glyph (selalu lindungi dengan `prefers-reduced-motion`).
- Jangan mencampur sudut tajam (`4px`) di samping kartu squircle (`26–28px`).
- Jangan menggeser `border-width` pada `.taskbar` atau `.tools-dock` (jaga kopling geometri JS ↔ CSS di `AGENTS.md` §4).

---

## 8. Responsive Behavior

| Breakpoint | Perilaku |
|---|---|
| `≥ 960px` (Desktop) | Panel keramik Home 2 kolom; margin plate luar terlihat; jendela Tools dapat diseret/di-resize bebas; hingga 4 jendela per zona |
| `768–959px` (Tablet) | Panel keramik menjadi 1 kolom vertikal dengan *proof surface* di bawah kontrol; marginalia memakai `border-left` lembut; `.stage-body` `min-height: 680px` |
| `≤ 767px` (Mobile) | Island kompak `38px` (`--island-space: 48px`); `backdrop-filter` dimatikan; radius jendela `20px`; seluruh target sentuh minimal `44px × 44px`; *drawer* menjadi bottom sheet (`border-radius: 24px 24px 0 0`, `max-height: 88dvh`); kapasitas zona Tools jadi 2; panah `.tools-zone-btn` (`34×52`) muncul |
| `≤ 480px` (Small Phone) | Byline Hero disusun vertikal (`.byline-dot` disembunyikan); `.colophon-kbd` disembunyikan; padding KPI dirapatkan |

---

## 9. Agent Prompt Guide

### Quick Token Reference
- **Canvas**: `#f4f6f8` (L) / `#131720` (D)
- **Tonal Surface**: `#e9edf2` (L) / `#1b212d` (D)
- **Raised Ceramic**: `#ffffff` (L) / `#242c3c` (D)
- **Ink**: `#1a2230` (L) / `#ebf0f7` (D)
- **Primary Accent (Slate Iris)**: `#465678` (L) / `#b8c9e8` (D)
- **Stamp / Risk Accent (Terracotta Clay)**: `#8f4a43` (L) / `#f2ada4` (D)
- **Signal Mineral**: `#1d7258` (L) / `#84d6b8` (D)
- **Fonts**: `Bricolage Grotesque` (OS & UI) · `Fraunces` (editorial italic) · `JetBrains Mono` (data/code)
- **Radii**: Island/Buttons `9999px` · Stage Panel `28px` · Window `26px` · Folder `28px` · Inner Card `18–20px` · Tile `22.5%`
- **Motion Curve**: `cubic-bezier(0.16, 1, 0.3, 1)`

### Ready-to-Use Prompt
> Desain komponen/halaman untuk **csOS (`cskarpathy`)** mengikuti `DESIGN.md` (**Ceramic Mist × Spatial Craft**): kanvas porselen sejuk `#f4f6f8` (gelap `#131720`), wadah tonal matte `#e9edf2` (gelap `#1b212d`), kartu keramik timbul `#ffffff` (gelap `#242c3c`) dengan *top specular rim* `inset 0 1px 0 rgba(255,255,255,0.9)`, dan aksen Slate Iris `#465678` (`#b8c9e8` di gelap). Patuhi radius konsentris (panel `28px`, jendela `26px`, kartu dalam `18–20px`, pill `9999px`, ikon squircle `22.5%`). Gunakan `Bricolage Grotesque` sebagai suara utama OS, `Fraunces` italic untuk marginalia, dan `JetBrains Mono` (`tabular-nums`) untuk data. Hormati `prefers-reduced-motion`, `prefers-contrast: more`, `forced-colors: active`, serta matikan `backdrop-filter` di mobile/`data-perf="lite"`.

### Checklist Penyelarasan Kode (Saat Diterapkan ke `src/`)
1. Sinkronkan `src/tools/palette.ts` (`MIST`) dengan tabel §2B, lalu jalankan `npx vitest run src/tools/palette.test.ts`.
2. Selaraskan `--paper-*`, `--mist-*`, `--glyph-*`, `--tw-*`, dan `--icon-bg` secara serempak di `src/styles/globals.css`, `src/styles/tools.css`, dan `src/styles/workspace-folder.css` (hindari drift antara `globals.css` dan `palette.ts`).
3. Terapkan sudut konsentris (`28px` panel panggung, `26px` `.tool-window`, `18–20px` kartu dalam) serta aksen `--rose-clay` pada Chop/Sift di `src/styles/suite.css` dan `src/styles/tools.css`.
4. Verifikasi penuh lewat `npm run check` (`lint` + `test` + `build`).
