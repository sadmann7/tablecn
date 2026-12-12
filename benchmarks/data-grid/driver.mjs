import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { Builder, Button, Key } from "selenium-webdriver";

export async function chrome() {
  const browser = await chromium.launch({
    channel: "chrome",
    args:
      process.env.GPU === "1"
        ? [
            "--enable-gpu",
            "--use-angle=vulkan",
            "--enable-features=Vulkan",
            "--disable-vulkan-surface",
            "--ignore-gpu-blocklist",
          ]
        : [],
    ignoreDefaultArgs: ["--hide-scrollbars"],
  });
  try {
    return await setupChrome(browser);
  } catch (error) {
    await browser.close();
    throw error;
  }
}

export async function safari() {
  const driver = await new Builder().forBrowser("safari").build();
  try {
    return await setupSafari(driver);
  } catch (error) {
    await driver.quit();
    throw error;
  }
}

async function setupChrome(browser) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  const cdp = await page.context().newCDPSession(page);
  const info = await browser.newBrowserCDPSession();
  const { gpu } = await info.send("SystemInfo.getInfo");
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return {
    version: browser.version(),
    renderer: gpu.auxAttributes.glRenderer,
    canvas: gpu.featureStatus["2d_canvas"],
    errors,
    open: (url) => page.goto(url),
    evaluate: (fn, arg) => page.evaluate(fn, arg),
    click: (n = 1) =>
      page.mouse.click(65, 64, { clickCount: n, delay: n === 2 ? 30 : 0 }),
    key: (key) => page.keyboard.press(key),
    move: (y) => page.mouse.move(992, y),
    down: () => page.mouse.down(),
    up: () => page.mouse.up(),
    wheel: () => page.mouse.wheel(0, 540),
    hover: () => page.mouse.move(300, 300),
    heap: async () => {
      await cdp.send("HeapProfiler.collectGarbage");
      return (await cdp.send("Runtime.getHeapUsage")).usedSize / 1048576;
    },
    roles: async () => {
      const { nodes } = await cdp.send("Accessibility.getFullAXTree");
      return [
        ...new Set(nodes.filter((n) => !n.ignored).map((n) => n.role.value)),
      ].filter((r) =>
        ["grid", "treegrid", "table", "row", "gridcell", "cell"].includes(r),
      );
    },
    screenshot: (path) => page.screenshot({ path }),
    async profile(path) {
      if (!path) {
        await cdp.send("Profiler.enable");
        await cdp.send("Profiler.start");
        return;
      }
      const { profile } = await cdp.send("Profiler.stop");
      writeFileSync(path, JSON.stringify(profile));
    },
    close: () => browser.close(),
  };
}

async function setupSafari(driver) {
  const perform = (action) => action(driver.actions({ async: true })).perform();
  const evaluate = (fn, arg) =>
    driver
      .executeAsyncScript(
        `const done=arguments[arguments.length-1];Promise.resolve((${fn})(arguments[0])).then(v=>done(v??null),e=>done({error:String(e)}))`,
        arg ?? null,
      )
      .then((value) => {
        if (value?.error) throw Error(value.error);
        return value;
      });
  await driver.manage().window().setRect({ width: 1280, height: 800 });
  await driver.manage().setTimeouts({ script: 60000 });
  return {
    version: (await driver.getCapabilities()).getBrowserVersion(),
    open: (url) => driver.get(url),
    evaluate,
    click: (n = 1) =>
      perform((a) => {
        a.move({ x: 65, y: 64, duration: 0 });
        return n === 2 ? a.doubleClick() : a.click();
      }),
    key: (key) =>
      key === "ControlOrMeta+a"
        ? perform((a) =>
            a.keyDown(Key.COMMAND).sendKeys("a").keyUp(Key.COMMAND),
          )
        : perform((a) =>
            a.sendKeys(
              {
                ArrowRight: Key.ARROW_RIGHT,
                ArrowLeft: Key.ARROW_LEFT,
                Enter: Key.ENTER,
                Escape: Key.ESCAPE,
              }[key] ?? key,
            ),
          ),
    move: (y) => perform((a) => a.move({ x: 992, y, duration: 0 })),
    down: () => perform((a) => a.press(Button.LEFT)),
    up: () => perform((a) => a.release(Button.LEFT)),
    wheel: () => perform((a) => a.scroll(300, 300, 0, 540, undefined, 0)),
    hover: () => perform((a) => a.move({ x: 300, y: 300, duration: 0 })),
    screenshot: async (path) =>
      writeFileSync(path, await driver.takeScreenshot(), "base64"),
    close: () => driver.quit(),
  };
}
