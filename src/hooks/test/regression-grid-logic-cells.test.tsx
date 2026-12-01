import type { ColumnDef } from "@tanstack/react-table";

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { DataGrid } from "@/registry/bases/radix/components/data-grid/data-grid";
import { getDataGridSelectColumn } from "@/registry/bases/radix/components/data-grid/data-grid-select-column";
import {
  useDataGrid,
  type UseDataGridProps,
} from "@/registry/bases/radix/hooks/use-data-grid";
import { TooltipProvider } from "@/registry/bases/radix/ui/tooltip";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock("@/registry/bases/radix/ui/direction", () => ({
  useDirection: () => "ltr",
}));

interface Skater {
  id: string;
  name: string;
  age: number | null;
  isPro: boolean;
}

const columns: ColumnDef<DataGridFeatures, Skater>[] = [
  {
    id: "name",
    accessorKey: "name",
    header: "Name",
    meta: { variant: "text" },
  },
  {
    id: "age",
    accessorKey: "age",
    header: "Age",
    meta: { variant: "number" },
  },
  {
    id: "isPro",
    accessorKey: "isPro",
    header: "Pro",
    meta: { variant: "boolean" },
  },
];

describe("DataGrid regressions", () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      toJSON: () => ({}),
    });
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(800);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("toggles a boolean cell once per Enter", () => {
    const { getCell, getValue, focus } = renderDataGrid();

    focus("2", "isPro");
    press(getCell("2", "isPro"), "Enter");
    expect(getValue("2", "isPro")).toBe(true);

    press(getCell("2", "isPro"), "Enter");
    expect(getValue("2", "isPro")).toBe(false);
  });

  it("keeps the caret where the user types in a text cell", () => {
    const { getCell, focus } = renderDataGrid();

    focus("1", "name");
    press(getCell("1", "name"), "Enter");
    const editable = getEditable(getCell("1", "name"));
    const textNode = editable.firstChild;
    if (!textNode) throw new Error("No text to edit");

    act(() => {
      const range = document.createRange();
      range.setStart(textNode, 4);
      range.collapse(true);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    });
    act(() => {
      textNode.textContent = "Tony! Hawk";
      const range = document.createRange();
      range.setStart(textNode, 5);
      range.collapse(true);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      editable.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const selection = window.getSelection();
    expect(editable.textContent).toBe("Tony! Hawk");
    expect(selection?.anchorOffset).toBe(5);
  });

  it("focuses the input of a number cell that mounts while editing", () => {
    const { getCell } = renderDataGrid({
      initialState: { editingCell: { rowId: "2", columnId: "age" } },
    });

    const input = getCell("2", "age").querySelector("input");
    expect(input).not.toBeNull();
    expect(document.activeElement).toBe(input);
  });

  it("selects the clicked row's checkbox while a filter hides earlier rows", () => {
    const { container, table } = renderDataGrid({
      columns: [
        getDataGridSelectColumn<Skater>(),
        {
          id: "name",
          accessorKey: "name",
          header: "Name",
          meta: { variant: "text" },
          filterFn: (row, columnId, filterValue: string) =>
            String(row.getValue(columnId)).includes(filterValue),
        },
        ...columns.slice(1),
      ],
      initialState: { columnFilters: [{ id: "name", value: "Nyjah" }] },
    });
    expect(table?.getRowModel().rows.map((row) => row.id)).toEqual(["3"]);

    const checkbox = container.querySelector<HTMLElement>(
      '[data-row-id="3"][data-column-id="select"] [role="checkbox"]',
    );
    if (!checkbox) throw new Error("No checkbox for row 3");
    act(() => {
      fireEvent.click(checkbox);
    });

    expect(table.atoms.rowSelection.get()).toEqual({ "3": true });
  });

  it("moves focus to a cell that mounts after a keyboard jump", async () => {
    const manyRows = Array.from({ length: 300 }, (_, index) => ({
      id: String(index + 1),
      name: `Skater ${index + 1}`,
      age: index,
      isPro: false,
    }));
    const { container, getCell, focus } = renderDataGrid({ data: manyRows });

    focus("1", "name");
    act(() => {
      getCell("1", "name").focus();
    });
    press(getCell("1", "name"), "ArrowDown", { ctrlKey: true });
    const grid = screen.getByRole("grid");
    await act(async () => {
      grid.scrollTop = 36 * 300;
      grid.dispatchEvent(new Event("scroll"));
    });

    await waitFor(() => {
      const lastCell = container.querySelector(
        '[data-slot="data-grid-cell"][data-row-id="300"][data-column-id="name"]',
      );
      expect(lastCell).not.toBeNull();
      expect(document.activeElement).toBe(lastCell);
    });
  });

  it("moves keyboard focus from an action bar to the next row after deleting rows", () => {
    const { getCell, focus, table } = renderDataGrid();
    const actionBarButton = document.createElement("button");
    document.body.append(actionBarButton);

    focus("2", "name");
    act(() => {
      actionBarButton.focus();
    });
    act(() => {
      table?.deleteRows(["2"]);
    });

    expect(document.activeElement).toBe(getCell("3", "name"));
  });
});

type GridOptions = Partial<
  Pick<UseDataGridProps<Skater>, "initialState" | "onDataChange">
> & {
  data?: Skater[];
  columns?: ColumnDef<DataGridFeatures, Skater>[];
};

const skaters: Skater[] = [
  { id: "1", name: "Tony Hawk", age: 56, isPro: true },
  { id: "2", name: "Rodney Mullen", age: 58, isPro: false },
  { id: "3", name: "Nyjah Huston", age: 30, isPro: true },
];

function renderDataGrid({
  data = skaters,
  columns: gridColumns = columns,
  ...options
}: GridOptions = {}) {
  const gridRef: { current?: ReturnType<typeof useDataGrid<Skater>> } = {};

  function Harness() {
    const dataGrid = useDataGrid({
      data,
      columns: gridColumns,
      getRowId: (row) => row.id,
      ...options,
    });
    gridRef.current = dataGrid;
    return <DataGrid {...dataGrid} />;
  }

  const view = render(<Harness />, { wrapper: TooltipProvider });
  const table = gridRef.current?.table;
  if (!table) throw new Error("Grid did not render");

  function getCell(rowId: string, columnId: string) {
    const cell = view.container.querySelector<HTMLElement>(
      `[data-slot="data-grid-cell"][data-row-id="${rowId}"][data-column-id="${columnId}"]`,
    );
    if (!cell) throw new Error(`No cell ${rowId}/${columnId}`);
    return cell;
  }

  function getValue(rowId: string, columnId: keyof Skater) {
    return table?.getCoreRowModel().rowsById[rowId]?.original[columnId];
  }

  function focus(rowId: string, columnId: string) {
    act(() => {
      table?.setFocusedCell(rowId, columnId);
    });
  }

  return { ...view, table, getCell, getValue, focus };
}

function press(target: Element, key: string, init: KeyboardEventInit = {}) {
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
      }),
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
