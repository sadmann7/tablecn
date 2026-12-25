import type { virtual } from "@guidepup/virtual-screen-reader";

import { AxeBuilder } from "@axe-core/playwright";
import {
  expect,
  type Locator,
  type Page,
  test,
  type TestInfo,
} from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

type ScreenReaderWindow = Window & { screenReader: typeof virtual };

const SCREEN_READER_SOURCE = fs.readFileSync(
  path.join(
    process.cwd(),
    "node_modules/@guidepup/virtual-screen-reader/lib/esm/index.browser.js",
  ),
  "utf8",
);

const ANNOUNCEMENT_SETTLE_MS = 1000;

const TABLE_BASES = ["radix", "base", "aria", "ui-sdk"] as const;
const GRID_BASES = ["radix", "base", "ui-sdk"] as const;

const POPOVER_EDITOR_COLUMNS = [
  "feedback",
  "department",
  "skills",
  "startDate",
  "attachments",
  "contact",
];

const AXE_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
  "best-practice",
];

const MAX_TABS = 80;

for (const base of TABLE_BASES) {
  test.describe(`${base} data table`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(`/bases/${base}?view=table`, {
        waitUntil: "networkidle",
      });
      await expect(page.locator("table tbody tr").first()).toBeVisible();
    });

    test("has no axe violations", async ({ page }, testInfo) => {
      await expectNoAxeViolations(page, testInfo);
    });

    test("sorts from the header menu with the keyboard", async ({ page }) => {
      const header = page.getByRole("columnheader", { name: "Title" });

      if (base === "aria") {
        await tabUntilFocused(page, page.locator("tbody tr:focus"));
        for (const key of ["ArrowUp", "ArrowRight", "ArrowRight"]) {
          await page.keyboard.press(key);
        }
      } else {
        await tabUntilFocused(page, header.locator("button:focus"));
      }
      await expect(header.getByRole("button", { name: "Title" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(
        page
          .locator("[role=menu] [role^=menuitem]")
          .filter({ hasText: /^Asc$/ }),
      ).toBeFocused();
      await page.keyboard.press("Enter");

      await expect(header).toHaveAttribute("aria-sort", "ascending");
      await expect(sortedHeaders(page)).toHaveCount(1);
    });

    test("stays silent while the page loads", async ({ page }) => {
      await page.goto(`/bases/${base}?view=table`, { waitUntil: "commit" });
      await page.waitForFunction(() => document.body?.childElementCount > 0);
      await startScreenReader(page);

      await expect(page.locator("table tbody tr").first()).toBeVisible();
      await page.waitForLoadState("networkidle");

      await expectSpokenAnnouncements(page, []);
    });

    test("speaks one result count after typing a search", async ({ page }) => {
      await startScreenReader(page);
      const search = page.getByPlaceholder("Search tasks...");

      await search.pressSequentially("pixel", { delay: 150 });
      await expectSpokenAnnouncements(page, ["polite: 7 results"]);

      await search.fill("zzzz");
      await expectSpokenAnnouncements(page, ["polite: No results"]);
    });

    test("speaks the page after moving to the next page", async ({ page }) => {
      await startScreenReader(page);

      await page.getByRole("button", { name: "Go to next page" }).click();

      await expectSpokenAnnouncements(page, [
        "polite: 100 results, page 2 of 10",
      ]);
    });

    test("announces the selection count", async ({ page }) => {
      const status = page
        .getByRole("status")
        .filter({ hasText: /rows? selected/ });
      await expect(status).toHaveText("0 rows selected.");

      await tabUntilFocused(
        page,
        page.locator(
          base === "aria" ? "tbody tr:focus" : "tbody [role=checkbox]:focus",
        ),
      );
      await page.keyboard.press("Space");

      await expect(status).toHaveText("1 row selected.");
    });
  });
}

test("describes a pasted email error when focus returns to the cell", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/data-grid?rowCount=10k");
  const email = gridCell(page, 1, "email");
  await email.click();
  await writeClipboard(page, "sam.example.com");
  await page.keyboard.press("ControlOrMeta+v");
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(gridCell(page, 1, "age")).toBeFocused();
  await startScreenReader(page);
  await clearSpokenPhraseLog(page);

  await page.keyboard.press("ArrowRight");
  await expect(email).toBeFocused();
  await expect(
    page
      .getByText("Enter a valid email address.", { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await expect
    .poll(() => readAllSpokenPhrases(page))
    .toContain(
      "gridcell, sam.example.com, Enter a valid email address., column index 4, invalid, not selected",
    );

  await writeClipboard(page, "sam@example.com");
  await page.keyboard.press("ControlOrMeta+v");
  await expect(email).not.toHaveAttribute("aria-invalid");
  await expect(email).not.toHaveAttribute("aria-describedby");
});

for (const base of GRID_BASES) {
  test.describe(`${base} data grid`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(`/bases/${base}?view=grid`, { waitUntil: "networkidle" });
      await expect(
        page.locator("[role=grid] [role=gridcell][aria-colindex]").first(),
      ).toBeVisible();
    });

    test("has no axe violations", async ({ page }, testInfo) => {
      await expectNoAxeViolations(page, testInfo);
    });

    test("keeps the focused cell as the only tab stop", async ({ page }) => {
      const grid = page.getByRole("grid");
      await tabUntilFocused(
        page,
        grid.locator("[data-slot=data-grid-body] [role=gridcell]:focus"),
      );

      const extraTabStops = await grid.evaluate((element) =>
        Array.from(
          element.querySelectorAll<HTMLElement>(
            "[tabindex], a[href], button, input, select, textarea",
          ),
        )
          .filter(
            (candidate) =>
              candidate !== document.activeElement &&
              candidate.tabIndex >= 0 &&
              !candidate.matches(":disabled") &&
              // The add-row cell is the grid's own exit stop.
              !candidate.closest("[data-slot=data-grid-add-row]"),
          )
          .map(
            (candidate) =>
              `${candidate.tagName.toLowerCase()}[role=${candidate.getAttribute("role")}]`,
          ),
      );

      expect(extraTabStops).toEqual([]);
    });

    test("moves the focused cell with the arrow keys", async ({ page }) => {
      const grid = page.getByRole("grid");
      await tabUntilFocused(
        page,
        grid.locator("[data-slot=data-grid-body] [role=gridcell]:focus"),
      );

      const start = await focusedCellPosition(page);
      expect(start.row).toBeGreaterThan(0);
      expect(start.col).toBeGreaterThan(0);

      await page.keyboard.press("ArrowDown");
      await expect
        .poll(() => focusedCellPosition(page))
        .toEqual({ role: "gridcell", row: start.row + 1, col: start.col });

      await page.keyboard.press("ArrowRight");
      await expect
        .poll(() => focusedCellPosition(page))
        .toEqual({ role: "gridcell", row: start.row + 1, col: start.col + 1 });

      await page.keyboard.press("ArrowUp");
      await expect
        .poll(() => focusedCellPosition(page))
        .toEqual({ role: "gridcell", row: start.row, col: start.col + 1 });

      await page.keyboard.press("ArrowLeft");
      await expect.poll(() => focusedCellPosition(page)).toEqual(start);
    });

    test("speaks the row and column far down the virtualized rows", async ({
      page,
    }) => {
      const grid = page.getByRole("grid");
      await expect(grid).toHaveAttribute("aria-rowcount", "202");
      await grid
        .locator("[role=row][aria-rowindex='2'] [role=gridcell]")
        .nth(1)
        .click();
      await startScreenReader(page);

      await page.keyboard.press("ControlOrMeta+ArrowDown");
      await expect
        .poll(() => focusedCellPosition(page))
        .toEqual({ role: "gridcell", row: 201, col: 2 });
      await expect(grid.locator("[role=row][aria-rowindex='2']")).toHaveCount(
        0,
      );
      await expect
        .poll(() => readAllSpokenPhrases(page))
        .toContainEqual(
          expect.stringMatching(/^gridcell, .+, column index 2, not selected$/),
        );

      let rowPhrase: string | undefined;
      for (let step = 0; step < 6 && !rowPhrase?.startsWith("row, "); step++) {
        await page.evaluate(() =>
          (window as unknown as ScreenReaderWindow).screenReader.previous(),
        );
        rowPhrase = (await readAllSpokenPhrases(page)).at(-1);
      }
      expect(rowPhrase).toMatch(/^row, .+, row index 201, not selected$/);
    });

    test("keeps focus on the cell and header on Escape", async ({ page }) => {
      const grid = page.getByRole("grid");
      const cell = grid.locator(
        "[data-slot=data-grid-body] [role=row][aria-rowindex='3'] [role=gridcell][aria-colindex='3']",
      );
      await cell.click();
      await expect(cell).toBeFocused();

      await page.keyboard.press("Escape");
      await expect(cell).toBeFocused();
      await expect(cell).toHaveAttribute("data-focused", "");

      await page.keyboard.press("ArrowDown");
      await expect
        .poll(() => focusedCellPosition(page))
        .toEqual({ role: "gridcell", row: 4, col: 3 });

      await page.keyboard.press("Enter");
      await expect(grid.locator("[data-editing]")).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(grid.locator("[data-editing]")).toHaveCount(0);
      await expect
        .poll(() => focusedCellPosition(page))
        .toEqual({ role: "gridcell", row: 4, col: 3 });

      const header = grid.getByRole("columnheader").nth(2).getByRole("button");
      for (let row = 4; row > 1; row--) await page.keyboard.press("ArrowUp");
      await expect(header).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(header).toBeFocused();
    });

    test("announces the same column move by drag and keyboard, and cancels on Escape", async ({
      page,
    }) => {
      const grid = page.getByRole("grid");
      const name = grid.getByRole("columnheader", { name: "Name" });
      const email = grid.getByRole("columnheader", { name: "Email" });
      const indicator = grid.locator("[data-slot=data-grid-column-drop]");
      const target = await email.boundingBox();
      if (!target) throw new Error("Missing Email header");

      const dragName = async () => {
        await name.getByRole("button").hover();
        await page.mouse.down();
        await page.mouse.move(target.x + 20, target.y + target.height / 2, {
          steps: 5,
        });
        await expect(indicator).toBeVisible();
      };

      await startScreenReader(page);
      await dragName();
      await page.keyboard.press("Escape");
      await expect(indicator).toBeHidden();
      await page.mouse.up();
      await expect(name).toHaveAttribute("aria-colindex", "2");
      await expect(page.getByRole("menu")).toHaveCount(0);
      await expectSpokenAnnouncements(page, []);

      await dragName();
      await page.mouse.up();
      await expect(indicator).toBeHidden();
      await expect(name).toHaveAttribute("aria-colindex", "3");
      await expect(gridCell(page, 1, "name")).toHaveAttribute(
        "aria-colindex",
        "3",
      );
      await expectSpokenAnnouncements(page, ["polite: Name moved to column 3"]);

      await name.getByRole("button").focus();
      await page.keyboard.press("Shift+ArrowLeft");
      await expect(name).toHaveAttribute("aria-colindex", "2");
      await expectSpokenAnnouncements(page, ["polite: Name moved to column 2"]);
      await page.keyboard.press("Shift+ArrowRight");
      await expect(name).toHaveAttribute("aria-colindex", "3");
      await expectSpokenAnnouncements(page, ["polite: Name moved to column 3"]);
    });

    test("sorts from the header menu with the keyboard", async ({ page }) => {
      const grid = page.getByRole("grid");
      const header = grid.getByRole("columnheader", { name: "Name" });
      await tabUntilFocused(
        page,
        grid.locator("[data-slot=data-grid-body] [role=gridcell]:focus"),
      );

      await page.keyboard.press("ArrowUp");
      await expect(header.getByRole("button")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("menuitemcheckbox", { name: "Sort ascending" }),
      ).toBeFocused();
      await page.keyboard.press("Enter");

      await expect(announcer(page)).toHaveText("Sorted by Name, ascending");
      await expect(header).toHaveAttribute("aria-sort", "ascending");
      await expect(sortedHeaders(page)).toHaveCount(1);
    });

    test("speaks each sort and selection change once", async ({ page }) => {
      const grid = page.getByRole("grid");
      await startScreenReader(page);

      await grid
        .getByRole("columnheader", { name: "Name" })
        .getByRole("button")
        .click();
      await page
        .getByRole("menuitemcheckbox", { name: "Sort ascending" })
        .click();
      await expectSpokenAnnouncements(page, [
        "polite: Sorted by Name, ascending",
      ]);

      await grid
        .getByRole("gridcell", { name: "Select row 1", exact: true })
        .click();
      await expectSpokenAnnouncements(page, ["polite: Row 1 selected"]);
    });

    test("speaks each paste once, with what it skipped and added", async ({
      page,
      context,
    }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      const grid = page.getByRole("grid");
      const toast = page.locator("[data-sonner-toast]").first();
      await startScreenReader(page);

      await grid
        .locator("[role=row][aria-rowindex='2'] [role=gridcell]")
        .nth(1)
        .click();
      await writeClipboard(page, "Ada Lovelace\t36\nGrace Hopper\t85");
      await page.keyboard.press("ControlOrMeta+v");
      await expectSpokenOnce(page, "4 cells pasted");
      await expect(toast).toHaveText("4 cells pasted");

      await writeClipboard(page, "Ada Lovelace\tnot a number");
      await page.keyboard.press("ControlOrMeta+v");
      await expectSpokenOnce(page, "1 cell pasted, 1 skipped");

      await page.keyboard.press("ControlOrMeta+ArrowDown");
      await writeClipboard(page, "Ada Lovelace\nGrace Hopper\nAlan Turing");
      await page.keyboard.press("ControlOrMeta+v");
      await page.getByRole("button", { name: "Continue" }).click();
      await expectSpokenOnce(page, "3 cells pasted, 2 rows added");

      await page.keyboard.press("ControlOrMeta+z");
      await expectSpokenOnce(page, "Undo: Name updated, 2 rows added");

      await page.keyboard.press("ControlOrMeta+Shift+z");
      await expectSpokenOnce(page, "Redo: Name updated, 2 rows added");
    });

    test("speaks each search match count once", async ({ page }) => {
      await page.getByRole("gridcell").nth(1).click();
      await page.keyboard.press("ControlOrMeta+f");
      const search = page.getByRole("textbox", { name: "Find in table" });
      await startScreenReader(page);

      await search.fill("ab");
      await expect
        .poll(() => readSpokenPhrases(page))
        .toContain("polite: 1 of 49");
      await page.waitForTimeout(ANNOUNCEMENT_SETTLE_MS);
      expect(
        (await readSpokenPhrases(page)).filter(
          (phrase) => phrase === "polite: 1 of 49",
        ),
      ).toHaveLength(1);
    });

    test("speaks an edit, its undo and its redo", async ({ page }) => {
      const nameCell = page
        .getByRole("grid")
        .getByRole("row")
        .nth(1)
        .getByRole("gridcell")
        .nth(1);
      const toast = page.locator("[data-sonner-toast]").first();
      await nameCell.click();
      await startScreenReader(page);

      await page.keyboard.press("Enter");
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type("Edited");
      await page.keyboard.press("Enter");
      await expectSpokenAnnouncements(page, ["polite: Name updated"]);

      await page.keyboard.press("ControlOrMeta+z");
      await expectSpokenOnce(page, "Undo: Name updated");
      await expect(toast).toHaveText("Action undone");
      await expectHiddenFromTree(page, "Action undone");

      await page.keyboard.press("ControlOrMeta+Shift+z");
      await expectSpokenOnce(page, "Redo: Name updated");
      await expect(toast).toHaveText("Action redone");
      await expectHiddenFromTree(page, "Action redone");
    });

    test("exposes row selection on the row, cells and checkboxes", async ({
      page,
    }) => {
      const grid = page.getByRole("grid");
      const headerRow = grid.getByRole("row").first();
      const firstRow = grid.getByRole("row").nth(1);

      await expect(firstRow).toMatchAriaSnapshot(`
        - row [selected=false]:
          - gridcell "Select row 1":
            - checkbox "Select row 1" [checked=false]
          - gridcell [selected=false]
      `);

      await grid
        .getByRole("gridcell", { name: "Select row 1", exact: true })
        .click();

      await expect(announcer(page)).toHaveText("Row 1 selected");
      await expect(firstRow).toMatchAriaSnapshot(`
        - row [selected]:
          - gridcell "Select row 1":
            - checkbox "Select row 1" [checked]
          - gridcell [selected]
      `);
      await expect(headerRow).toMatchAriaSnapshot(`
        - row:
          - columnheader "Select all":
            - checkbox "Select all" [checked=mixed]
      `);
    });

    test("opens the context menu on its first item", async ({ page }) => {
      const cell = gridCell(page, 2, "name");
      await cell.click();

      await page.keyboard.press("Shift+F10");
      await expect(page.locator("[role=menu]:focus-within")).toHaveCount(1);
      await page.keyboard.press("ArrowDown");
      await expect(page.locator("[role=menuitem]:focus")).toHaveCount(1);
      await expect(cell).toHaveAttribute("data-focused", "");

      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toHaveCount(0);
      await expect(cell).toBeFocused();
    });

    test("saves a select option from the keyboard and closes", async ({
      page,
    }) => {
      const cell = gridCell(page, 1, "department");
      await cell.click();
      const before = await cell.textContent();

      await page.keyboard.press("Enter");
      await expect(page.getByRole("option", { selected: true })).toBeVisible();
      await page.keyboard.press("ArrowDown");
      await expect(cell).toHaveText(before ?? "");
      await page.keyboard.press("Enter");

      await expect(page.getByRole("option")).toHaveCount(0);
      await expect(cell).not.toHaveText(before ?? "");
      await expect(cell).toBeFocused();
    });

    test("saves a picked day from the keyboard and closes", async ({
      page,
    }) => {
      const cell = gridCell(page, 1, "startDate");
      await cell.click();
      const before = await cell.textContent();

      await page.keyboard.press("Enter");
      await expect(page.locator("[data-grid-cell-editor]")).toHaveCount(1);
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Enter");

      await expect(page.locator("[data-grid-cell-editor]")).toHaveCount(0);
      await expect(cell).not.toHaveText(before ?? "");
      await expect(cell).toBeFocused();
    });

    test("focuses the multi-select search", async ({ page }) => {
      const cell = gridCell(page, 5, "skills");
      await cell.click();

      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("combobox", { name: "Search Skills" }),
      ).toBeFocused();
    });

    test("matches the focused cell ring when opening an overlay editor", async ({
      page,
    }) => {
      const cell = gridCell(page, 5, "feedback");
      await cell.click();
      const ring = await cell.evaluate(getRing);

      await page.keyboard.press("Enter");
      const editor = page.locator("[data-grid-cell-editor]");
      await expect(editor).toBeVisible();
      await expect.poll(() => editor.evaluate(getRing)).toEqual(ring);

      function getRing(element: Element) {
        const rect = element.getBoundingClientRect();
        return {
          left: rect.left + element.clientLeft,
          top: rect.top + element.clientTop,
          shadow: getComputedStyle(element).boxShadow,
        };
      }
    });

    for (const columnId of POPOVER_EDITOR_COLUMNS) {
      test(`keeps the scroll position when opening the ${columnId} editor`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: 1440, height: 640 });
        const grid = page.locator("[data-slot=data-grid]");
        const cell = gridCell(page, 20, columnId);
        await grid.evaluate(async (element, columnId) => {
          const getCell = () =>
            element.querySelector(
              `[data-slot=data-grid-row][data-index="20"] [data-column-id="${columnId}"]`,
            );
          element.scrollTop = 600;
          await new Promise((resolve) => requestAnimationFrame(resolve));
          while (
            !getCell() &&
            element.scrollLeft + element.clientWidth < element.scrollWidth
          ) {
            element.scrollBy(element.clientWidth / 2, 0);
            await new Promise((resolve) => requestAnimationFrame(resolve));
            await new Promise((resolve) => requestAnimationFrame(resolve));
          }
          getCell()?.scrollIntoView({ block: "center", inline: "center" });
          window.scrollBy(0, element.getBoundingClientRect().top - 40);
        }, columnId);
        await expect(async () => {
          await cell.click();
          await expect(cell).toBeFocused({ timeout: 500 });
        }).toPass();
        const getScroll = () =>
          grid.evaluate((element) => [
            window.scrollY,
            element.scrollLeft,
            element.scrollTop,
          ]);
        const before = await getScroll();

        await page.keyboard.press("Enter");
        await expect(page.locator("[data-grid-cell-editor]")).toBeVisible();
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
        expect(await getScroll()).toEqual(before);
      });

      for (const axis of ["x", "y"] as const) {
        test(`keeps the ${columnId} editor on its cell while scrolling ${axis === "x" ? "horizontally" : "vertically"}`, async ({
          page,
        }) => {
          const grid = page.locator("[data-slot=data-grid]");
          const cell = gridCell(page, 5, columnId);
          await grid.evaluate(async (element, columnId) => {
            const getCell = () =>
              element.querySelector(
                `[data-slot=data-grid-row][data-index="5"] [data-column-id="${columnId}"]`,
              );
            while (
              !getCell() &&
              element.scrollLeft + element.clientWidth < element.scrollWidth
            ) {
              element.scrollBy(element.clientWidth / 2, 0);
              await new Promise((resolve) => requestAnimationFrame(resolve));
              await new Promise((resolve) => requestAnimationFrame(resolve));
            }
            getCell()?.scrollIntoView({ block: "nearest", inline: "center" });
          }, columnId);
          await expect(async () => {
            await cell.click();
            await expect(cell).toBeFocused({ timeout: 500 });
          }).toPass();
          await page.keyboard.press("Enter");
          await expect(page.locator("[data-grid-cell-editor]")).toBeVisible();

          const samples = await grid.evaluate(
            async (element, { axis, columnId }) => {
              const cell = element.querySelector(
                `[data-slot=data-grid-row][data-index="5"] [data-column-id="${columnId}"]`,
              );
              const getEditor = () =>
                document.querySelector("[data-grid-cell-editor]");
              const nextFrame = () =>
                new Promise((resolve) => requestAnimationFrame(resolve));
              const getOffset = () => {
                const editor = getEditor();
                if (!cell || !editor?.getClientRects().length) return null;
                const cellRect = cell.getBoundingClientRect();
                const editorRect = editor.getBoundingClientRect();
                return {
                  x: editorRect.left - cellRect.left,
                  y: editorRect.top - cellRect.top,
                };
              };

              await nextFrame();
              await nextFrame();
              const start = getOffset();
              const room =
                axis === "x"
                  ? element.scrollLeft
                  : element.scrollHeight -
                    element.clientHeight -
                    element.scrollTop;
              const step =
                axis === "x" && room < 96 ? 4 : axis === "x" ? -4 : 4;
              const results: { drift: number | null; scrolled: number }[] = [];
              const origin =
                axis === "x" ? element.scrollLeft : element.scrollTop;
              const record = () => {
                const offset = getOffset();
                results.push({
                  drift:
                    start && offset
                      ? Math.max(
                          Math.abs(offset.x - start.x),
                          Math.abs(offset.y - start.y),
                        )
                      : null,
                  scrolled: Math.abs(
                    (axis === "x" ? element.scrollLeft : element.scrollTop) -
                      origin,
                  ),
                });
              };

              for (let index = 0; index < 24; index++) {
                element.scrollBy(
                  axis === "x" ? step : 0,
                  axis === "y" ? step : 0,
                );
                record();
                await nextFrame();
                record();
              }
              return results;
            },
            { axis, columnId },
          );

          expect(samples.at(-1)?.scrolled).toBe(96);
          for (const sample of samples) {
            expect(sample.drift).not.toBeNull();
            expect(sample.drift).toBeLessThanOrEqual(1);
          }
          await expect(page.locator("[data-grid-cell-editor]")).toBeVisible();
        });
      }
    }

    test("reverts long text on Escape", async ({ page }) => {
      const cell = gridCell(page, 1, "feedback");
      await cell.click();
      const before = await cell.textContent();

      await page.keyboard.press("Enter");
      const textarea = page.getByRole("textbox", { name: "Feedback" });
      await expect(textarea).toBeFocused();
      await page.keyboard.press("End");
      await page.keyboard.type(" Escaped");
      await expect(cell).toContainText("Escaped");
      // Past the editor's 300 ms auto-save, so Escape has to undo a saved value.
      await page.waitForTimeout(500);
      await page.keyboard.press("Escape");

      await expect(textarea).toHaveCount(0);
      await expect(cell).toHaveText(before ?? "");
      await expect(cell).toBeFocused();
    });

    test("saves long text and moves on with Tab", async ({ page }) => {
      const cell = gridCell(page, 1, "feedback");
      await cell.click();

      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("textbox", { name: "Feedback" }),
      ).toBeFocused();
      await page.keyboard.press("End");
      await page.keyboard.type(" Tabbed");
      await page.keyboard.press("Tab");

      await expect(cell).toContainText("Tabbed");
      await expect(gridCell(page, 1, "department")).toBeFocused();
    });
  });
}

function focusedCellPosition(page: Page) {
  return page.evaluate(() => {
    const cell = document.activeElement;
    return {
      role: cell?.getAttribute("role") ?? null,
      row: Number(cell?.closest("[role=row]")?.getAttribute("aria-rowindex")),
      col: Number(cell?.getAttribute("aria-colindex")),
    };
  });
}

function announcer(page: Page) {
  return page.locator("[data-live-announcer=polite]");
}

// The virtual reader reads aria-hidden text in live regions, so Chromium's tree
// decides whether a toast is exposed as well.
async function expectSpokenOnce(page: Page, message: string) {
  await expect
    .poll(() => readSpokenPhrases(page))
    .toContain(`polite: ${message}`);
  await page.waitForTimeout(ANNOUNCEMENT_SETTLE_MS);
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  expect(
    nodes.filter(
      (node) =>
        !node.ignored &&
        node.role?.value === "StaticText" &&
        node.name?.value === message,
    ),
  ).toHaveLength(1);
  await cdp.detach();
  await clearSpokenPhraseLog(page);
}

async function expectHiddenFromTree(page: Page, text: string) {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  expect(
    nodes.filter((node) => !node.ignored && node.name?.value?.includes(text)),
  ).toEqual([]);
  await cdp.detach();
}

function clearSpokenPhraseLog(page: Page) {
  return page.evaluate(() =>
    (
      window as unknown as ScreenReaderWindow
    ).screenReader.clearSpokenPhraseLog(),
  );
}

function readSpokenPhrases(page: Page) {
  return page.evaluate(async () => {
    const { screenReader } = window as unknown as ScreenReaderWindow;
    const phrases = await screenReader.spokenPhraseLog();
    return phrases.filter((phrase) => /^(polite|assertive): /.test(phrase));
  });
}

function gridCell(page: Page, row: number, columnId: string) {
  return page.locator(
    `[data-slot=data-grid-body] [role=row][aria-rowindex='${row + 1}'] [data-slot=data-grid-cell][data-column-id='${columnId}']`,
  );
}

function writeClipboard(page: Page, text: string) {
  return page.evaluate((value) => navigator.clipboard.writeText(value), text);
}

function readAllSpokenPhrases(page: Page) {
  return page.evaluate(() =>
    (window as unknown as ScreenReaderWindow).screenReader.spokenPhraseLog(),
  );
}

async function expectNoAxeViolations(page: Page, testInfo: TestInfo) {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  await testInfo.attach("axe-violations", {
    body: JSON.stringify(results.violations, null, 2),
    contentType: "application/json",
  });

  expect(
    results.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.length,
    })),
  ).toEqual([]);
}

async function startScreenReader(page: Page) {
  await page.evaluate(async (source) => {
    const url = URL.createObjectURL(
      new Blob([source], { type: "text/javascript" }),
    );
    const { virtual: screenReader } = await import(url);
    await screenReader.start({ container: document.body });
    (window as unknown as ScreenReaderWindow).screenReader = screenReader;
  }, SCREEN_READER_SOURCE);
}

async function expectSpokenAnnouncements(page: Page, expected: string[]) {
  await expect.poll(() => readSpokenPhrases(page)).toEqual(expected);
  await page.waitForTimeout(ANNOUNCEMENT_SETTLE_MS);
  expect(await readSpokenPhrases(page)).toEqual(expected);

  await page.evaluate(() =>
    (
      window as unknown as ScreenReaderWindow
    ).screenReader.clearSpokenPhraseLog(),
  );
}

function sortedHeaders(page: Page) {
  return page.locator(
    "[role=columnheader][aria-sort=ascending], [role=columnheader][aria-sort=descending], th[aria-sort=ascending], th[aria-sort=descending]",
  );
}

async function tabUntilFocused(page: Page, target: Locator) {
  await page.locator("body").click({ position: { x: 1, y: 1 } });

  for (let index = 0; index < MAX_TABS; index++) {
    await page.keyboard.press("Tab");
    if ((await target.count()) > 0) return;
  }

  throw new Error(`Tab never reached the target in ${MAX_TABS} presses.`);
}
