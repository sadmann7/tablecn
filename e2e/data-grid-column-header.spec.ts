import { expect, type Locator, test } from "@playwright/test";

for (const base of ["radix", "base", "ui-sdk"]) {
  test(`clicking an open header closes its menu (${base})`, async ({
    page,
  }) => {
    await page.goto(`/bases/${base}?view=grid`, { waitUntil: "networkidle" });
    const header = page
      .locator('[role=columnheader][data-column-id="name"] button')
      .first();
    const menu = page.getByRole("menu");

    for (let press = 0; press < 2; press++) {
      await header.click();
      await expect(menu).toBeVisible();
      await header.click();
      await expect(header).toHaveAttribute("aria-expanded", "false");
      await expect(menu).toHaveCount(0);
      await expect(header).toBeFocused();
    }
  });

  test(`clicking a header after an edit keeps the scroll position (${base})`, async ({
    page,
  }) => {
    await page.goto(`/bases/${base}?view=grid`, { waitUntil: "networkidle" });
    const grid = page.getByRole("grid");
    const header = page
      .locator('[role=columnheader][data-column-id="email"] button')
      .first();
    const menu = page.getByRole("menu");

    for (const columnId of ["feedback", "name", "department"]) {
      const cell = page
        .locator(`[role=gridcell][data-column-id="${columnId}"]`)
        .nth(1);
      await cell.click();
      await page.keyboard.press("Enter");
      const isText = columnId !== "department";
      if (isText) {
        await expect(page.getByRole("textbox")).toBeFocused();
        await page.keyboard.type("Edited");
      } else {
        await expect(page.getByRole("listbox")).toBeVisible();
      }
      await grid.hover();
      await page.mouse.wheel(0, 900);
      await expect
        .poll(() => grid.evaluate((node) => node.scrollTop))
        .toBe(900);
      // The long text editor saves while the person types.
      await page.waitForTimeout(400);

      await header.click();
      // A closing editor can still move focus once its exit animation ends.
      await page.waitForTimeout(500);
      expect(await grid.evaluate((node) => node.scrollTop)).toBe(900);
      await expect.poll(() => getHasFocus(menu)).toBe(true);
      expect(
        Math.abs((await getLeft(menu)) - (await getLeft(header))),
      ).toBeLessThan(4);

      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await grid.evaluate((node) => node.scrollTo(0, 0));
      if (isText) await expect(cell).toContainText("Edited");
    }
  });
}

function getHasFocus(target: Locator) {
  return target.evaluateAll((nodes) =>
    nodes.some((node) => node.contains(document.activeElement)),
  );
}

function getLeft(target: Locator) {
  return target.evaluate((node) => node.getBoundingClientRect().left);
}
