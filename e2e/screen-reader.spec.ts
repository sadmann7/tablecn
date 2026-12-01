import {
  type ScreenReaderPlaywright,
  screenReaderTest as test,
} from "@guidepup/playwright";
import { expect, type Page } from "@playwright/test";
import fs from "node:fs/promises";

test.describe("data table", () => {
  test.beforeEach(async ({ page, screenReader }) => {
    await page.goto("/bases/radix?view=table", { timeout: 120_000 });
    await expect(page.locator("table tbody tr").first()).toBeVisible({
      timeout: 60_000,
    });
    await screenReader.navigateToWebContent();
  });

  test("speaks one result count after typing a search", async ({
    page,
    screenReader,
  }) => {
    const search = page.getByPlaceholder("Search tasks...");
    await search.focus();

    const spoken = await listen(screenReader, "search", async () => {
      await search.pressSequentially("pixel", { delay: 150 });
      await expect(resultStatus(page)).toHaveText("7 results");
    });

    expectSpokenOnce(spoken, "7 results");
    expect(spoken).not.toMatch(/\b(?!7 )\d+ results?\b/);
  });

  test("speaks the page after moving to the next page", async ({
    page,
    screenReader,
  }) => {
    const spoken = await listen(screenReader, "next page", async () => {
      await page.getByRole("button", { name: "Go to next page" }).click();
      await expect(resultStatus(page)).toHaveText("100 results, page 2 of 10");
    });

    expectSpokenOnce(spoken, "100 results, page 2 of 10");
  });

  test("speaks the selection count once", async ({ page, screenReader }) => {
    const spoken = await listen(screenReader, "select row", () =>
      page.locator("tbody [role=checkbox]").first().click(),
    );

    expectSpokenOnce(spoken, "1 row selected");
  });
});

test.describe("data grid", () => {
  test.beforeEach(async ({ page, screenReader }) => {
    await page.goto("/bases/radix?view=grid", { timeout: 120_000 });
    await expect(
      page.locator("[role=grid] [role=gridcell][aria-colindex]").first(),
    ).toBeVisible({ timeout: 60_000 });
    await screenReader.navigateToWebContent();
    // The setup's clicks and keys land on a grid cell, so a click outside resets its focus.
    await page.mouse.click(1, 1);
  });

  test("speaks a sort and a row selection once each", async ({
    page,
    screenReader,
  }) => {
    const grid = page.getByRole("grid");
    await grid
      .getByRole("columnheader", { name: "Name" })
      .getByRole("button")
      .click();

    const sorted = await listen(screenReader, "sort", () =>
      page.getByRole("menuitemcheckbox", { name: "Sort ascending" }).click(),
    );
    expectSpokenOnce(sorted, "Sorted by Name, ascending");

    const selected = await listen(screenReader, "select row", () =>
      grid.getByRole("gridcell", { name: "Select row 1", exact: true }).click(),
    );
    expectSpokenOnce(selected, "Row 1 selected");
  });

  test("speaks an edit, its undo and its redo without the toast", async ({
    page,
    screenReader,
  }) => {
    await bodyCell(page, 2, 2).click();

    const edited = await listen(screenReader, "edit", async () => {
      await page.keyboard.press("Enter");
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type("Edited");
      await page.keyboard.press("Enter");
    });
    expectSpokenOnce(edited, "Name updated");

    const undone = await listen(screenReader, "undo", async () => {
      await page.keyboard.press("ControlOrMeta+z");
      await expect(toast(page)).toHaveText("Action undone");
    });
    expectSpokenOnce(undone, "Undo: Name updated");
    expect(undone).not.toContain("Action undone");

    const redone = await listen(screenReader, "redo", async () => {
      await page.keyboard.press("ControlOrMeta+Shift+z");
      await expect(toast(page)).toHaveText("Action redone");
    });
    expectSpokenOnce(redone, "Redo: Name updated");
    expect(redone).not.toContain("Action redone");
  });

  test("speaks a paste once", async ({ page, context, screenReader }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await bodyCell(page, 2, 2).click();
    await page.evaluate(() =>
      navigator.clipboard.writeText("Ada Lovelace\t36\nGrace Hopper\t85"),
    );

    const pasted = await listen(screenReader, "paste", async () => {
      await page.keyboard.press("ControlOrMeta+v");
      await expect(toast(page)).toHaveText("4 cells pasted");
    });
    expectSpokenOnce(pasted, "4 cells pasted");
  });

  test("speaks the cell when moving between cells", async ({
    page,
    screenReader,
  }) => {
    await bodyCell(page, 2, 2).click();

    const down = await listen(screenReader, "arrow down", () =>
      page.keyboard.press("ArrowDown"),
    );
    await expect(bodyCell(page, 3, 2)).toBeFocused();
    expect(down).toContain(await cellText(page, 3, 2));

    const right = await listen(screenReader, "arrow right", () =>
      page.keyboard.press("ArrowRight"),
    );
    await expect(bodyCell(page, 3, 3)).toBeFocused();
    expect(right).toContain(await cellText(page, 3, 3));
  });
});

function resultStatus(page: Page) {
  return page.locator("[data-slot=data-table] > [role=status]");
}

function bodyCell(page: Page, row: number, col: number) {
  return page.locator(
    `[role=grid] [role=row][aria-rowindex='${row}'] [role=gridcell][aria-colindex='${col}']`,
  );
}

async function cellText(page: Page, row: number, col: number) {
  return (await bodyCell(page, row, col).innerText()).trim();
}

function toast(page: Page) {
  return page.locator("[data-sonner-toast]").first();
}

async function listen(
  screenReader: ScreenReaderPlaywright,
  label: string,
  action: () => Promise<unknown>,
) {
  const { spokenPhrase } = await screenReader.capture(action, {
    capture: true,
  });

  const file = test.info().outputPath("spoken-phrase-log.jsonl");
  await fs.appendFile(file, `${JSON.stringify({ label, spokenPhrase })}\n`);
  console.log(`[screen reader] ${label}: ${JSON.stringify(spokenPhrase)}`);
  return spokenPhrase;
}

function expectSpokenOnce(spoken: string, message: string) {
  expect(spoken.split(message).length - 1, spoken).toBe(1);
}
