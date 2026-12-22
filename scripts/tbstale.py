"""Uji tetap: tile tetap membuka jendela setelah jendela ditutup saat iframe-nya memegang fokus.

Reproduksi bug "ikon terbang tanpa jendela" (activeId basi): buka Synthesis, tekan tutup, lalu
selama jendela memudar di tempat (exit StageWindow) fokus kembali ke iframe-nya, seperti di
iPhone. useIframeFocus lalu memanggil wm.focus untuk jendela yang sudah dibuang. Sesudah itu
setiap ketukan tile harus menghasilkan tepat 1 jendela dan 1 tab. Diulang 3 siklus, sekali
dengan gerak normal dan sekali dengan prefers-reduced-motion: reduce.

Fokus iframe dipicu manual (iframe.focus() + event blur di window, yang biasanya dikirim browser
saat fokus masuk iframe). WebKit tidak diuji; alur persis iPhone tetap perlu dicoba di perangkat.

Pakai: jalankan `npm run dev` dulu, lalu
    python scripts/tbstale.py [URL]        (bawaan: http://localhost:5173/csOS/)
Butuh: pip install playwright && python -m playwright install chromium
Keluar dengan kode 1 bila ada siklus yang gagal.
"""

import sys

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5173/csOS/"
APP = "synthesis"
CYCLES = 3

TILE = f'.app-card[data-app="{APP}"]'
WIN = f'.stage-window[data-app="{APP}"]'
PLACED = f'.stage-window.is-placed[data-app="{APP}"]'
TAB = f'.tb-tab[data-app="{APP}"]'

# Tutup lewat tombol, lalu langsung (jendela masih memudar) kembalikan fokus ke iframe-nya.
CLOSE_AND_REFOCUS = """(sel) => {
  const btn = document.querySelector(sel + ' .tl-close');
  if (!btn) return null; // siklus sebelumnya gagal membuka jendela: langsung ketuk tile lagi
  btn.click();
  const f = document.querySelector(sel + ' iframe');
  if (!f) return false;
  f.focus();
  window.dispatchEvent(new Event('blur'));
  return document.activeElement === f;
}"""


def counts(page):
    return page.locator(WIN).count(), page.locator(TAB).count(), page.locator(PLACED).count()


def run(browser, motion: str) -> int:
    """Jalankan CYCLES siklus dengan prefers-reduced-motion = `motion`; kembalikan jumlah gagal."""
    failures = 0
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, reduced_motion=motion)
    page = ctx.new_page()
    page.goto(URL)
    page.locator(TILE).wait_for()

    page.locator(TILE).tap()
    page.locator(PLACED).wait_for()
    page.wait_for_timeout(1000)
    print(f"[{motion}] buka: jendela/tab/tampil={counts(page)}")

    for i in range(1, CYCLES + 1):
        refocused = page.evaluate(CLOSE_AND_REFOCUS, WIN)
        page.wait_for_timeout(1000)  # exit 220 ms selesai + polling fokus (200 ms) sempat jalan
        after_close = counts(page)

        page.locator(TILE).tap()
        page.wait_for_timeout(1200)
        wins, tabs, placed = counts(page)
        ok = wins == 1 and tabs == 1 and placed == 1
        failures += not ok
        print(
            f"[{motion}] siklus {i}: iframe direbut fokus={refocused}, sesudah tutup={after_close}, "
            f"sesudah ketuk: jendela={wins} tab={tabs} tampil={placed} -> {'OK' if ok else 'GAGAL'}"
        )
    ctx.close()
    return failures


def main() -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        failures = run(browser, "no-preference") + run(browser, "reduce")
        browser.close()
    print("LULUS" if failures == 0 else "GAGAL")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
