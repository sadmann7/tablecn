import { expect, type Page, test } from "@playwright/test";

test.use({
  locale: "de-DE",
  timezoneId: "Pacific/Kiritimati",
  viewport: { width: 3200, height: 900 },
});

test("data grid cells hydrate in a browser locale and timezone the server doesn't use", async ({
  page,
}) => {
  const errors = trackHydrationErrors(page);
  await page.goto("/data-grid");

  const body = page.locator("[data-slot=data-grid-body]");
  const salary = body.locator("[role=gridcell][data-column-id=salary]").first();
  const startDate = body
    .locator("[role=gridcell][data-column-id=startDate]")
    .first();

  await expect(salary).toHaveText(/^\d{1,3}(\.\d{3})*\s\$$/);
  await expect(startDate).toHaveText(/^\d{1,2}\.\d{1,2}\.\d{4}$/);
  expect(errors).toEqual([]);
});

test("rapid data grid hydrates in a browser locale the server doesn't use", async ({
  page,
}) => {
  const errors = trackHydrationErrors(page);
  await page.goto("/data-grid-rapid");

  await expect(
    page.locator("[data-slot=data-grid-body] [role=gridcell]").first(),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

function trackHydrationErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (message) => {
    const text = message.text();
    if (/hydrat|did(n't| not) match/i.test(text)) errors.push(text);
  });
  page.on("pageerror", (error) => {
    if (/hydrat/i.test(error.message)) errors.push(error.message);
  });
  return errors;
}
