import { expect, type Page, test } from "@playwright/test";

const SPREADSHEET_ROWS = [
  ["$85,123.00", "TRUE"],
  ["(1,250.40)", "FALSE"],
  ["$2,000", "TRUE"],
  ["12 kg", "FALSE"],
  ["1e999", "TRUE"],
];

test("pastes spreadsheet numbers whole and flags the ones it can't read", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/data-grid?rowCount=10k");
  await gridCell(page, 1, "name").click();
  for (let step = 0; step < 20; step++) {
    if ((await focusedColumnId(page)) === "salary") break;
    await page.keyboard.press("ArrowRight");
  }
  await expect(gridCell(page, 1, "salary")).toBeFocused();
  const [fourthSalary = "", fifthSalary = ""] = await Promise.all(
    [4, 5].map((row) => gridCell(page, row, "salary").innerText()),
  );

  await writeSpreadsheetClipboard(page, SPREADSHEET_ROWS);
  await page.keyboard.press("ControlOrMeta+v");

  await expect(
    page.locator("[data-sonner-toast]").filter({ hasText: "pasted" }),
  ).toHaveText("8 cells pasted, 2 skipped");
  await expect(gridCell(page, 1, "salary")).toHaveText("$85,123");
  await expect(gridCell(page, 2, "salary")).toHaveText("-$1,250");
  await expect(gridCell(page, 3, "salary")).toHaveText("$2,000");
  await expect(gridCell(page, 4, "salary")).toContainText(fourthSalary);
  await expect(gridCell(page, 5, "salary")).toContainText(fifthSalary);
  for (const row of [1, 2, 3]) {
    await expect(gridCell(page, row, "salary")).not.toHaveAttribute(
      "aria-invalid",
    );
  }
  for (const row of [4, 5]) {
    await expect(gridCell(page, row, "salary")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  }

  await gridCell(page, 4, "salary").click();
  await expect(
    page
      .getByText("Couldn't read “12 kg”.", { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();

  await page.keyboard.type("1234");
  await page.keyboard.press("Enter");
  await expect(gridCell(page, 4, "salary")).toHaveText("$1,234");
  await expect(gridCell(page, 4, "salary")).not.toHaveAttribute("aria-invalid");
});

function gridCell(page: Page, row: number, columnId: string) {
  return page.locator(
    `[data-slot=data-grid-body] [role=row][aria-rowindex='${row + 1}'] [data-slot=data-grid-cell][data-column-id='${columnId}']`,
  );
}

function focusedColumnId(page: Page) {
  return page.evaluate(() =>
    document.activeElement?.getAttribute("data-column-id"),
  );
}

function writeSpreadsheetClipboard(page: Page, rows: string[][]) {
  return page.evaluate(async (cells) => {
    const text = `${cells.map((row) => row.join("\t")).join("\r\n")}\r\n`;
    const html = `<table>${cells
      .map(
        (row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`,
      )
      .join("")}</table>`;
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/plain": new Blob([text], { type: "text/plain" }),
        "text/html": new Blob([html], { type: "text/html" }),
      }),
    ]);
  }, rows);
}
