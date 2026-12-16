// oxlint-disable -- Throwaway spike code that never ships, so style rules are off.
import { chromium, firefox, webkit } from "@playwright/test";
const BASE = process.env.BASE_URL ?? "http://localhost:3669";
const out = {};
for (const [name, type] of Object.entries({ firefox, chromium })) {
  try {
    const browser = await type.launch();
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
    });
    await page.goto(`${BASE}/data-grid-row-height?mode=predict&rows=10000`);
    await page.waitForFunction(
      () => window.__spike && document.querySelector("[data-slot=spike-row]"),
      null,
      { timeout: 300000 },
    );
    await page.evaluate(() => window.__spike.settle(20));
    await page.addStyleTag({
      content:
        "[data-slot=data-grid-cell-content]{overflow-wrap:break-word !important}",
    });
    const r = await page.evaluate(() =>
      window.__spike.accuracy({ sample: 3000 }),
    );
    out[name] = { ua: await page.evaluate(() => navigator.userAgent), ...r };
    console.log(
      name,
      r.cellExactPct,
      r.rowExactPct,
      r.rowMaxError,
      JSON.stringify(r.byKind),
      JSON.stringify(r.misses.slice(0, 4)),
    );
    await browser.close();
  } catch (error) {
    console.log(name, "failed", error.message.split("\n")[0]);
  }
}
(await import("node:fs")).writeFileSync(
  process.argv[2],
  JSON.stringify(out, null, 2),
);
