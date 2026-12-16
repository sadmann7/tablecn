// oxlint-disable -- Throwaway spike code that never ships, so style rules are off.
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:3669";
const OUT = process.argv[2] ?? "results.json";
const ROWS = (process.env.ROWS ?? "10000,100000").split(",").map(Number);

const browser = await chromium.launch({
  args: ["--js-flags=--expose-gc", "--enable-precise-memory-info"],
});

async function open(mode, rows, contextOptions = {}) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    ...contextOptions,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => console.error("pageerror", error.message));
  await page.goto(`${BASE}/data-grid-row-height?mode=${mode}&rows=${rows}`);
  await page.waitForFunction(
    () => window.__spike && document.querySelector("[data-slot=spike-row]"),
    null,
    { timeout: 300000 },
  );
  await page.evaluate(() => window.__spike.settle(20));
  return { context, page };
}

const results = {
  env: { userAgent: "", date: new Date().toISOString() },
  runs: {},
};

for (const rows of ROWS) {
  const run = (results.runs[rows] = {});
  console.log(`== ${rows} rows`);

  {
    const { context, page } = await open("predict", rows);
    results.env.userAgent = await page.evaluate(() => navigator.userAgent);
    run.predictOnLoad = await page.evaluate(() => window.__spike.stats());
    run.predictAll = [];
    for (let i = 0; i < 3; i++)
      run.predictAll.push(
        await page.evaluate(() => window.__spike.predictAll()),
      );
    run.predictAllNoShare = await page.evaluate(() =>
      window.__spike.predictAll({ shareDuplicates: false }),
    );
    run.predictChunked = await page.evaluate(() =>
      window.__spike.predictAll({ chunk: 1000 }),
    );
    const steps = Array.from({ length: 40 }, (_, i) => 300 - i * 4);
    run.resize = await page.evaluate(
      (s) => window.__spike.resizeBench(1, s),
      steps,
    );
    run.uiResize = await page.evaluate(
      (s) => window.__spike.uiResizeBench(1, s),
      steps,
    );
    run.clip = await page.evaluate(() => window.__spike.clipStats());
    await page.evaluate(() => window.__spike.reset());
    run.predictJump = await page.evaluate(() => window.__spike.jumpTest(0.5));
    await page.evaluate(() => window.__spike.reset());
    run.predictFlingDown = await page.evaluate(() =>
      window.__spike.flingTest(3000, 90),
    );
    await page.evaluate(() => window.__spike.jumpTest(0.5, 10));
    run.predictFlingUp = await page.evaluate(() =>
      window.__spike.flingTest(-1500, 90),
    );
    run.predictHeapMB =
      (await page.evaluate(() => window.__spike.heapUsed())) / 1048576;
    run.predictDomNodes = await page.evaluate(() => window.__spike.domNodes());
    await context.close();
  }

  for (const mode of ["measure", "clamp"]) {
    const { context, page } = await open(mode, rows);
    await page.evaluate(() => window.__spike.reset());
    run[`${mode}Jump`] = await page.evaluate(() =>
      window.__spike.jumpTest(0.5),
    );
    await page.evaluate(() => window.__spike.reset());
    run[`${mode}FlingDown`] = await page.evaluate(() =>
      window.__spike.flingTest(3000, 90),
    );
    await page.evaluate(() => window.__spike.jumpTest(0.5, 10));
    run[`${mode}FlingUp`] = await page.evaluate(() =>
      window.__spike.flingTest(-1500, 90),
    );
    run[`${mode}Measured`] = await page.evaluate(() =>
      window.__spike.measuredCount(),
    );
    run[`${mode}HeapMB`] =
      (await page.evaluate(() => window.__spike.heapUsed())) / 1048576;
    await context.close();
  }
  console.log("done", rows);
}

{
  const acc = (results.accuracy = {});
  for (const dsf of [1, 1.25, 1.5, 2]) {
    const { context, page } = await open("predict", 10000, {
      deviceScaleFactor: dsf,
    });
    acc[`dsf${dsf}`] = await page.evaluate(() =>
      window.__spike.accuracy({ sample: 3000 }),
    );
    if (dsf === 1) {
      acc.narrow = await page.evaluate(() =>
        window.__spike.accuracy({ sample: 3000, widths: [97, 151, 133, 121] }),
      );
      acc.wide = await page.evaluate(() =>
        window.__spike.accuracy({ sample: 3000, widths: [263, 457, 341, 389] }),
      );
      acc.fontNotLoaded = await page.evaluate(() =>
        window.__spike.accuracy({
          sample: 3000,
          fontOverride: "400 14px Arial",
        }),
      );
      acc.cssZoom = await page.evaluate(async () => {
        document.querySelector(
          "[data-slot=spike-scroll]",
        ).parentElement.style.zoom = "1.1";
        const result = window.__spike.accuracy({ sample: 3000, scale: 1.1 });
        document.querySelector(
          "[data-slot=spike-scroll]",
        ).parentElement.style.zoom = "";
        return result;
      });
      acc.rootFont18 = await page.evaluate(async () => {
        document.documentElement.style.fontSize = "18px";
        const result = window.__spike.accuracy({ sample: 3000 });
        document.documentElement.style.fontSize = "";
        return result;
      });
    }
    console.log(
      "acc",
      dsf,
      acc[`dsf${dsf}`].cellExactPct,
      acc[`dsf${dsf}`].rowMaxError,
    );
    await context.close();
  }
}

writeFileSync(OUT, JSON.stringify(results, null, 2));
await browser.close();
