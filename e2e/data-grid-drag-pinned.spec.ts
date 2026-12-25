import { expect, type Locator, type Page, test } from "@playwright/test";

for (const base of ["radix", "base", "ui-sdk"]) {
  for (const dir of ["ltr", "rtl"] as const) {
    test(`${base} ${dir} drags a selection to the outermost pinned column`, async ({
      page,
    }) => {
      await page.goto(`/bases/${base}?view=grid&dir=${dir}`, {
        waitUntil: "networkidle",
      });

      const side = dir === "rtl" ? "left" : "right";
      await pin(page, "name", side);
      await pin(page, "age", side);

      const start = await getBox(cell(page, "email", 1));
      const end = await getBox(cell(page, "email", 3));
      const grid = await getBox(page.getByRole("grid"));
      await page.mouse.move(
        start.x + start.width / 2,
        start.y + start.height / 2,
      );
      await page.mouse.down();
      await page.mouse.move(
        dir === "rtl" ? grid.x - 10 : grid.x + grid.width + 10,
        end.y + end.height / 2,
      );

      for (const columnId of ["age", "name"]) {
        await expect(cell(page, columnId, 2)).toHaveAttribute(
          "data-selected",
          "",
        );
      }
      await page.mouse.up();

      await page.keyboard.press(
        dir === "rtl" ? "Shift+ArrowRight" : "Shift+ArrowLeft",
      );
      await expect(cell(page, "name", 2)).not.toHaveAttribute("data-selected");
      await expect(cell(page, "age", 2)).toHaveAttribute("data-selected", "");
    });
  }
}

function cell(page: Page, columnId: string, rowIndex: number) {
  return page.locator(
    `[data-slot=data-grid-row][data-index="${rowIndex}"] [data-slot=data-grid-cell][data-column-id="${columnId}"]:not([data-preview])`,
  );
}

async function pin(page: Page, columnId: string, side: "left" | "right") {
  await page
    .locator(`[role=columnheader][data-column-id="${columnId}"] button`)
    .first()
    .click();
  await page.getByRole("menuitem", { name: `Pin to ${side}` }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
}

async function getBox(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error("Missing element");
  return box;
}
