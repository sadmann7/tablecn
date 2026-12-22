import { expect, test } from "@playwright/test";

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
}
