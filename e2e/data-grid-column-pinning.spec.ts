import { expect, test } from "@playwright/test";

test("RTL pins grow inward from both edges", async ({ page }) => {
  await page.goto("/data-grid?rowCount=10k", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Toggle text direction" }).click();
  await expect(page.getByRole("grid")).toHaveCSS("direction", "rtl");

  async function pin(name: string, side: "left" | "right") {
    const button = page.getByRole("button", { name, exact: true });
    await button.click();
    await page.getByRole("menuitem", { name: `Pin to ${side}` }).click();
    await expect(button).toBeFocused();
  }

  await pin("Name", "left");
  await pin("Age", "left");
  await pin("Email", "right");
  await pin("Emergency Contact", "right");

  const pins = await page.getByRole("columnheader").evaluateAll((headers) =>
    headers
      .filter((header) => getComputedStyle(header).position === "sticky")
      .sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x)
      .map((header) => header.getAttribute("data-column-id")),
  );
  expect(pins).toEqual([
    "actions",
    "name",
    "age",
    "contact",
    "email",
    "select",
  ]);
});
