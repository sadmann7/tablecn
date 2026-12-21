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
        await page.getByRole("menuitem", { name: `Move ${endSide}` }).click();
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
          await move.and(page.locator(":not([data-disabled])")).click();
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
    });
  }
}

async function checkRow(page: Page) {
  const checkbox = page
    .locator('[data-slot=data-grid-row][data-index="2"]')
    .getByRole("checkbox")
    .first();
  await checkbox.click();
  await expect(checkbox).toBeChecked();
}

async function copyValues(page: Page) {
  await page.evaluate(() => navigator.clipboard.writeText(""));
  await page.getByRole("grid").press("ControlOrMeta+c");
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .not.toBe("");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  return text.split("\t").sort();
}

async function openMenu(page: Page, id: string) {
  await header(page, id).getByRole("button").first().click();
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
