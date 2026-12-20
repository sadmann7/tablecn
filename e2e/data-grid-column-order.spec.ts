import { expect, type Page, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/data-grid?rowCount=10k", { waitUntil: "networkidle" });
});

test("drags between pins without crossing into the scrolling columns", async ({
  page,
}) => {
  const name = header(page, "name");
  const age = header(page, "age");
  const email = header(page, "email");

  for (const column of [name, age]) {
    await column.getByRole("button").click();
    await page.getByRole("menuitem", { name: "Pin to left" }).click();
    await expect(page.getByRole("menu")).toHaveCount(0);
  }

  const before = { targetPosition: { x: 20, y: 15 } };
  await email.dragTo(name, before);
  await expect(email).toHaveAttribute("aria-colindex", "4");
  await age.dragTo(name, before);
  await expect(age).toHaveAttribute("aria-colindex", "2");
  await expect(name).toHaveAttribute("aria-colindex", "3");
  await name.getByRole("button").press("Shift+ArrowRight");
  await expect(name).toHaveAttribute("aria-colindex", "3");
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("a column-sized ghost follows the pointer and the source stays tinted", async ({
  page,
}) => {
  const name = header(page, "name");
  const ghost = page.locator("[data-slot=data-grid-column-ghost]");
  const source = page.locator("[data-slot=data-grid-column-source]");
  const box = await name.boundingBox();
  const gridBox = await page.getByRole("grid").boundingBox();
  if (!box || !gridBox) throw new Error("Missing grid or name header");

  await page.mouse.move(box.x + 30, box.y + 10);
  expect(await cursorAt(page, box.x + 30, box.y + 10)).toBe("default");
  await page.mouse.down();
  await page.mouse.move(box.x + 130, box.y + 60, { steps: 5 });

  await expect
    .poll(async () => Math.round((await ghost.boundingBox())?.x ?? 0))
    .toBe(Math.round(box.x + 100));
  const ghostBox = await ghost.boundingBox();
  expect(ghostBox?.width).toBeCloseTo(box.width, 0);
  expect(ghostBox?.height).toBeGreaterThan(gridBox.height - 20);
  expect((await source.boundingBox())?.x).toBeCloseTo(box.x, 0);
  // Pointer capture makes the header set the cursor for the whole drag.
  await expect(page.locator("[data-slot=data-grid-header]")).toHaveCSS(
    "cursor",
    "auto",
  );
  expect(await cursorAt(page, box.x + 30, box.y + 10)).toBe("default");

  await page.keyboard.press("Escape");
  await expect(ghost).toBeHidden();
  await expect(source).toBeHidden();
  await page.mouse.up();
});

test("the drop line stays out of the pinned columns", async ({ page }) => {
  const age = header(page, "age");
  const ageBox = await age.boundingBox();
  const actionsBox = await header(page, "actions").boundingBox();
  if (!ageBox || !actionsBox) throw new Error("Missing headers");

  await page.mouse.move(ageBox.x + 30, ageBox.y + 10);
  await page.mouse.down();
  await page.mouse.move(actionsBox.x - 20, ageBox.y + 10, { steps: 8 });
  const lineEdges = await page.evaluate(async () => {
    const drop = document.querySelector<HTMLElement>(
      "[data-slot=data-grid-column-drop]",
    );
    const edges: number[] = [];
    const end = performance.now() + 1500;
    while (performance.now() < end) {
      await new Promise(requestAnimationFrame);
      if (drop && !drop.hidden) edges.push(drop.getBoundingClientRect().right);
    }
    return edges;
  });
  await page.keyboard.press("Escape");
  await page.mouse.up();

  expect(lineEdges.length).toBeGreaterThan(10);
  expect(Math.max(...lineEdges)).toBeLessThanOrEqual(actionsBox.x + 1);
});

test("Escape cancels a press before the pointer moves", async ({ page }) => {
  const name = header(page, "name");
  await name.hover();
  await page.mouse.down();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await name.getByRole("button").click();
  await expect(page.getByRole("menu")).toBeVisible();
});

test.describe("touch", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });

  test("swipes scroll and a long press reorders past the visible columns", async ({
    page,
  }) => {
    const age = header(page, "age");
    const grid = page.getByRole("grid");
    const session = await page.context().newCDPSession(page);
    async function touch(
      type: "touchStart" | "touchMove" | "touchEnd",
      x?: number,
    ) {
      await session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: x === undefined ? [] : [{ x, y }],
      });
    }
    await age.waitFor();
    const box = await age.boundingBox();
    if (!box) throw new Error("Missing age header");
    const x = box.x + 28;
    const y = box.y + box.height / 2;

    await touch("touchStart", x);
    await touch("touchMove", x - 50);
    await touch("touchMove", x - 160);
    await touch("touchEnd");
    await expect
      .poll(() => grid.evaluate((node) => node.scrollLeft))
      .toBeGreaterThan(0);
    await expect(age).toHaveAttribute("aria-colindex", "3");

    await grid.evaluate(async (node) => {
      for (let last = -1; last !== node.scrollLeft;) {
        last = node.scrollLeft;
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      node.scrollLeft = 0;
    });

    // A press that lands mid-glide only stops the scroll.
    const glide = await grid.evaluateHandle((node) =>
      setInterval(() => (node.scrollLeft = node.scrollLeft ? 0 : 1), 16),
    );
    await page.waitForTimeout(100);
    await touch("touchStart", x);
    await page.waitForTimeout(400);
    await expect(page.locator("[data-dragging]")).toHaveCount(0);
    await touch("touchEnd");
    await glide.evaluate(clearInterval);
    await page.waitForTimeout(300);

    await touch("touchStart", x);
    await expect(age.getByRole("button")).toHaveAttribute("data-dragging", "");
    await touch("touchMove", x + 25);
    await expect(age).toHaveCount(0, { timeout: 15_000 });
    await touch("touchMove", x - 90);
    await expect(
      page.locator("[data-slot=data-grid-column-drop]"),
    ).toBeVisible();
    await touch("touchEnd");
    await expect(age).toBeVisible();
    expect(Number(await age.getAttribute("aria-colindex"))).toBeGreaterThan(5);
    await expect(page.getByRole("menu")).toHaveCount(0);
  });
});

function cursorAt(page: Page, x: number, y: number) {
  return page.evaluate(
    ([x, y]) => {
      const target = document.elementFromPoint(x, y);
      return target && getComputedStyle(target).cursor;
    },
    [x, y] as const,
  );
}

function header(page: Page, id: string) {
  return page.locator(`[role=columnheader][data-column-id="${id}"]`);
}
