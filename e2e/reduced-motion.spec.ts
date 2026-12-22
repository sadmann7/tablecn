import { expect, type Locator, type Page, test } from "@playwright/test";

declare global {
  interface Window {
    motions: string[];
  }
}

for (const [base, view] of [
  ["radix", "table"],
  ["base", "table"],
  ["aria", "table"],
  ["ui-sdk", "table"],
  ["radix", "grid"],
  ["base", "grid"],
  ["ui-sdk", "grid"],
] as const) {
  test.describe(`${base} ${view}`, () => {
    test("nothing animates with reduced motion on", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await usePopups(page, base, view);
      expect(await getMotions(page)).toEqual([]);
    });

    test("popups still animate with reduced motion off", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await usePopups(page, base, view);
      expect((await getMotions(page)).length).toBeGreaterThan(0);
    });
  });
}

for (const base of ["radix", "base", "ui-sdk"]) {
  for (const reducedMotion of ["reduce", "no-preference"] as const) {
    test(`dropping a ${base} sort ${reducedMotion === "reduce" ? "doesn't animate" : "animates"} with reduced motion set to ${reducedMotion}`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion });
      await recordMotions(page);
      await page.goto(`/bases/${base}?view=grid`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: /^Sort/ }).click();
      const add = page.getByRole("button", { name: "Add sort" });
      await add.click();
      await add.click();
      const handle = page.getByRole("button", { name: "Reorder Name sort" });
      await expect(
        page.getByRole("button", { name: /^Reorder .* sort$/ }),
      ).toHaveCount(2);
      const { x, y } = await getCenter(handle);
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + 20, { steps: 5 });
      await page.mouse.move(x, y + 50, { steps: 8 });
      await page.waitForTimeout(200);
      await page.mouse.up();
      await page.waitForTimeout(500);
      await expect(
        page.getByRole("button", { name: /^Reorder .* sort$/ }).last(),
      ).toHaveAccessibleName("Reorder Name sort");
      const drops = (await getMotions(page)).filter((motion) =>
        motion.startsWith("animate "),
      );
      expect(drops.length > 0).toBe(reducedMotion === "no-preference");
    });
  }
}

for (const base of ["radix", "base", "ui-sdk"]) {
  test(`the ${base} grid scrolls to a new row with reduced motion on`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/bases/${base}?view=grid`, { waitUntil: "networkidle" });
    const grid = page.getByRole("grid");
    await grid.evaluate((element) => element.scrollTo(0, element.scrollHeight));
    await page.waitForTimeout(300);
    const rowCount = Number(await grid.getAttribute("aria-rowcount"));
    await page.getByText("Add row", { exact: true }).click();
    await expect(grid).toHaveAttribute("aria-rowcount", String(rowCount + 1));
    await page.waitForTimeout(500);
    const remaining = await grid.evaluate(
      (element) =>
        element.scrollHeight - element.clientHeight - element.scrollTop,
    );
    expect(remaining).toBeLessThanOrEqual(1);
  });

  test(`a long ${base} sort list scrolls at once with reduced motion on`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(() => {
      window.motions = [];
      for (const name of ["scrollTo", "scrollBy"] as const) {
        const scroll = Element.prototype[name];
        Element.prototype[name] = function (...args: unknown[]) {
          const [options] = args as [ScrollToOptions];
          window.motions.push(String(options?.behavior));
          return Reflect.apply(scroll, this, args);
        };
      }
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/bases/${base}?view=grid`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /^Sort/ }).click();
    const add = page.getByRole("button", { name: "Add sort" });
    const handles = page.getByRole("button", { name: /^Reorder .* sort$/ });
    for (let count = 1; count <= 9; count++) {
      await add.click();
      await expect(handles).toHaveCount(count);
    }
    await handles.first().focus();
    await page.evaluate(() => {
      window.motions = [];
    });
    await page.keyboard.press("Space");
    for (let step = 0; step < 8; step++) {
      await page.waitForTimeout(150);
      await page.keyboard.press("ArrowDown");
    }
    await page.keyboard.press("Space");
    const behaviors = await getMotions(page);
    expect(behaviors).toContain("auto");
    expect(behaviors).not.toContain("smooth");
  });
}

test("prices don't flash with reduced motion on", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await recordMotions(page);
  await page.goto("/data-grid-rapid", { waitUntil: "load" });
  const trends = page.locator("[data-trend]");
  await expect.poll(() => trends.count()).toBeGreaterThan(5);
  await page.waitForTimeout(500);
  expect(await getMotions(page)).toEqual([]);
});

async function usePopups(page: Page, base: string, view: "table" | "grid") {
  await recordMotions(page);
  await page.goto(`/bases/${base}?view=${view}`, { waitUntil: "networkidle" });
  for (const name of [/^View$|Toggle columns/, /^Sort/, /^Filter/]) {
    const trigger = page
      .getByRole("button", { name })
      .or(page.getByRole("combobox", { name }))
      .first();
    if (!(await trigger.count())) continue;
    await trigger.hover();
    await trigger.click();
    const popup = page.locator("[role=dialog], [role=listbox], [role=menu]");
    await expect(popup.first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(popup).toHaveCount(0);
  }
  // React Aria and the grids cover the checkbox, so a locator click is blocked.
  const { x, y } = await getCenter(page.getByRole("checkbox").nth(1));
  await page.mouse.click(x, y);
  await expect(page.getByRole("checkbox").nth(1)).toBeChecked();
}

async function getCenter(locator: Locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element isn't on screen.");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// Records every animation and transition that lasts long enough to see.
async function recordMotions(page: Page) {
  await page.addInitScript(() => {
    window.motions = [];
    const record = (animation: Animation, source: string) => {
      const timing = animation.effect?.getComputedTiming();
      if (Number(timing?.endTime ?? 0) > 1) window.motions.push(source);
    };
    for (const type of ["animationstart", "transitionrun"]) {
      document.addEventListener(
        type,
        ({ target }) => {
          if (!(target instanceof Element)) return;
          for (const animation of target.getAnimations({ subtree: true })) {
            record(animation, `${type} ${target.outerHTML.slice(0, 120)}`);
          }
        },
        true,
      );
    }
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      const animation = animate.apply(this, args);
      record(animation, `animate ${this.outerHTML.slice(0, 120)}`);
      return animation;
    };
  });
}

function getMotions(page: Page) {
  return page.evaluate(() => window.motions);
}
