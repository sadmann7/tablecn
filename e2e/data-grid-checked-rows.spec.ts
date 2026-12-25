import { expect, type Locator, type Page, test } from "@playwright/test";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

for (const base of ["radix", "base", "ui-sdk"]) {
  for (const dir of ["ltr", "rtl"] as const) {
    test.describe(`${base} ${dir}`, () => {
      const [startSide, endSide] =
        dir === "rtl"
          ? (["right", "left"] as const)
          : (["left", "right"] as const);

      test.beforeEach(async ({ page }) => {
        await page.goto(`/bases/${base}?view=grid&dir=${dir}`, {
          waitUntil: "networkidle",
        });
      });

      test("a checked row copies every value after its columns move", async ({
        page,
      }) => {
        await checkRow(page);
        const values = await copyValues(page);
        expect(values.length).toBeGreaterThan(5);

        await header(page, "name").dragTo(header(page, "email"));
        await expect(header(page, "name")).not.toHaveAttribute(
          "aria-colindex",
          "2",
        );
        expect(await copyValues(page)).toEqual(values);

        await openMenu(page, "age");
        await page
          .getByRole("menuitem", { name: `Move ${endSide}` })
          .press("Enter");
        await expect(header(page, "age")).toHaveAttribute("aria-colindex", "3");
        expect(await copyValues(page)).toEqual(values);
      });

      test("a checked row copies every value after its pinned columns move", async ({
        page,
      }) => {
        await pin(page, "name", startSide);
        await pin(page, "age", startSide);
        await pin(page, "email", endSide);
        await pin(page, "feedback", endSide);
        await checkRow(page);
        const values = await copyValues(page);

        for (const id of ["name", "feedback"]) {
          const column = header(page, id);
          const before = await column.getAttribute("aria-colindex");
          await openMenu(page, id);
          const move = page.getByRole("menuitem", { name: /^Move / });
          await move.and(page.locator(":not([data-disabled])")).press("Enter");
          await expect(column).not.toHaveAttribute(
            "aria-colindex",
            before ?? "",
          );
          expect(await copyValues(page)).toEqual(values);
        }

        await header(page, "age").dragTo(header(page, "name"));
        await expect(header(page, "age")).toHaveAttribute("aria-colindex", "3");
        expect(await copyValues(page)).toEqual(values);
      });

      for (const [from, to] of [
        [1, 4],
        [4, 1],
      ] as const) {
        test(`Shift+click on row ${to} checks the rows from row ${from}`, async ({
          page,
        }) => {
          await selectCell(page, from).click();
          await selectCell(page, to).click({ modifiers: ["Shift"] });
          await expect.poll(() => getCheckedRows(page)).toEqual([1, 2, 3, 4]);
        });

        test(`Shift+Space on row ${to} checks the rows from row ${from}`, async ({
          page,
        }) => {
          await selectCell(page, from).click();
          for (let row = from; row !== to; row += Math.sign(to - from)) {
            await page.keyboard.press(from < to ? "ArrowDown" : "ArrowUp");
          }
          await page.keyboard.press("Shift+Space");
          await expect.poll(() => getCheckedRows(page)).toEqual([1, 2, 3, 4]);
        });
      }

      for (const distance of [0, 300]) {
        test(`checking a row keeps the grid ${distance}px sideways`, async ({
          page,
        }) => {
          const grid = page.getByRole("grid");
          const scrollLeft = await grid.evaluate(
            (element, left) => {
              element.scrollLeft = left;
              return element.scrollLeft;
            },
            dir === "rtl" ? -distance : distance,
          );

          await checkRow(page);

          expect(await grid.evaluate((element) => element.scrollLeft)).toBe(
            scrollLeft,
          );
        });
      }
    });
  }
}

async function checkRow(page: Page) {
  const cell = selectCell(page, 2);
  await cell.click();
  await expect(cell.getByRole("checkbox")).toBeChecked();
}

function selectCell(page: Page, rowIndex: number): Locator {
  return page.locator(
    `[data-slot=data-grid-row][data-index="${rowIndex}"] [data-slot=data-grid-cell][data-column-id="select"]`,
  );
}

function getCheckedRows(page: Page) {
  return page
    .locator("[data-slot=data-grid-row][aria-selected=true]")
    .evaluateAll((rows) =>
      rows.map((row) => Number(row.getAttribute("data-index"))),
    );
}

async function copyValues(page: Page) {
  await page.evaluate(() => navigator.clipboard.writeText(""));
  await expect(page.getByRole("menu")).toHaveCount(0);
  // Radix returns focus to the grid a moment after its menu is gone.
  await expect(page.locator("[role=grid]:focus-within")).toHaveCount(1);
  await page.keyboard.press("ControlOrMeta+c");
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .not.toBe("");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  return text.split("\t").sort();
}

// A pointer press on a header unchecks every row, unlike a click from assistive technology.
async function openMenu(page: Page, id: string) {
  await header(page, id)
    .getByRole("button")
    .first()
    .evaluate((button: HTMLElement) => button.click());
  await expect(page.getByRole("menu")).toBeVisible();
}

async function pin(page: Page, id: string, side: "left" | "right") {
  await openMenu(page, id);
  await page.getByRole("menuitem", { name: `Pin to ${side}` }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
}

function header(page: Page, id: string): Locator {
  return page.locator(`[role=columnheader][data-column-id="${id}"]`);
}
