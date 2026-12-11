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

function isTasksRequest(url: URL) {
  return url.pathname === "/api/tasks";
}
