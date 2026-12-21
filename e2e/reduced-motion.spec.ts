import { expect, type Page, test } from "@playwright/test";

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
  await page.getByRole("checkbox").nth(1).press("Space");
  await expect(page.getByRole("checkbox").nth(1)).toBeChecked();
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
