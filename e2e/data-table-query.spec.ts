import { expect, type Locator, test } from "@playwright/test";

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

test("rows dim during a slow refresh but not during a fast one", async ({
  page,
}) => {
  await page.goto("/data-table-query");
  const table = page.getByRole("table", { name: "Tasks" });
  const body = table.locator("tbody");
  await expect(table).toHaveAttribute("aria-busy", "false");
  await expect(body.getByRole("row")).toHaveCount(10);
  const response = await page.request.get("/api/tasks?page=2");
  const json = await response.json();

  let release = () => {};
  let isReleased = Promise.resolve();
  await page.route(isTasksRequest, async (route) => {
    await isReleased;
    await route.fulfill({ json });
  });
  await body.evaluate((element) => {
    element.addEventListener("transitionstart", (event) => {
      if (event.target === element) element.dataset.dimmed = "";
    });
  });

  const next = page.getByRole("button", { name: "Go to next page" });
  await next.click();
  await expect(body).toContainText(json.rows[0].code);
  await expect(table).toHaveAttribute("aria-busy", "false");
  await expect(body).not.toHaveAttribute("data-dimmed");

  isReleased = new Promise<void>((resolve) => {
    release = resolve;
  });
  await next.click();
  await expect(body).toHaveCSS("opacity", "0.6");
  release();
  await expect(body).toHaveCSS("opacity", "1");
});

for (const { path, isRowsRequest } of [
  { path: "/data-table-query", isRowsRequest: isTasksRequest },
  {
    path: "/",
    isRowsRequest: (url: URL) =>
      url.pathname === "/" && url.searchParams.has("_rsc"),
  },
]) {
  test(`typing on ${path} dims the rows only once the request is slow`, async ({
    page,
  }) => {
    await page.goto(path);
    const table = page.getByRole("table", { name: "Tasks" });
    const body = table.locator("tbody");
    await expect(table).toHaveAttribute("aria-busy", "false");
    await expect(body.getByRole("row")).toHaveCount(10);
    await body.evaluate((element) => {
      element.addEventListener("transitionstart", (event) => {
        if (event.target === element) element.dataset.dimmed = "";
      });
    });

    async function expectDimmedOnlyByRequest(input: Locator, text: string) {
      let release = () => {};
      const isReleased = new Promise<void>((resolve) => {
        release = resolve;
      });
      let wasDimmedBefore: string | null | undefined;
      await page.route(isRowsRequest, async (route) => {
        wasDimmedBefore ??= await body.getAttribute("data-dimmed");
        await isReleased;
        await route.continue();
      });

      await input.pressSequentially(text);
      await expect(table).toHaveAttribute("aria-busy", "true");
      await expect(body).toHaveCSS("opacity", "0.6");
      expect(wasDimmedBefore).toBeNull();

      release();
      await expect(table).toHaveAttribute("aria-busy", "false");
      await expect(body).toHaveCSS("opacity", "1");
      await page.unrouteAll({ behavior: "wait" });
      await body.evaluate((element) => delete element.dataset.dimmed);
    }

    await expectDimmedOnlyByRequest(
      page.getByPlaceholder("Search titles..."),
      "e",
    );
    await page.getByRole("button", { name: "Est. Hours" }).first().click();
    await expectDimmedOnlyByRequest(page.getByRole("spinbutton").first(), "2");
  });
}

test("typing never dims the rows when the server is fast", async ({ page }) => {
  await page.goto("/data-table-query");
  const table = page.getByRole("table", { name: "Tasks" });
  const body = table.locator("tbody");
  await expect(table).toHaveAttribute("aria-busy", "false");
  await expect(body.getByRole("row")).toHaveCount(10);
  const response = await page.request.get("/api/tasks?page=2");
  const json = await response.json();
  await page.route(isTasksRequest, (route) => route.fulfill({ json }));
  await body.evaluate((element) => {
    element.addEventListener("transitionstart", (event) => {
      if (event.target === element) element.dataset.dimmed = "";
    });
  });

  await page.getByPlaceholder("Search titles...").pressSequentially("bug");

  await expect(body).toContainText(json.rows[0].code);
  await expect(table).toHaveAttribute("aria-busy", "false");
  await expect(body).not.toHaveAttribute("data-dimmed");
});

function isTasksRequest(url: URL) {
  return url.pathname === "/api/tasks";
}
