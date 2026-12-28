#!/usr/bin/env python3
"""
Re-takes the preview images in assets/previews from the live portals.

  pip install playwright pillow && playwright install chromium
  python scripts/capture_previews.py                 all 35 portals
  python scripts/capture_previews.py cns5-audit ...   only the named ones (the last part of the live URL)

Each page is opened at 1360 x 850 and scrolled to its largest chart, map or viewer. A few portals need a click first.
Look at the results before committing them.
"""

import asyncio
import io
import re
import sys
from pathlib import Path

from PIL import Image
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "previews"
CLICK_FIRST = {
    "3D_Neurosurgical_Atlas": "Open Desktop Atlas",
    "Histology_FM_Portal": "Just explore with demo data",
    "Remote_Dicom_Viewer": "Open Local DICOM Sandbox",
    "open-cranio-plan": "Open 3D Trajectory",
    "open-neurophys": "Waveform",
}
KEEP_TOP = {"3D_Neurosurgical_Atlas", "Histology_FM_Portal", "open-awake-map", "open-neuroscores", "cns5-audit", "brain_trials_finder"}
FRAME_LARGEST = """() => {
  let best = null, area = 0;
  for (const el of document.querySelectorAll('canvas, svg, .leaflet-container')) {
    const r = el.getBoundingClientRect();
    const a = Math.min(r.width, 900) * Math.min(r.height, 700);
    if (r.width > 240 && r.height > 180 && r.top + scrollY < 5200 && a > area * 1.25) { area = a; best = el; }
  }
  if (!best) return;
  const r = best.getBoundingClientRect();
  scrollTo({ top: Math.max(0, r.top + scrollY - Math.max(90, (850 - Math.min(r.height, 720)) / 2)), behavior: 'instant' });
}"""


async def capture(browser, slug, limit):
    async with limit:
        page = await browser.new_page(viewport={"width": 1360, "height": 850})
        try:
            await page.goto(f"https://prazg.github.io/{slug}/", timeout=60_000)
            await page.wait_for_timeout(8_000)
            if slug in CLICK_FIRST:
                try:
                    await page.get_by_text(CLICK_FIRST[slug]).first.click(timeout=8_000)
                    await page.wait_for_timeout(12_000)
                except Exception:
                    print(f"{slug}: could not find '{CLICK_FIRST[slug]}', using the page as it opened")
            if slug not in KEEP_TOP and not slug.startswith("Nepal_"):
                await page.evaluate(FRAME_LARGEST)
                await page.wait_for_timeout(2_000)
            shot = Image.open(io.BytesIO(await page.screenshot())).convert("RGB")
            shot.resize((1040, 650), Image.LANCZOS).save(OUT / f"{slug.lower()}.webp", "WEBP", quality=70, method=6)
            print(f"{slug}: saved")
        finally:
            await page.close()


async def main():
    data = (ROOT / "js" / "portalData.js").read_text(encoding="utf-8")
    slugs = list(dict.fromkeys(re.findall(r"liveUrl: 'https://prazg\.github\.io/([^/']+)/'", data)))
    wanted = sys.argv[1:] or slugs
    limit = asyncio.Semaphore(4)
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--enable-webgl", "--ignore-gpu-blocklist"])
        await asyncio.gather(*(capture(browser, slug, limit) for slug in wanted))
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
