import { expect, type Locator, type Page, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/data-grid?rowCount=10k", { waitUntil: "networkidle" });
});

test("drags between pins without crossing into the scrolling columns", async ({
  page,
}) => {
  const name = header(page, "name");
  const age = header(page, "age");
  const email = header(page, "email");

  await pinColumns(page, "left", name, age);

  const before = { targetPosition: { x: 20, y: 15 } };
  await email.dragTo(name, before);
  await expect(email).toHaveAttribute("aria-colindex", "4");
  await age.dragTo(name, before);
  await expect(age).toHaveAttribute("aria-colindex", "2");
  await expect(name).toHaveAttribute("aria-colindex", "3");

  const box = await getBox(name);
  await name.hover();
  await page.mouse.down();
  await email.hover();
  const ghost = page.locator("[data-slot=data-grid-column-ghost]");
  await expect(ghost).toBeVisible();
  expect((await getBox(ghost)).x).toBeCloseTo(box.x, 0);
  await page.mouse.up();
  await expect(name).toHaveAttribute("aria-colindex", "3");
  await name.getByRole("button").press("Shift+ArrowRight");
  await expect(name).toHaveAttribute("aria-colindex", "3");
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("end pins stop the box and can reorder when columns don't fill the grid", async ({
  page,
}) => {
  await page.getByRole("combobox", { name: "Toggle columns" }).click();
  const options = page.getByRole("option");
  await expect(options.first()).toBeVisible();
  for (const option of (await options.all()).slice(4)) await option.click();
  await page.keyboard.press("Escape");

  const name = header(page, "name");
  const age = header(page, "age");
  await pinColumns(page, "right", name, age);

  await header(page, "email").hover();
  await page.mouse.down();
  await name.hover();
  const ghost = page.locator("[data-slot=data-grid-column-ghost]");
  await expect(ghost).toBeVisible();
  const box = await getBox(ghost);
  expect(box.x + box.width).toBeCloseTo((await getBox(age)).x, 0);
  await page.mouse.up();

  await expect(age).toHaveAttribute("aria-colindex", "4");
  await expect(name).toHaveAttribute("aria-colindex", "5");
  await name.dragTo(age);
  await expect(name).toHaveAttribute("aria-colindex", "4");
  await expect(age).toHaveAttribute("aria-colindex", "5");
  await expect(header(page, "actions")).toHaveAttribute("aria-colindex", "6");
});

test("a drag box wider than the space between pins fills that space", async ({
  page,
}) => {
  await pinColumns(page, "left", header(page, "name"));
  await page.setViewportSize({ width: 430, height: 844 });
  const age = await getBox(header(page, "age"));
  const actions = await getBox(header(page, "actions"));
  const space = actions.x - age.x;
  expect(space).toBeLessThan(age.width);

  await page.mouse.move(age.x + 15, age.y + 10);
  await page.mouse.down();
  await page.mouse.move(actions.x + 10, age.y + 10);
  const ghost = page.locator("[data-slot=data-grid-column-ghost]");
  await expect(ghost).toBeVisible();
  expect((await getBox(ghost)).x).toBeCloseTo(age.x, 0);
  expect(await getWidth(ghost)).toBeCloseTo(space, 0);
  await waitForScrollEdge(page, "end");
  await page.mouse.up();
  await expect(header(page, "age")).toHaveAttribute("aria-colindex", "14");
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

for (const dir of ["ltr", "rtl"] as const) {
  test(`pinned drag boxes cover their headers and stop before fixed columns (${dir})`, async ({
    page,
  }) => {
    const name = header(page, "name");
    const age = header(page, "age");
    await pinColumns(page, "left", name);
    await pinColumns(page, "right", age);
    await setDirection(page, dir);
    const ghost = page.locator("[data-slot=data-grid-column-ghost]");

    for (const [column, fixed] of [
      [name, "select"],
      [age, "actions"],
    ] as const) {
      const box = await getBox(column);
      const target = await getBox(header(page, fixed));
      await column.hover();
      await page.mouse.down();
      await page.mouse.move(target.x + target.width / 2, box.y + 12);
      await expect(ghost).toBeVisible();
      const drag = await getBox(ghost);
      expect.soft(drag.x).toBeCloseTo(box.x, 0);
      expect.soft(drag.width).toBeCloseTo(box.width, 0);
      const onTop = await ghost.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        // Include the pointer-transparent box in the browser's hit test.
        node.style.pointerEvents = "auto";
        const top = document.elementFromPoint(
          rect.x + rect.width / 2,
          rect.y + 12,
        );
        node.style.removeProperty("pointer-events");
        return top === node;
      });
      expect.soft(onTop).toBe(true);
      await page.mouse.up();
    }
  });

  test(`an overlapping actions strip stays clear of pinned drags (${dir})`, async ({
    page,
  }) => {
    const name = header(page, "name");
    await pinColumns(page, "left", name, header(page, "age"));
    await setDirection(page, dir);
    await page.setViewportSize({ width: 390, height: 844 });
    const actions = await getBox(header(page, "actions"));
    await name.hover();
    await page.mouse.down();
    await page.mouse.move(actions.x + actions.width / 2, actions.y + 12);
    const ghost = await getBox(
      page.locator("[data-slot=data-grid-column-ghost]"),
    );
    const line = await getBox(
      page.locator("[data-slot=data-grid-column-drop]"),
    );
    const edge = dir === "rtl" ? actions.x + actions.width : actions.x;
    expect(dir === "rtl" ? ghost.x : ghost.x + ghost.width).toBeCloseTo(
      edge,
      0,
    );
    expect(line.x + line.width / 2).toBeCloseTo(edge, 0);
    await page.mouse.up();
    await expect(name).toHaveAttribute("aria-colindex", "3");
  });

  test(`the drag box stops at both pinned edges (${dir})`, async ({ page }) => {
    await setDirection(page, dir);
    const ghost = page.locator("[data-slot=data-grid-column-ghost]");
    const age = await getBox(header(page, "age"));
    await header(page, "age").hover();
    await page.mouse.down();
    for (const id of ["select", "actions"]) {
      const pin = await getBox(header(page, id));
      const isLeft = (id === "select") === (dir === "ltr");
      await page.mouse.move(pin.x + pin.width / 2, age.y + 10);
      await expect
        .poll(async () => (await getBox(ghost)).x)
        .toBeCloseTo(isLeft ? pin.x + pin.width : pin.x - age.width, 0);
      expect(await getWidth(ghost)).toBeCloseTo(age.width, 0);
    }
    await page.keyboard.press("Escape");
    await page.mouse.up();
  });

  test(`holding over a pin scrolls and drops at the last or first unpinned spot (${dir})`, async ({
    page,
  }) => {
    await setDirection(page, dir);
    const grid = page.getByRole("grid");
    const age = header(page, "age");
    const last = Number(await grid.getAttribute("aria-colcount")) - 1;
    for (const id of ["actions", "select"]) {
      const pin = await getBox(header(page, id));
      await age.hover();
      await page.mouse.down();
      await page.mouse.move(pin.x + pin.width / 2, pin.y + 10);
      await waitForScrollEdge(page, id === "actions" ? "end" : "start");
      await page.mouse.up();
      await expect(age).toHaveAttribute(
        "aria-colindex",
        id === "actions" ? String(last) : "2",
      );
    }
  });

  test(`a column moves past a neighbor once the box covers half of it, whatever their widths (${dir})`, async ({
    page,
  }) => {
    await setDirection(page, dir);
    const [a, b] = await findUnevenNeighbors(page);
    const side = dir === "rtl" ? -1 : 1;
    const passes = [
      { moved: a, past: b, direction: 1 },
      { moved: a, past: b, direction: -1 },
      { moved: b, past: a, direction: -1 },
      { moved: b, past: a, direction: 1 },
    ];
    for (const { moved, past, direction } of passes) {
      const pastWidth = await getWidth(header(page, past));
      const before = await getOrder(page);
      await dragBy(page, moved, side * direction * (pastWidth / 2 - 8));
      expect(await getOrder(page)).toEqual(before);
      await dragBy(page, moved, side * direction * (pastWidth / 2 + 8));
      expect(await getOrder(page)).not.toEqual(before);
    }
  });

  test(`small movements near the switch point don't flip the drop line (${dir})`, async ({
    page,
  }) => {
    await setDirection(page, dir);
    const [a, b] = await findUnevenNeighbors(page);
    const half = (await getWidth(header(page, b))) / 2;
    const side = dir === "rtl" ? -1 : 1;
    const box = await getBox(header(page, a));
    const drop = page.locator("[data-slot=data-grid-column-drop]");
    const y = box.y + 10;
    const x = box.x + box.width / 2;

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + side * (half + 6), y, { steps: 10 });
    await expect(drop).toBeVisible();
    const line = (await drop.boundingBox())?.x;
    for (const offset of [half + 1, half - 2, half + 3, half - 1]) {
      await page.mouse.move(x + side * offset, y);
      await expect(drop).toBeVisible();
      expect((await drop.boundingBox())?.x).toBe(line);
    }
    await page.mouse.move(x + side * (half - 8), y, { steps: 3 });
    await expect(drop).toBeHidden();

    const order = await getOrder(page);
    await page.mouse.move(x, y, { steps: 5 });
    await page.mouse.up();
    expect(await getOrder(page)).toEqual(order);
  });
}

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

async function waitForScrollEdge(page: Page, edge: "start" | "end") {
  const grid = page.getByRole("grid");
  const end = await grid.evaluate(
    (node) => node.scrollWidth - node.clientWidth,
  );
  expect(end).toBeGreaterThan(0);
  await expect
    .poll(() => grid.evaluate((node) => Math.abs(node.scrollLeft)), {
      timeout: 15_000,
    })
    .toBe(edge === "end" ? end : 0);
}

async function pinColumns(
  page: Page,
  side: "left" | "right",
  ...columns: Locator[]
) {
  for (const column of columns) {
    await column.getByRole("button").click();
    await page.getByRole("menuitem", { name: `Pin to ${side}` }).click();
    await expect(page.getByRole("menu")).toHaveCount(0);
  }
}

function cursorAt(page: Page, x: number, y: number) {
  return page.evaluate(
    ([x, y]) => {
      const target = document.elementFromPoint(x, y);
      return target && getComputedStyle(target).cursor;
    },
    [x, y] as const,
  );
}

async function setDirection(page: Page, dir: "ltr" | "rtl") {
  if (dir === "rtl")
    await page.getByRole("button", { name: "Toggle text direction" }).click();
  await expect(page.getByRole("grid")).toHaveCSS("direction", dir);
}

async function dragBy(page: Page, id: string, dx: number) {
  const box = await getBox(header(page, id));
  const x = box.x + box.width / 2;
  const y = box.y + 10;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 12 });
  await page.mouse.up();
  await expect(page.locator("[data-slot=data-grid-column-ghost]")).toBeHidden();
}

// Two neighboring scrolling columns, one at least 60px wider, clear of the pins.
async function findUnevenNeighbors(page: Page) {
  const pair = await page.getByRole("grid").evaluate((grid) => {
    const cells = [
      ...grid.querySelectorAll<HTMLElement>(
        "[data-slot=data-grid-header-cell]",
      ),
    ].filter((cell) => getComputedStyle(cell).position !== "sticky");
    const gridBox = grid.getBoundingClientRect();
    for (let i = 1; i < cells.length; i++) {
      const a = cells[i - 1];
      const b = cells[i];
      if (!a || !b) continue;
      const boxA = a.getBoundingClientRect();
      const boxB = b.getBoundingClientRect();
      if (
        Math.abs(boxA.width - boxB.width) >= 60 &&
        Math.min(boxA.left, boxB.left) > gridBox.left + 120 &&
        Math.max(boxA.right, boxB.right) < gridBox.right - 120
      )
        return [a.dataset.columnId, b.dataset.columnId];
    }
    return null;
  });
  if (!pair?.[0] || !pair[1]) throw new Error("No uneven neighbors");
  return [pair[0], pair[1]] as const;
}

function getOrder(page: Page) {
  return page
    .locator("[data-slot=data-grid-header-cell]")
    .evaluateAll((cells) => cells.map((cell) => cell.dataset.columnId));
}

async function getWidth(target: Locator) {
  return (await getBox(target)).width;
}

async function getBox(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error("Missing element");
  return box;
}

function header(page: Page, id: string) {
  return page.locator(`[role=columnheader][data-column-id="${id}"]`);
}
