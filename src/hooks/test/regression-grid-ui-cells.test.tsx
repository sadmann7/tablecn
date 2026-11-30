import type { ColumnDef } from "@tanstack/react-table";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import * as fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";
import type { FileCellData, RowHeightValue } from "@/lib/data-grid-types";

import { DataGrid } from "@/registry/bases/radix/components/data-grid/data-grid";
import {
  useDataGrid,
  type UseDataGridProps,
} from "@/registry/bases/radix/hooks/use-data-grid";
import { TooltipProvider } from "@/registry/bases/radix/ui/tooltip";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

vi.mock("@/registry/bases/radix/ui/direction", () => ({
  useDirection: () => "ltr",
}));

interface Skater {
  id: string;
  name: string;
  website: string | null;
  age: number | null;
  bio: string;
  isPro: boolean;
  stance: string | null;
  tricks: string[];
  joined: string | null;
  media: FileCellData[];
}

const columns: ColumnDef<DataGridFeatures, Skater>[] = [
  {
    id: "name",
    accessorKey: "name",
    header: "Name",
    meta: { variant: "text" },
  },
  {
    id: "website",
    accessorKey: "website",
    header: "Website",
    meta: { variant: "url" },
  },
  {
    id: "age",
    accessorKey: "age",
    header: "Age",
    meta: { variant: "number" },
  },
  {
    id: "bio",
    accessorKey: "bio",
    header: "Bio",
    meta: { variant: "long-text" },
  },
  {
    id: "isPro",
    accessorKey: "isPro",
    header: "Pro",
    meta: { variant: "boolean" },
  },
  {
    id: "stance",
    accessorKey: "stance",
    header: "Stance",
    meta: {
      variant: "select",
      options: [
        { label: "Goofy", value: "goofy" },
        { label: "Regular", value: "regular" },
      ],
    },
  },
  {
    id: "tricks",
    accessorKey: "tricks",
    header: "Tricks",
    meta: {
      variant: "multi-select",
      options: [
        { label: "900", value: "900" },
        { label: "Kickflip", value: "kickflip" },
        { label: "Heelflip", value: "heelflip" },
      ],
    },
  },
  {
    id: "joined",
    accessorKey: "joined",
    header: "Joined",
    meta: { variant: "date" },
  },
  {
    id: "media",
    accessorKey: "media",
    header: "Media",
    meta: { variant: "file", multiple: true },
  },
];

const columnIds = columns.map((column) => column.id ?? "");

type GridOptions = Partial<
  Pick<UseDataGridProps<Skater>, "readOnly" | "initialState">
> & {
  columns?: ColumnDef<DataGridFeatures, Skater>[];
};

describe("DataGrid cell regressions", () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 2400,
      bottom: 600,
      width: 2400,
      height: 600,
      toJSON: () => ({}),
    });
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(2400);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("starts editing no cell of a read-only grid from the keyboard or a double click", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...columnIds),
        fc.constantFrom("Enter", "F2", "a", "7", "double-click"),
        (columnId, trigger) => {
          cleanup();
          const { getCell, focus, table } = renderDataGrid({ readOnly: true });

          focus("1", columnId);
          if (trigger === "double-click") {
            fireEvent.doubleClick(getCell("1", columnId));
          } else {
            press(getCell("1", columnId), trigger);
          }

          expect(table.getEditingCell()).toBeNull();
        },
      ),
      { numRuns: 30 },
    );
  });

  it("moves to the neighboring cell on Tab from any focused cell that isn't editing", () => {
    const cells = ["1", "2"].flatMap((rowId) =>
      columnIds.map((columnId) => ({ rowId, columnId })),
    );

    for (let index = 0; index < cells.length - 1; index++) {
      for (const shiftKey of [false, true]) {
        const from = cells[shiftKey ? index + 1 : index];
        const to = cells[shiftKey ? index : index + 1];
        if (!from || !to) throw new Error("Missing cell");
        cleanup();
        const { getCell, focus, table } = renderDataGrid();

        focus(from.rowId, from.columnId);
        press(getCell(from.rowId, from.columnId), "Tab", { shiftKey });

        const focused = table.getFocusedCell();
        expect(table.getEditingCell()).toBeNull();
        expect({
          rowId: focused?.row.id,
          columnId: focused?.column.id,
        }).toEqual(to);
        expect(
          getCell(to.rowId, to.columnId).contains(document.activeElement),
        ).toBe(true);
      }
    }
  });

  it("keeps the caret where it is while typing in a text cell", () => {
    const { getCell, focus } = renderDataGrid();

    focus("1", "name");
    press(getCell("1", "name"), "Enter");
    const editable = getEditable(getCell("1", "name"));
    placeCaret(editable, 4);

    act(() => {
      editable.textContent = "TonyX Hawk";
      placeCaret(editable, 5);
      editable.dispatchEvent(new Event("input", { bubbles: true }));
    });

    expect(window.getSelection()?.anchorOffset).toBe(5);
    expect(editable.textContent).toBe("TonyX Hawk");
  });

  it("keeps the caret where it is while typing in a url cell", () => {
    const { getCell, focus } = renderDataGrid();

    focus("1", "website");
    press(getCell("1", "website"), "Enter");
    const editable = getEditable(getCell("1", "website"));
    placeCaret(editable, 8);

    act(() => {
      editable.textContent = "https://Xtonyhawk.com";
      placeCaret(editable, 9);
      editable.dispatchEvent(new Event("input", { bubbles: true }));
    });

    expect(window.getSelection()?.anchorOffset).toBe(9);
  });

  it("keeps every digit typed into a number cell", () => {
    const { getCell, getValue, focus } = renderDataGrid();
    const select = vi.spyOn(HTMLInputElement.prototype, "select");

    focus("1", "age");
    press(getCell("1", "age"), "1");
    const input = getInput(getCell("1", "age"));
    for (const value of ["12", "123"]) {
      act(() => {
        fireEvent.change(input, { target: { value } });
      });
    }
    press(input, "Enter");

    expect(select.mock.calls.length).toBeLessThanOrEqual(1);
    expect(getValue("1", "age")).toBe(123);
  });

  it("asks for a numeric or decimal keypad from the number column's min and step", () => {
    fc.assert(
      fc.property(
        fc.option(
          fc.oneof(
            fc.integer({ min: -5, max: 5 }),
            fc.constantFrom(-0.5, 0.25, 1.5),
          ),
          { nil: undefined },
        ),
        fc.option(fc.constantFrom(1, 2, 0.1, 0.5), { nil: undefined }),
        (min, step) => {
          cleanup();
          const { getCell, focus } = renderDataGrid({
            columns: columns.map((column) =>
              column.id === "age"
                ? { ...column, meta: { variant: "number", min, step } }
                : column,
            ),
          });

          focus("1", "age");
          press(getCell("1", "age"), "Enter");

          const expected =
            min === undefined || min < 0
              ? null
              : Number.isInteger(min) &&
                  (step === undefined || Number.isInteger(step))
                ? "numeric"
                : "decimal";
          expect(getInput(getCell("1", "age")).getAttribute("inputmode")).toBe(
            expected,
          );
        },
      ),
      { numRuns: 25 },
    );
  });

  it("shows a select value as a badge and an empty value as nothing", () => {
    const { getCell } = renderDataGrid();

    const badge = getCell("1", "stance").querySelector("[data-variant]");
    expect(badge?.textContent).toBe("Goofy");
    expect(getCell("2", "stance").querySelector("[data-variant]")).toBe(null);
  });

  it("marks the chosen options in the multi-select list", () => {
    const { getCell, focus } = renderDataGrid();

    focus("1", "tricks");
    press(getCell("1", "tricks"), "Enter");

    expect(
      screen.getByRole("option", { name: "900" }).getAttribute("data-checked"),
    ).toBe("true");
    expect(
      screen
        .getByRole("option", { name: "Kickflip" })
        .getAttribute("data-checked"),
    ).toBe("false");
  });

  it("clamps cell text to the lines of the current row height", () => {
    const lineClamps: Record<RowHeightValue, string> = {
      short: ":truncate",
      medium: ":line-clamp-2",
      tall: ":line-clamp-3",
      "extra-tall": ":line-clamp-4",
    };
    const { getCell, table } = renderDataGrid();

    fc.assert(
      fc.property(
        fc.constantFrom(...(Object.keys(lineClamps) as RowHeightValue[])),
        fc.constantFrom(...columnIds),
        (rowHeight, columnId) => {
          act(() => table.setRowHeight(rowHeight));
          const className = getCell("1", columnId).className;

          for (const [height, clamp] of Object.entries(lineClamps)) {
            expect(className.includes(clamp)).toBe(height === rowHeight);
          }
        },
      ),
      { numRuns: 20 },
    );
  });

  it("sizes cells in px from their column's size", () => {
    const { getCell, table } = renderDataGrid();

    fc.assert(
      fc.property(
        fc.constantFrom(...columnIds),
        fc.integer({ min: 60, max: 600 }),
        (columnId, size) => {
          act(() => table.setColumnSizing({ [columnId]: size }));

          expect(getCell("1", columnId).style.width).toBe(`${size}px`);
        },
      ),
      { numRuns: 20 },
    );
  });

  it("uploads only the files that match a wildcard or extension accept list", async () => {
    vi.spyOn(URL, "createObjectURL").mockImplementation(
      (file) => `blob:${(file as File).name}`,
    );
    const fileArbitrary = fc.record({
      name: fc.stringMatching(/^[a-z]{1,8}$/),
      type: fc.constantFrom(
        "image/png",
        "image/jpeg",
        "application/pdf",
        "text/plain",
        "video/mp4",
      ),
      extension: fc.constantFrom(".png", ".pdf", ".TXT", ".mp4"),
    });

    await fc.assert(
      fc.asyncProperty(
        fc.array(fileArbitrary, { minLength: 1, maxLength: 5 }),
        async (specs) => {
          cleanup();
          const grid = renderDataGrid({
            columns: columns.map((column) =>
              column.id === "media"
                ? {
                    ...column,
                    meta: {
                      variant: "file",
                      multiple: true,
                      accept: "image/*, .txt",
                    },
                  }
                : column,
            ),
          });
          grid.focus("1", "media");
          press(grid.getCell("1", "media"), "Enter");
          const files = specs.map(
            ({ name, type, extension }) =>
              new File(["a"], `${name}${extension}`, { type }),
          );

          await act(async () => {
            fireEvent.change(getFileInput(), { target: { files } });
          });

          const expected = files
            .filter(
              (file) =>
                file.type.startsWith("image/") ||
                file.name.toLowerCase().endsWith(".txt"),
            )
            .map((file) => file.name);
          expect(
            (grid.getValue("1", "media") as FileCellData[]).map(
              (file) => file.name,
            ),
          ).toEqual(expected);
        },
      ),
      { numRuns: 25 },
    );
  });
});

const skaters: Skater[] = [
  {
    id: "1",
    name: "Tony Hawk",
    website: "https://tonyhawk.com",
    age: 56,
    bio: "Landed the 900",
    isPro: true,
    stance: "goofy",
    tricks: ["900"],
    joined: "2024-01-15",
    media: [],
  },
  {
    id: "2",
    name: "Rodney Mullen",
    website: null,
    age: 58,
    bio: "Invented the flatground ollie",
    isPro: false,
    stance: null,
    tricks: [],
    joined: null,
    media: [],
  },
];

function renderDataGrid({
  columns: gridColumns = columns,
  ...options
}: GridOptions = {}) {
  const gridRef: { current?: ReturnType<typeof useDataGrid<Skater>> } = {};

  function Harness() {
    const dataGrid = useDataGrid({
      data: skaters,
      columns: gridColumns,
      getRowId: (row) => row.id,
      ...options,
    });
    gridRef.current = dataGrid;
    return <DataGrid {...dataGrid} />;
  }

  const view = render(<Harness />, { wrapper: TooltipProvider });
  const rendered = gridRef.current?.table;
  if (!rendered) throw new Error("Grid did not render");
  const table = rendered;

  function getCell(rowId: string, columnId: string) {
    const cell = view.container.querySelector<HTMLElement>(
      `[data-slot="data-grid-cell"][data-row-id="${rowId}"][data-column-id="${columnId}"]`,
    );
    if (!cell) throw new Error(`No cell ${rowId}/${columnId}`);
    return cell;
  }

  function getValue(rowId: string, columnId: keyof Skater) {
    return table.getCoreRowModel().rowsById[rowId]?.original[columnId];
  }

  function focus(rowId: string, columnId: string) {
    act(() => {
      table.setFocusedCell(rowId, columnId);
    });
  }

  return { ...view, table, getCell, getValue, focus };
}

function press(
  target: Element | null | undefined,
  key: string,
  init: KeyboardEventInit = {},
) {
  if (!target) throw new Error(`No target for ${key}`);
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, ...init }),
    );
  });
}

function getEditable(cell: HTMLElement) {
  const editable = cell.querySelector<HTMLElement>(
    '[data-slot="data-grid-cell-content"]',
  );
  if (!editable) throw new Error("No editable content");
  return editable;
}

function placeCaret(element: HTMLElement, offset: number) {
  const text = element.firstChild;
  if (!text) throw new Error("No text to place the caret in");
  const range = document.createRange();
  range.setStart(text, offset);
  range.collapse(true);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

function getInput(cell: HTMLElement) {
  const input = cell.querySelector<HTMLInputElement>("input");
  if (!input) throw new Error("No input");
  return input;
}

function getFileInput() {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("No file input");
  return input;
}
