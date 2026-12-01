import type { ColumnDef } from "@tanstack/react-table";

import { renderHook } from "@testing-library/react";
import * as fc from "fast-check";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import {
  getCellLayoutStyle,
  getColumnBorderVisibility,
  getColumnPinningStyle,
  moveCaretToEnd,
} from "@/lib/data-grid-utils";
import { useDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";

vi.mock("@/registry/bases/radix/ui/direction", () => ({
  useDirection: () => "ltr",
}));

const REGISTRY_ROOT = path.resolve(import.meta.dirname, "../../registry");

type Pin = "start" | "center" | "end";

describe("getCellLayoutStyle", () => {
  it("sizes cells in px, keeps them opaque, and stacks pinned cells above resizers", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 2000 }),
        fc.constantFrom<false | "start" | "end">(false, "start", "end"),
        fc.integer({ min: 0, max: 2000 }),
        (width, pinned, pinnedOffset) => {
          const style = getCellLayoutStyle({ width, pinned, pinnedOffset });

          expect(style.width).toBe(width);
          expect(style.opacity).toBeUndefined();
          expect(style.position).toBe(pinned ? "sticky" : "relative");
          expect(style.zIndex).toBe(pinned ? 20 : undefined);
          expect(style.insetInlineStart).toBe(
            pinned === "start" ? `${pinnedOffset}px` : undefined,
          );
          expect(style.insetInlineEnd).toBe(
            pinned === "end" ? `${pinnedOffset}px` : undefined,
          );
        },
      ),
    );
  });
});

describe("pinned column layout", () => {
  it("keeps pinned columns opaque and above column resizers", () => {
    fc.assert(
      fc.property(
        fc.array(pinArbitrary(), { minLength: 1, maxLength: 6 }),
        (pins) => {
          const table = renderPinnedTable(pins);

          for (const column of table.getVisibleLeafColumns()) {
            const style = getColumnPinningStyle(column);
            expect(style.opacity).toBeUndefined();
            expect(style.zIndex).toBe(column.getIsPinned() ? 20 : undefined);
          }
        },
      ),
      { numRuns: 30 },
    );
  });

  it("draws exactly one border between neighbors, on the end-pinned side when one is end-pinned", () => {
    fc.assert(
      fc.property(
        fc.array(pinArbitrary(), { minLength: 2, maxLength: 7 }),
        (pins) => {
          const table = renderPinnedTable(pins);
          const headers = table.getHeaderGroups()[0]?.headers ?? [];

          for (let index = 0; index < headers.length - 1; index++) {
            const column = headers[index]?.column;
            const nextColumn = headers[index + 1]?.column;
            if (!column || !nextColumn) throw new Error("Missing column");
            const { showEndBorder } = getColumnBorderVisibility({
              column,
              nextColumn,
            });
            const { showStartBorder: nextShowsStartBorder } =
              getColumnBorderVisibility({
                column: nextColumn,
                nextColumn: headers[index + 2]?.column,
              });

            expect(Number(showEndBorder) + Number(nextShowsStartBorder)).toBe(
              1,
            );
            if (nextColumn.getIsPinned() === "end") {
              expect(showEndBorder).toBe(column.getIsPinned() === "end");
            }
          }
        },
      ),
      { numRuns: 40 },
    );
  });
});

describe("moveCaretToEnd", () => {
  it("scrolls the text to the caret at its end in either direction", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }),
        fc.integer({ min: 1, max: 5000 }),
        fc.constantFrom("ltr", "rtl"),
        (text, scrollWidth, direction) => {
          const element = document.createElement("div");
          element.textContent = text;
          element.style.direction = direction;
          document.body.append(element);
          Object.defineProperty(element, "scrollWidth", { value: scrollWidth });
          let scrollLeft = 0;
          Object.defineProperty(element, "scrollLeft", {
            get: () => scrollLeft,
            set: (value: number) => {
              scrollLeft = value;
            },
          });

          moveCaretToEnd(element);

          expect(scrollLeft).toBe(
            direction === "rtl" ? -scrollWidth : scrollWidth,
          );
          const range = window.getSelection()?.getRangeAt(0);
          expect(range?.collapsed).toBe(true);
          expect(range?.endContainer).toBe(element);
          expect(range?.endOffset).toBe(element.childNodes.length);
          element.remove();
        },
      ),
      { numRuns: 30 },
    );
  });
});

describe("registry bases", () => {
  it("import only their own base's files", () => {
    const bases = readdirSync(path.join(REGISTRY_ROOT, "bases"));
    const foreignImports = bases.flatMap((base) =>
      readdirSync(path.join(REGISTRY_ROOT, "bases", base), {
        recursive: true,
        encoding: "utf8",
      })
        .filter((file) => /\.tsx?$/.test(file))
        .flatMap((file) =>
          [
            ...readFileSync(
              path.join(REGISTRY_ROOT, "bases", base, file),
              "utf8",
            ).matchAll(/from "@\/registry\/bases\/([^/"]+)\//g),
          ]
            .filter((match) => match[1] !== base)
            .map((match) => `${base}/${file}: ${match[0]}`),
        ),
    );

    expect(bases.length).toBeGreaterThan(1);
    expect(foreignImports).toEqual([]);
  });
});

function pinArbitrary() {
  return fc.constantFrom<Pin>("start", "center", "end");
}

function renderPinnedTable(pins: Pin[]) {
  const columns: ColumnDef<DataGridFeatures, Record<string, string>>[] =
    pins.map((_, index) => ({
      id: `c${index}`,
      accessorKey: `c${index}`,
      header: `C${index}`,
      size: 100 + index * 10,
      meta: { variant: "text" },
    }));
  const columnIds = (pin: Pin) =>
    pins.flatMap((value, index) => (value === pin ? [`c${index}`] : []));
  const { result, unmount } = renderHook(() =>
    useDataGrid({
      data: [{ c0: "a" }],
      columns,
      initialState: {
        columnPinning: { start: columnIds("start"), end: columnIds("end") },
      },
    }),
  );
  const table = result.current.table;
  unmount();
  return table;
}
