import { expect, type Locator, type Page, test } from "@playwright/test";

const LONG_TEXT_COLUMN = "feedback";
const SELECT_COLUMN = "department";

test.use({ viewport: { width: 900, height: 900 } });

for (const base of ["radix", "base", "ui-sdk"]) {
  for (const dir of ["ltr", "rtl"]) {
    test.describe(`${base} ${dir}`, () => {
      const startSide = dir === "rtl" ? "right" : "left";
      const endSide = dir === "rtl" ? "left" : "right";

      test.beforeEach(async ({ page }) => {
        await page.goto(`/bases/${base}?view=grid&dir=${dir}`, {
          waitUntil: "networkidle",
        });
      });

      test("an open editor scrolls behind the pinned columns", async ({
        page,
      }) => {
        const target = cell(page, LONG_TEXT_COLUMN);
        await openEditor(page, target);

        for (const pinnedColumn of ["select", "actions"]) {
          await scrollUnder(page, editor(page), cell(page, pinnedColumn, 4));
          expect(await getTopElement(cell(page, pinnedColumn, 4))).toBe("cell");
        }
      });

      test("an open editor stays behind the pinned columns during a fast scroll", async ({
        page,
      }) => {
        expect(await getAreRowsTransformed(page)).toBe(true);
        await openEditor(page, cell(page, LONG_TEXT_COLUMN));
        expect(await getAreRowsTransformed(page)).toBe(false);
      });

      test("a cell partly behind a pinned column scrolls into view before its editor opens", async ({
        page,
      }) => {
        const target = cell(page, LONG_TEXT_COLUMN);
        await target.click();
        for (const pinnedColumn of ["select", "actions"]) {
          const pinned = cell(page, pinnedColumn);
          await scrollUnder(page, target, pinned);
          await page.keyboard.press("Enter");
          await expect(editor(page)).toBeVisible();
          await expect.poll(() => getOverlap(target, pinned)).toBe(0);
          await expect.poll(() => getOverlap(editor(page), pinned)).toBe(0);
          await page.keyboard.press("Escape");
          await expect(editor(page)).toHaveCount(0);
        }
      });

      test("the editor of a pinned cell stays on top", async ({ page }) => {
        await page
          .locator(
            `[role=columnheader][data-column-id="${LONG_TEXT_COLUMN}"] button`,
          )
          .click();
        await page
          .getByRole("menuitem", { name: /^Pin to (left|right)$/ })
          .first()
          .click();
        await expect(page.getByRole("menu")).toHaveCount(0);
        const target = cell(page, LONG_TEXT_COLUMN);
        await openEditor(page, target);
        await scrollBy(page, dir === "rtl" ? -200 : 200);

        expect(await getTopElement(cell(page, LONG_TEXT_COLUMN, 4))).toBe(
          "editor",
        );
        const cellBox = await getBox(target);
        const editorBox = await getBox(editor(page));
        expect(Math.abs(cellBox.y - editorBox.y)).toBeLessThan(2);
      });

      for (const [pins, startPins, endPins] of [
        ["start pins", ["name"], []],
        ["end pins", [], ["name"]],
        ["pins on both sides", ["age"], ["name"]],
        ["a pinned cell", [LONG_TEXT_COLUMN], ["name"]],
      ] as const) {
        test(`the whole editor shows on a phone over ${pins}`, async ({
          page,
        }) => {
          for (const id of startPins) await pin(page, id, startSide);
          for (const id of endPins) await pin(page, id, endSide);
          await cell(page, "age").click();
          await page.setViewportSize({ width: 390, height: 844 });

          for (const columnId of [LONG_TEXT_COLUMN, SELECT_COLUMN]) {
            await focusColumn(page, columnId);
            await page.keyboard.press("Enter");
            await expect(editor(page)).toBeVisible();
            await expect.poll(() => getHiddenWidth(page)).toBe(0);
            await page.keyboard.press("Escape");
            await expect(editor(page)).toHaveCount(0);
          }
        });
      }

      test("an editor over the pins stays on its cell when it grows after a scroll", async ({
        page,
      }) => {
        await pin(page, "name", startSide);
        await cell(page, "age").click();
        await page.setViewportSize({ width: 390, height: 844 });
        await focusColumn(page, LONG_TEXT_COLUMN);
        await page.keyboard.press("Enter");
        await expect.poll(() => getHiddenWidth(page)).toBe(0);

        const target = cell(page, LONG_TEXT_COLUMN);
        const getOffset = async () =>
          Math.round((await getBox(editor(page))).x - (await getBox(target)).x);
        const offset = await getOffset();
        const { height } = await getBox(editor(page));
        await scrollBy(page, dir === "rtl" ? -120 : 120);
        await editor(page)
          .getByRole("textbox")
          .evaluate((node: HTMLElement) => {
            node.style.minHeight = `${node.offsetHeight + 60}px`;
          });
        await expect
          .poll(async () => (await getBox(editor(page))).height)
          .toBeGreaterThan(height);

        expect(await getOffset()).toBe(offset);
      });

      test("an open editor stays in view when the grid narrows after a scroll", async ({
        page,
      }) => {
        await openEditor(page, cell(page, LONG_TEXT_COLUMN));
        await scrollBy(page, dir === "rtl" ? -400 : 400);
        await page.setViewportSize({ width: 390, height: 844 });
        await expect.poll(() => getHiddenWidth(page)).toBe(0);
      });
    });
  }
}

function cell(page: Page, columnId: string, rowIndex = 2) {
  return page.locator(
    `[data-slot=data-grid-row][data-index="${rowIndex}"] [data-slot=data-grid-cell][data-column-id="${columnId}"]:not([data-preview])`,
  );
}

function editor(page: Page) {
  return page.locator("[data-grid-cell-editor]");
}

async function pin(page: Page, columnId: string, side: "left" | "right") {
  await page
    .locator(`[role=columnheader][data-column-id="${columnId}"] button`)
    .first()
    .click();
  await page.getByRole("menuitem", { name: `Pin to ${side}` }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
}

async function focusColumn(page: Page, columnId: string) {
  const target = cell(page, columnId);
  await page.keyboard.press("Home");
  for (let step = 0; step < 15; step++) {
    if ((await target.count()) && (await getIsFocused(target))) return;
    await page.keyboard.press("Tab");
  }
  await expect(target).toBeFocused();
}

function getIsFocused(target: Locator) {
  return target.evaluate((node) => node === document.activeElement);
}

// How much of the editor falls outside the grid or under something else.
function getHiddenWidth(page: Page) {
  return editor(page).evaluate((node) => {
    const grid = document.querySelector('[role="grid"]');
    if (!grid) throw new Error("Missing grid");
    const gridBox = grid.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    let hidden = 0;
    for (let x = box.left + 2; x < box.right - 1; x += 4) {
      const hit = document.elementFromPoint(x, box.top + box.height / 2);
      const isInGrid = x > gridBox.left && x < gridBox.right;
      if (!isInGrid || !hit || !node.contains(hit)) hidden += 4;
    }
    return hidden;
  });
}

async function openEditor(page: Page, target: Locator) {
  await target.click();
  await page.keyboard.press("Enter");
  await expect(editor(page)).toBeVisible();
}

function scrollBy(page: Page, left: number) {
  return page.getByRole("grid").evaluate(async (grid, left) => {
    grid.scrollLeft += left;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }, left);
}

// A transformed row or wrapper keeps its pinned cells under the editor.
function getAreRowsTransformed(page: Page) {
  return page.getByRole("grid").evaluate(async (grid) => {
    let isTransformed = false;
    for (let i = 0; i < 10; i++) {
      grid.scrollTop += 900;
      await new Promise(requestAnimationFrame);
      await new Promise((resolve) => setTimeout(resolve));
      const rows = grid.querySelectorAll<HTMLElement>(
        "[data-slot=data-grid-rows], [data-slot=data-grid-row]",
      );
      isTransformed ||= [...rows].some((row) => row.style.transform !== "");
    }
    grid.scrollTop = 0;
    await new Promise((resolve) => setTimeout(resolve, 400));
    return isTransformed;
  });
}

// Scrolls until the pinned cell's inner edge runs through the target's middle.
async function scrollUnder(page: Page, target: Locator, pinnedCell: Locator) {
  const box = await getBox(target);
  const pinned = await getBox(pinnedCell);
  const grid = await getBox(page.getByRole("grid"));
  const isLeft = pinned.x < grid.x + grid.width / 2;
  const edge = isLeft ? pinned.x + pinned.width : pinned.x;
  await scrollBy(page, box.x + box.width / 2 - edge);
  expect(await getOverlap(target, pinnedCell)).toBeGreaterThan(20);
}

async function getOverlap(a: Locator, b: Locator) {
  const [boxA, boxB] = [await getBox(a), await getBox(b)];
  return Math.max(
    0,
    Math.round(
      Math.min(boxA.x + boxA.width, boxB.x + boxB.width) -
        Math.max(boxA.x, boxB.x),
    ),
  );
}

function getTopElement(target: Locator) {
  return target.evaluate((node) => {
    const { left, top, width, height } = node.getBoundingClientRect();
    const hit = document.elementFromPoint(left + width / 2, top + height / 2);
    if (hit?.closest("[data-grid-cell-editor]")) return "editor";
    return hit && node.contains(hit) ? "cell" : "other";
  });
}

async function getBox(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error("Missing element");
  return box;
}
