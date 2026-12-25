import { expect, test } from "@playwright/test";

test("a failed request shows Retry within 2 seconds, and Retry loads the rows", async ({
  page,
}) => {
  let isFailing = true;
  await page.route(isTasksRequest, (route) =>
    isFailing ? route.fulfill({ status: 500 }) : route.continue(),
  );

  const firstRequest = page.waitForRequest((request) =>
    isTasksRequest(new URL(request.url())),
  );
  await page.goto("/data-table-query");
  await firstRequest;

  const retry = page.getByRole("button", { name: "Retry" });
  await expect(retry).toBeVisible({ timeout: 2000 });
  await expect(page.getByRole("alert").filter({ hasText: "500" })).toHaveCount(
    1,
  );

  isFailing = false;
  await retry.click();

  await expect(retry).toBeHidden();
  const table = page.getByRole("table", { name: "Tasks" });
  await expect(table.getByRole("row").nth(1)).toBeVisible();
  await expect(page.locator('[data-slot="data-table-frame"]')).toBeFocused();
});

test("counts that load late keep the open filter, its search text and focus", async ({
  page,
}) => {
  let release = () => {};
  const isReleased = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/tasks/facets*", async (route) => {
    await isReleased;
    await route.continue();
  });
  await page.goto("/data-table-query");
  const table = page.getByRole("table", { name: "Tasks" });
  await expect(table.getByRole("row").nth(1)).toBeVisible();

  await page
    .locator("[data-slot=faceted-trigger]", { hasText: "Status" })
    .click();
  const search = page.getByPlaceholder("Status");
  await search.fill("do");
  const done = page.getByRole("option", { name: /^Done/ });
  await expect(done).toHaveText("Done");
  const searchElement = await search.elementHandle();

  release();

  await expect(done).toHaveText(/^Done\D*\d+$/);
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("do");
  expect(await searchElement?.evaluate((element) => element.isConnected)).toBe(
    true,
  );
});

function isTasksRequest(url: URL) {
  return url.pathname === "/api/tasks";
}
