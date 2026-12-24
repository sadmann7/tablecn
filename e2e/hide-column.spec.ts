import { expect, type Page, test } from "@playwright/test";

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
  test(`hiding a pinned data grid column keeps the scroll position (${base})`, async ({
    page,
  }) => {
    await page.goto(`/bases/${base}?view=grid`, { waitUntil: "networkidle" });
    await getHeaderButton(page, "Name").click();
    await page.getByRole("menuitem", { name: "Pin to left" }).click();
    await expect(page.getByRole("menu")).toHaveCount(0);

    const grid = page.getByRole("grid");
    await grid.evaluate((node) => node.scrollTo({ left: 900 }));
    await expect(getHeaderButton(page, "Age")).toHaveCount(0);
    await hideColumn(page, "Name");

    const focused = page.locator('[role="columnheader"] button:focus');
    await expect(focused).toBeInViewport();
    expect(await grid.evaluate((node) => node.scrollLeft)).toBe(900);
  });
}

async function hideColumn(page: Page, label: string) {
  await getHeaderButton(page, label).click();
  await page.locator('[role^="menuitem"]', { hasText: /^Hide/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

function getHeaderButton(page: Page, label: string) {
  return page
    .locator('th, [role="columnheader"]')
    .getByRole("button", { name: new RegExp(`${label}$`) });
}
