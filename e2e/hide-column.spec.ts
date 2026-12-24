import { expect, type Locator, type Page, test } from "@playwright/test";

for (const base of ["radix", "base", "aria", "ui-sdk"]) {
  test(`hiding a data table column moves focus to the nearest header (${base})`, async ({
    page,
  }) => {
    await page.goto(`/bases/${base}`, { waitUntil: "networkidle" });

    await hideColumn(page, "Status");
    await expect(getHeaderButton(page, "Priority")).toBeFocused();
    await hideColumn(page, "Created At");
    await expect(getHeaderButton(page, "Est. Hours")).toBeFocused();
    await hideColumn(page, "Est. Hours");
    await expect(getHeaderButton(page, "Priority")).toBeFocused();
    await hideColumn(page, "Priority");
    await expect(getHeaderButton(page, "Title")).toBeFocused();
    await hideColumn(page, "Title");
    await expect(page.locator('[data-slot="data-table-frame"]')).toBeFocused();
  });

  test(`hiding a column from the View menu keeps focus in it (${base})`, async ({
    page,
  }) => {
    await page.goto(`/bases/${base}`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "View columns" }).click();
    const input = page.getByPlaceholder("Search columns...");
    await expect(input).toBeFocused();
    await page.keyboard.type("Status");
    await expect(
      page
        .locator('[role="option"], [role="menuitemcheckbox"]')
        .filter({ visible: true }),
    ).toHaveCount(1);
    await page.keyboard.press("Enter");

    await expect(getHeaderButton(page, "Status")).toHaveCount(0);
    await expect(input).toBeFocused();
  });
}

for (const base of ["radix", "base", "ui-sdk"]) {
  test(`hiding a data grid column moves focus to the nearest header (${base})`, async ({
    page,
  }) => {
    await page.goto(`/bases/${base}?view=grid`, { waitUntil: "networkidle" });

    await hideColumn(page, "Age");
    await expect(getHeaderButton(page, "Email")).toBeFocused();
    await page
      .getByRole("grid")
      .evaluate((grid) => grid.scrollTo({ left: grid.scrollWidth }));
    await expect(getHeaderButton(page, "Attachments")).toBeVisible();
    await hideColumn(page, "Attachments");
    await expect(getHeaderButton(page, "Emergency Contact")).toBeFocused();
  });
}

for (const base of ["radix", "base", "ui-sdk"]) {
  test(`hiding a data grid column skips headers under pinned ones (${base})`, async ({
    page,
  }) => {
    await page.goto(`/bases/${base}?view=grid`, { waitUntil: "networkidle" });
    const grid = page.getByRole("grid");
    const focusedHeader = page
      .locator('[role="columnheader"]')
      .filter({ has: page.locator("button:focus") });

    const checkbox = await page
      .locator('[role="columnheader"][data-column-id="select"]')
      .boundingBox();
    const email = await getHeaderButton(page, "Email").boundingBox();
    if (!checkbox || !email) throw new Error("Missing header");
    const checkboxEnd = checkbox.x + checkbox.width;
    const partlyCovered = email.x + email.width - checkboxEnd - 20;
    await scrollTo(grid, partlyCovered);
    await hideColumn(page, "Email", { x: email.width - 10, y: 10 });
    await expect(focusedHeader).toHaveAttribute("data-column-id", "department");
    expect(await getScrollLeft(grid)).toBeCloseTo(partlyCovered, 0);

    await scrollTo(grid, 0);
    await getHeaderButton(page, "Name").click();
    await page.getByRole("menuitem", { name: "Pin to left" }).click();
    await expect(page.getByRole("menu")).toHaveCount(0);
    await scrollTo(grid, 700);
    await hideColumn(page, "Name");
    await expect
      .poll(async () => {
        const box = await focusedHeader.boundingBox();
        return box ? box.x + box.width - checkboxEnd : 0;
      })
      .toBeGreaterThanOrEqual(40);
    expect(await getScrollLeft(grid)).toBe(700);
  });
}

for (const base of ["radix", "base", "ui-sdk"]) {
  test(`hiding a data grid column next to wide pinned ones focuses the next header (${base})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 600, height: 900 });
    await page.goto(`/bases/${base}?view=grid`, { waitUntil: "networkidle" });
    for (const label of ["Name", "Age"]) {
      await getHeaderButton(page, label).click();
      await page.getByRole("menuitem", { name: "Pin to left" }).click();
      await expect(page.getByRole("menu")).toHaveCount(0);
    }

    await hideColumn(page, "Email");
    await expect(getHeaderButton(page, "Feedback")).toBeFocused();
  });
}

function scrollTo(grid: Locator, left: number) {
  return grid.evaluate((node, value) => node.scrollTo({ left: value }), left);
}

function getScrollLeft(grid: Locator) {
  return grid.evaluate((node) => node.scrollLeft);
}

async function hideColumn(
  page: Page,
  label: string,
  position?: { x: number; y: number },
) {
  await getHeaderButton(page, label).click({ position });
  await page.locator('[role^="menuitem"]', { hasText: /^Hide/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

function getHeaderButton(page: Page, label: string) {
  return page
    .locator('th, [role="columnheader"]')
    .getByRole("button", { name: new RegExp(`${label}$`) });
}
