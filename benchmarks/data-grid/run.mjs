import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { arch, cpus, loadavg, platform } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";

import { bundle, grids } from "./build.mjs";
import { chrome, safari } from "./driver.mjs";
import { serve } from "./server.mjs";

const env = process.env;
const out = env.OUT ?? "output";
const selected = env.GRIDS?.split(",") ?? grids;
const sizes = env.SIZES?.split(",").map(Number) ?? [10000, 100000, 1000000];
const runs = Number(env.RUNS ?? 3);
const isSafari = env.BROWSER === "safari";
const profile = env.PROFILE === "1";
mkdirSync(out, { recursive: true });
const bundles = {};
for (const grid of selected) {
  if (!grids.includes(grid)) throw Error(grid);
  bundles[grid] = await bundle(grid);
}
const { server, url } = await serve();

try {
  for (let round = 0; round < runs; round++) {
    for (const size of sizes) {
      for (let i = 0; i < selected.length; i++) {
        const grid = selected[(i + round) % selected.length];
        const path = out + "/" + grid + "-" + size + "-" + round;
        if (env.RESUME === "1" && existsSync(path + ".json")) continue;
        await run(grid, size, round, path);
      }
    }
  }
} finally {
  server.close();
}

async function run(grid, size, round, path) {
  const result = {
    grid,
    size,
    round,
    ...bundles[grid],
    date: new Date().toISOString(),
    load: loadavg(),
    system: [platform(), arch(), cpus()[0].model],
    errors: {},
  };
  let browser;
  const call = (op, value) =>
    browser.evaluate(([op, value]) => window.bench[op](value), [op, value]);
  const measure = async (name, action) => {
    try {
      if (profile) await browser.profile();
      const value = await action();
      result[name] = value;
      return value;
    } catch (error) {
      result.errors[name] = error.message.slice(0, 240);
    } finally {
      if (profile) await browser.profile(path + "-" + name + ".cpuprofile");
    }
  };
  try {
    browser = await (isSafari ? safari : chrome)();
    result.renderer = browser.renderer;
    result.canvas = browser.canvas;
    result.browser = [isSafari ? "Safari" : "Chrome", browser.version];
    await browser.open(url + "?grid=" + grid + "&size=" + size);
    if (!(await measure("paint", () => call("mount")))) return;
    await measure("interactive", async () => {
      await browser.click();
      return call("focus", 0);
    });
    result.firstFrame = await browser.evaluate(() => window.firstFrame);
    await sleep(350);
    if (browser.heap) result.loadHeap = await browser.heap();
    result.roles = browser.roles ? await browser.roles() : await call("roles");
    if (round === 0) await browser.screenshot(path + ".png");
    await measure("key", async () => {
      await call("begin");
      await browser.key("ArrowRight");
      return call("focus", 1);
    });
    await browser.key("Escape");
    await browser.hover();
    for (const kind of ["wheel", "drag"]) {
      const y = grid === "ag" ? 74 : 25;
      await measure(kind, async () => {
        if (kind === "drag") {
          await browser.move(y);
          await browser.down();
        }
        await call("scroll");
        let stats;
        try {
          for (let i = 1; i <= 30; i++) {
            if (kind === "wheel") await browser.wheel();
            else await browser.move(y + i * 15);
            await sleep(12);
          }
        } finally {
          if (kind === "drag") await browser.up();
          stats = await call("stop");
        }
        await sleep(200);
        const item = await call("item");
        if (!(item > (kind === "drag" ? size * 0.5 : 0)))
          throw Error("no movement: " + item);
        return { ...stats, item };
      });
      await measure(kind + "Reset", () => call("jump", 0));
    }
    if (browser.heap) result.scrollHeap = await browser.heap();
    for (const [index, fraction] of [0.73183, 0.16402, 0.97361].entries()) {
      const target = Math.floor(size * fraction);
      const ms = await measure("jump" + index, () => call("jump", target));
      if (!ms) result["miss" + index] = { target, ...(await call("viewport")) };
    }
    await measure("home", () => call("jump", 0));
    if (await measure("sort", () => call("operation", "sort")))
      await measure("filter", () => call("operation", "filter"));
    await sleep(400);
    await measure("edit", async () => {
      await call("begin");
      await browser.click(2);
      await call("editor");
      await browser.key("ControlOrMeta+a");
      await browser.key("z");
      await call("typed");
      await browser.key("Enter");
      return call("edited");
    });
  } catch (error) {
    result.errors.run = error.message.slice(0, 300);
  } finally {
    if (browser?.errors?.length)
      result.errors.page = browser.errors.slice(0, 3);
    await browser?.close().catch((error) => {
      result.errors.close = error.message;
    });
    writeFileSync(path + ".json", JSON.stringify(result, null, 2));
    console.log(path, JSON.stringify(result));
  }
}
