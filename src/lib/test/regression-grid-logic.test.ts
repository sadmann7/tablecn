import type { Table } from "@tanstack/react-table";

import * as fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";
import type { DataGridColumnMeta } from "@/lib/data-grid-types";

import {
  formatDateToString,
  getCellEditorOrigin,
  getCellEditorPlacement,
  getEmptyCellValue,
  parseLocalDate,
  parseTsv,
  scrollCellIntoView,
} from "@/lib/data-grid-utils";

const plainFieldArbitrary = fc
  .string({ minLength: 1, maxLength: 8 })
  .filter((field) => !/[\t\n\r"]/.test(field));

const plainGridArbitrary = fc.integer({ min: 1, max: 5 }).chain((columnCount) =>
  fc.array(
    fc.array(plainFieldArbitrary, {
      minLength: columnCount,
      maxLength: columnCount,
    }),
    { minLength: 1, maxLength: 5 },
  ),
);

describe("parseTsv", () => {
  it("parses Windows line endings the same as Unix ones", () => {
    fc.assert(
      fc.property(plainGridArbitrary, (grid) => {
        const columnCount = grid[0]?.length ?? 1;
        const crlf = grid.map((row) => row.join("\t")).join("\r\n");
        const lf = grid.map((row) => row.join("\t")).join("\n");

        expect(parseTsv(crlf, columnCount)).toEqual(grid);
        expect(parseTsv(`${crlf}\r\n`, columnCount)).toEqual(
          parseTsv(`${lf}\n`, columnCount),
        );
      }),
    );
  });

  it("parses Windows line endings between quoted rows", () => {
    expect(parseTsv('"a"\tb\r\nc\t"d\r\ne"\r\n', 2)).toEqual([
      ["a", "b"],
      ["c", "d\r\ne"],
    ]);
  });
});

describe("getEmptyCellValue", () => {
  it.each([
    ["select", null],
    ["multi-select", []],
    ["number", null],
    ["date", null],
    ["file", []],
    ["boolean", false],
    ["text", ""],
    ["url", ""],
  ] as const)("clears a %s cell to %j", (variant, emptyValue) => {
    expect(getEmptyCellValue({ variant } as DataGridColumnMeta)).toEqual(
      emptyValue,
    );
  });
});

describe("local dates", () => {
  const initialTimeZone = process.env.TZ;

  afterEach(() => {
    if (initialTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = initialTimeZone;
  });

  it("keeps the calendar day of a date string in every time zone", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(
          "UTC",
          "America/Los_Angeles",
          "America/New_York",
          "Asia/Tokyo",
          "Pacific/Kiritimati",
          "Pacific/Pago_Pago",
        ),
        fc.date({
          min: new Date(Date.UTC(1971, 0, 1)),
          max: new Date(Date.UTC(2099, 11, 31)),
          noInvalidDate: true,
        }),
        (timeZone, instant) => {
          process.env.TZ = timeZone;
          const dateString = instant.toISOString().slice(0, 10);
          const [year, month, day] = dateString.split("-").map(Number);

          const date = parseLocalDate(dateString);

          expect(date?.getFullYear()).toBe(year);
          expect(date?.getMonth()).toBe((month ?? 0) - 1);
          expect(date?.getDate()).toBe(day);
          expect(date && formatDateToString(date)).toBe(dateString);
        },
      ),
    );
  });
});

interface ScrollCase {
  containerWidth: number;
  startPinnedWidth: number;
  endPinnedWidth: number;
  cellLeft: number;
  cellWidth: number;
  isRtl: boolean;
}

const scrollCaseArbitrary = fc
  .record({
    containerWidth: fc.integer({ min: 400, max: 1600 }),
    startPinnedWidth: fc.integer({ min: 0, max: 150 }),
    endPinnedWidth: fc.integer({ min: 0, max: 150 }),
    cellWidth: fc.integer({ min: 40, max: 90 }),
    cellLeft: fc.integer({ min: -2000, max: 3000 }),
    isRtl: fc.boolean(),
  })
  .filter(
    ({ containerWidth, startPinnedWidth, endPinnedWidth, cellWidth }) =>
      containerWidth - startPinnedWidth - endPinnedWidth > cellWidth,
  );

const SCROLLBAR_WIDTH = 15;

describe("scrollCellIntoView", () => {
  it("scrolls a cell clear of the pinned columns on both sides", () => {
    fc.assert(
      fc.property(scrollCaseArbitrary, (scrollCase) => {
        const { container, targetCell, tableRef } =
          createScrollTarget(scrollCase);

        scrollCellIntoView({
          container,
          targetCell,
          tableRef,
          viewportOffset: 0,
          isRtl: scrollCase.isRtl,
        });

        const { left, right } = targetCell.getBoundingClientRect();
        const [startEdge, endEdge] = scrollCase.isRtl
          ? [scrollCase.endPinnedWidth, scrollCase.startPinnedWidth]
          : [scrollCase.startPinnedWidth, scrollCase.endPinnedWidth];
        expect(left).toBeGreaterThanOrEqual(startEdge);
        expect(right).toBeLessThanOrEqual(scrollCase.containerWidth - endEdge);
      }),
    );
  });

  it.each([
    { isRtl: false, edge: "left", expected: 100 },
    { isRtl: true, edge: "right", expected: 350 },
  ] as const)(
    "shows the start of a cell too wide to fit (rtl: $isRtl)",
    ({ isRtl, edge, expected }) => {
      const { container, targetCell, tableRef } = createScrollTarget({
        containerWidth: 400,
        startPinnedWidth: isRtl ? 50 : 100,
        endPinnedWidth: isRtl ? 100 : 50,
        cellLeft: 200,
        cellWidth: 500,
        isRtl,
      });

      scrollCellIntoView({
        container,
        targetCell,
        tableRef,
        viewportOffset: 0,
        isRtl,
      });

      expect(targetCell.getBoundingClientRect()[edge]).toBe(expected);
    },
  );
});

describe("getCellEditorPlacement", () => {
  it.each([
    {
      state: "fits between",
      gridWidth: 600,
      editorWidth: 300,
      isBehindPinned: true,
      maxWidth: 440,
    },
    {
      state: "is wider than the room between",
      gridWidth: 400,
      editorWidth: 300,
      isBehindPinned: false,
      maxWidth: 400,
    },
    {
      state: "is a little wider than the narrow room between",
      gridWidth: 400,
      editorWidth: 260,
      isBehindPinned: false,
      maxWidth: 400,
    },
    {
      state: "was capped to the narrow room under a wider cell",
      gridWidth: 400,
      editorWidth: 240,
      anchorWidth: 250,
      isBehindPinned: false,
      maxWidth: 400,
    },
    {
      state: "fits the narrow room between",
      gridWidth: 400,
      editorWidth: 180,
      isBehindPinned: true,
      maxWidth: 240,
    },
  ])(
    "an editor that $state the pinned columns goes behind them: $isBehindPinned",
    ({
      gridWidth,
      editorWidth,
      anchorWidth = 80,
      isBehindPinned,
      maxWidth,
    }) => {
      const start = createCell({ pinned: "start", left: 0, width: 100 });
      const anchor = createCell({ left: 100, width: anchorWidth });
      const end = createCell({
        pinned: "end",
        left: gridWidth - 60,
        width: 60,
      });
      const grid = createGrid(gridWidth, [start, anchor, end]);

      const editor = document.createElement("div");
      Object.defineProperty(editor, "offsetWidth", { value: editorWidth });
      expect(
        getCellEditorPlacement({ anchor, editor, overlap: true }),
      ).toMatchObject({ isBehindPinned, maxWidth });
      expect(
        getCellEditorPlacement({ anchor: start, editor, overlap: true }),
      ).toMatchObject({ isBehindPinned: false, maxWidth: gridWidth });
      grid.remove();
    },
  );

  it.each([
    { state: "past the right edge", pins: [180, 60], cellLeft: 180 },
    { state: "under end pins", pins: [100, 170], cellLeft: 100 },
    { state: "under pins on both sides", pins: [120, 120], cellLeft: 120 },
    { state: "beyond pins wider than the grid", pins: [300, 0], cellLeft: 300 },
    { state: "left of the grid", pins: [40, 300], cellLeft: -60 },
  ])(
    "an editor over the pins stays whole when its cell is $state",
    ({ pins: [startWidth = 0, endWidth = 0], cellLeft }) => {
      const gridWidth = 276;
      const cellWidth = 200;
      for (const isRtl of [false, true]) {
        const mirror = (left: number, width: number) =>
          isRtl ? gridWidth - left - width : left;
        const anchor = createCell({
          left: mirror(cellLeft, cellWidth),
          width: cellWidth,
        });
        const grid = createGrid(gridWidth, [
          createCell({
            pinned: "start",
            left: mirror(0, startWidth),
            width: startWidth,
          }),
          anchor,
          createCell({
            pinned: "end",
            left: mirror(gridWidth - endWidth, endWidth),
            width: endWidth,
          }),
        ]);
        grid.style.direction = isRtl ? "rtl" : "ltr";
        for (const editorWidth of [220, 274]) {
          const editor = document.createElement("div");
          Object.defineProperty(editor, "offsetWidth", { value: editorWidth });

          const { alignOffset, isBehindPinned } = getCellEditorPlacement({
            anchor,
            editor,
            overlap: true,
          });

          const editorStart = cellLeft + alignOffset;
          expect(isBehindPinned).toBe(false);
          expect(editorStart).toBeGreaterThanOrEqual(0);
          expect(editorStart + editorWidth).toBeLessThanOrEqual(gridWidth);
        }
        grid.remove();
      }
    },
  );

  it.each([false, true])(
    "an editor over the pins keeps its place on its cell after a scroll (rtl: %s)",
    (isRtl) => {
      const mirror = (left: number, width: number) =>
        isRtl ? 276 - left - width : left;
      let cellLeft = 180;
      const anchor = createCell({ left: 0, width: 200 });
      anchor.getBoundingClientRect = () =>
        new DOMRect(mirror(cellLeft, 200), 0, 200, 36);
      const start = createCell({
        pinned: "start",
        left: mirror(0, 180),
        width: 180,
      });
      const grid = createGrid(276, [start, anchor]);
      grid.style.direction = isRtl ? "rtl" : "ltr";
      const editor = document.createElement("div");
      Object.defineProperty(editor, "offsetWidth", { value: 274 });
      const place = () =>
        getCellEditorPlacement({
          anchor,
          editor,
          overlap: true,
          origin,
        }).alignOffset;
      let origin = getCellEditorOrigin(grid, undefined);
      const openOffset = place();

      cellLeft -= 300;
      grid.scrollLeft = isRtl ? -300 : 300;
      origin = getCellEditorOrigin(grid, origin);

      expect(openOffset).toBe(-178);
      expect(place()).toBe(openOffset);

      Object.defineProperty(grid, "clientWidth", { value: 275 });
      origin = getCellEditorOrigin(grid, origin);
      expect(origin?.scrollLeft).toBe(grid.scrollLeft);
      grid.remove();
    },
  );
});

function createGrid(width: number, cells: HTMLElement[]) {
  const grid = document.createElement("div");
  grid.setAttribute("role", "grid");
  const row = document.createElement("div");
  row.append(...cells);
  grid.append(row);
  document.body.append(grid);
  grid.getBoundingClientRect = () => new DOMRect(0, 0, width, 400);
  Object.defineProperty(grid, "clientWidth", {
    value: width,
    configurable: true,
  });
  Object.defineProperty(grid, "clientHeight", { value: 400 });
  return grid;
}

function createCell({
  pinned,
  left,
  width,
}: {
  pinned?: "start" | "end";
  left: number;
  width: number;
}) {
  const cell = document.createElement("div");
  cell.dataset.slot = "data-grid-cell";
  if (pinned) cell.dataset.pinned = pinned;
  cell.getBoundingClientRect = () => new DOMRect(left, 0, width, 36);
  return cell;
}

function createScrollTarget({
  containerWidth,
  startPinnedWidth,
  endPinnedWidth,
  cellLeft,
  cellWidth,
  isRtl,
}: ScrollCase) {
  const container = document.createElement("div");
  const targetCell = document.createElement("div");
  targetCell.dataset.columnId = "target";
  let scrollLeft = 0;
  Object.defineProperty(container, "scrollLeft", {
    get: () => scrollLeft,
    set: (value: number) => {
      scrollLeft = value;
    },
  });
  const clientLeft = isRtl ? SCROLLBAR_WIDTH : 0;
  container.getBoundingClientRect = () =>
    ({
      left: -clientLeft,
      right: containerWidth + SCROLLBAR_WIDTH - clientLeft,
    }) as DOMRect;
  Object.defineProperty(container, "clientLeft", { value: clientLeft });
  Object.defineProperty(container, "clientWidth", { value: containerWidth });
  targetCell.getBoundingClientRect = () =>
    ({
      left: cellLeft - scrollLeft,
      right: cellLeft - scrollLeft + cellWidth,
      width: cellWidth,
    }) as DOMRect;

  const table = {
    getColumn: () => ({ getIsPinned: () => false }),
    getStartVisibleLeafColumns: () => [{ getSize: () => startPinnedWidth }],
    getEndVisibleLeafColumns: () => [{ getSize: () => endPinnedWidth }],
  } as unknown as Table<DataGridFeatures, Record<string, unknown>>;

  return { container, targetCell, tableRef: { current: table } };
}
