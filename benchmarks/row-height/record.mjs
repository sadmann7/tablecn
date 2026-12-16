// oxlint-disable -- Throwaway spike code that never ships, so style rules are off.
import { chromium } from "@playwright/test";
import { mkdirSync, renameSync } from "node:fs";
const BASE = process.env.BASE_URL ?? "http://localhost:3669";
const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const CURSOR = `(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:99999;width:18px;height:18px;border-radius:50%;background:rgba(239,68,68,.6);border:2px solid #fff;pointer-events:none;transform:translate(-50%,-50%);left:-50px;top:-50px;transition:width .1s,height .1s'; document.addEventListener('mousemove', e => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; }, true); document.addEventListener('mousedown', () => { d.style.width = d.style.height = '28px'; }, true); document.addEventListener('mouseup', () => { d.style.width = d.style.height = '18px'; }, true); document.addEventListener('DOMContentLoaded', () => document.body.appendChild(d)); })()`;

for (const mode of ["measure", "predict"]) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir: OUT, size: { width: 1280, height: 800 } },
  });
  await context.addInitScript(CURSOR);
  const page = await context.newPage();
  await page.goto(`${BASE}/data-grid-row-height?mode=${mode}&rows=10000`);
  await page.waitForFunction(
    () => window.__spike && document.querySelector("[data-slot=spike-row]"),
    null,
    { timeout: 300000 },
  );
  await page.evaluate(() => window.__spike.settle(30));
  const box = await page.locator("[data-slot=spike-scroll]").boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 300);
  await page.waitForTimeout(800);
  for (let i = 0; i < 40; i++) {
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(800);
  // Drag the scrollbar thumb to the middle.
  await page.evaluate(() => {
    const el = document.querySelector("[data-slot=spike-scroll]");
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
  });
  await page.waitForTimeout(1200);
  for (let i = 0; i < 40; i++) {
    await page.mouse.wheel(0, -700);
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(1000);
  if (mode === "predict") {
    const handle = page.locator("[data-slot=spike-resize-handle]").nth(1);
    const h = await handle.boundingBox();
    await page.mouse.move(h.x + 4, h.y + h.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 30; i++) {
      await page.mouse.move(h.x + 4 - i * 5, h.y + h.height / 2);
      await page.waitForTimeout(30);
    }
    for (let i = 29; i >= 0; i--) {
      await page.mouse.move(h.x + 4 - i * 5, h.y + h.height / 2);
      await page.waitForTimeout(30);
    }
    await page.mouse.up();
    await page.waitForTimeout(800);
  }
  await page.screenshot({ path: `${OUT}/${mode}.png` });
  const video = page.video();
  await context.close();
  renameSync(await video.path(), `${OUT}/${mode}.webm`);
}
{
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  await page.goto(`${BASE}/data-grid-row-height?mode=clamp&rows=10000`);
  await page.waitForFunction(() =>
    document.querySelector("[data-slot=spike-row]"),
  );
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/clamp.png` });
}
await browser.close();
