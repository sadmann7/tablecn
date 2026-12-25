import { expect, type Page, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 900 } });

for (const base of ["radix", "base", "ui-sdk"]) {
  test(`${base} shows the restored data after undoing a paste that scrolled the grid`, async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(`/bases/${base}?view=grid`, { waitUntil: "networkidle" });
    const before = await getShownText(page);

    await getCell(page, 1, "name").click();
    await page.evaluate(() => navigator.clipboard.writeText("P1\t50\nP2\t51"));
    await page.keyboard.press("ControlOrMeta+v");
    await expect.poll(() => getScrollLeft(page)).toBeGreaterThan(0);
    await expect(getCell(page, 1, "website")).toHaveCount(0);
    expect(await getShownText(page)).toBe("P1\t50\nP2\t51");

    await page.keyboard.press("ControlOrMeta+z");
    await page.keyboard.press("ControlOrMeta+c");
    await expect.poll(() => readClipboard(page)).toBe(before);
    expect(await getShownText(page)).toBe(before);
  });
}

function getCell(page: Page, row: number, columnId: string) {
  return page.locator(
    `[data-slot=data-grid-body] [role=row][aria-rowindex='${row + 1}'] [data-slot=data-grid-cell][data-column-id='${columnId}']`,
  );
}

async function getShownText(page: Page) {
  const rows = await Promise.all(
    [1, 2].map((row) =>
      Promise.all(
        ["name", "age"].map((columnId) =>
          getCell(page, row, columnId).innerText(),
        ),
      ),
    ),
  );
  return rows.map((row) => row.join("\t")).join("\n");
}

function getScrollLeft(page: Page) {
  return page
    .locator("[data-slot=data-grid]")
    .evaluate((grid) => grid.scrollLeft);
}

function readClipboard(page: Page) {
  return page.evaluate(() => navigator.clipboard.readText());
}
