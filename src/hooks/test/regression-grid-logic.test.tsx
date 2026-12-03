import type { ColumnDef, RowSelectionState } from "@tanstack/react-table";

import { act, render, renderHook } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import {
  useDataGrid,
  type UseDataGridProps,
} from "@/registry/bases/radix/hooks/use-data-grid";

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

interface TestData {
  id: string;
  name: string;
  trick: string;
}

const testData: TestData[] = [
  { id: "1", name: "Tony Hawk", trick: "900" },
  { id: "2", name: "Rodney Mullen", trick: "Kickflip" },
  { id: "3", name: "Nyjah Huston", trick: "Switch Heel" },
];

const testColumns: ColumnDef<DataGridFeatures, TestData>[] = [
  { id: "name", accessorKey: "name" },
  { id: "trick", accessorKey: "trick" },
];

describe("useDataGrid regressions", () => {
  let readText: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    readText = vi.fn().mockResolvedValue("");
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined), readText },
      writable: true,
      configurable: true,
    });
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      cb(0);
      return 0;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  describe("paste", () => {
    it("fills every selected cell with a single copied value", async () => {
      readText.mockResolvedValue("Filled");
      const { result } = renderGridHook();

      act(() => {
        result.current.table.selectCellRange({
          anchorRowId: "1",
          anchorColumnId: "name",
          focusRowId: "2",
          focusColumnId: "trick",
        });
      });
      await act(async () => {
        await result.current.table.pasteCells();
      });

      expect(result.current.data).toEqual([
        { id: "1", name: "Filled", trick: "Filled" },
        { id: "2", name: "Filled", trick: "Filled" },
        testData[2],
      ]);
    });

    it("fills only the cells picked with Ctrl-click, not the box around them", async () => {
      readText.mockResolvedValue("Filled");
      const { result } = renderGridHook();

      act(() => {
        result.current.table.selectCellRange({
          anchorRowId: "1",
          anchorColumnId: "name",
          focusRowId: "1",
          focusColumnId: "name",
        });
        result.current.table.selectCellRange(
          {
            anchorRowId: "3",
            anchorColumnId: "trick",
            focusRowId: "3",
            focusColumnId: "trick",
          },
          { mode: "include" },
        );
      });
      await act(async () => {
        await result.current.table.pasteCells();
      });

      expect(result.current.data).toEqual([
        { id: "1", name: "Filled", trick: "900" },
        testData[1],
        { id: "3", name: "Nyjah Huston", trick: "Filled" },
      ]);
      expect(result.current.table.getIsCellSelected("1", "name")).toBe(true);
      expect(result.current.table.getIsCellSelected("2", "name")).toBe(false);
      expect(result.current.table.getIsCellSelected("3", "trick")).toBe(true);
    });

    it("leaves a cell deselected with Ctrl-click out of a fill", async () => {
      readText.mockResolvedValue("Filled");
      const { result } = renderGridHook();

      act(() => {
        result.current.table.selectCellRange({
          anchorRowId: "1",
          anchorColumnId: "name",
          focusRowId: "2",
          focusColumnId: "trick",
        });
        result.current.table.selectCellRange(
          {
            anchorRowId: "1",
            anchorColumnId: "trick",
            focusRowId: "1",
            focusColumnId: "trick",
          },
          { mode: "exclude" },
        );
      });
      await act(async () => {
        await result.current.table.pasteCells();
      });

      expect(result.current.data).toEqual([
        { id: "1", name: "Filled", trick: "900" },
        { id: "2", name: "Filled", trick: "Filled" },
        testData[2],
      ]);
    });

    it("writes pasted values into the rows the paste adds", async () => {
      readText.mockResolvedValue("a\nb\nc");
      vi.useFakeTimers();
      let nextId = 4;
      const { result } = renderGridHook({
        createRow: () => ({ id: String(nextId++), name: "", trick: "" }),
      });

      act(() => {
        result.current.table.setFocusedCell("3", "name");
      });
      await act(async () => {
        const paste = result.current.table.pasteCells({ expandRows: true });
        await vi.runAllTimersAsync();
        await paste;
      });

      expect(result.current.data.map((row) => row.name)).toEqual([
        "Tony Hawk",
        "Rodney Mullen",
        "a",
        "b",
        "c",
      ]);
    });
  });

  describe("clearing", () => {
    it("clears the focused cell with Delete when nothing else is selected", () => {
      const { grid, getGrid } = renderGridElement();

      act(() => {
        getGrid().table.setFocusedCell("2", "trick");
      });
      pressKey(grid, "Delete");

      expect(getGrid().table.getRow("2").getValue("trick")).toBe("");
      expect(getGrid().table.getRow("2").getValue("name")).toBe(
        "Rodney Mullen",
      );
    });
  });

  describe("undo and redo shortcuts", () => {
    function renderEditedGrid() {
      const view = renderGridElement();
      act(() => {
        view
          .getGrid()
          .table.getRow("1")
          .getAllCellsByColumnId()
          .name?.setValue("Edited");
      });
      return view;
    }

    function appendButton(parent: HTMLElement, attributes: object) {
      const host = document.createElement("div");
      for (const [name, value] of Object.entries(attributes)) {
        host.setAttribute(name, String(value));
      }
      const button = document.createElement("button");
      host.append(button);
      parent.append(host);
      return button;
    }

    it("leaves Cmd+Z to a text field inside the grid", () => {
      const { grid, getGrid } = renderEditedGrid();
      const input = document.createElement("input");
      grid.append(input);

      pressKey(input, "z", { metaKey: true });

      expect(getGrid().table.getRow("1").getValue("name")).toBe("Edited");
    });

    it("leaves Cmd+Z to an open menu", () => {
      const { getGrid } = renderEditedGrid();
      const button = appendButton(document.body, {
        "data-slot": "dropdown-menu-content",
        role: "menu",
      });

      pressKey(button, "z", { metaKey: true });

      expect(getGrid().table.getRow("1").getValue("name")).toBe("Edited");
    });

    it("undoes with Cmd+Z from a toolbar marked as a grid popover", () => {
      const { getGrid } = renderEditedGrid();
      const button = appendButton(document.body, {
        "data-grid-popover": "",
        role: "toolbar",
      });

      pressKey(button, "z", { metaKey: true });

      expect(getGrid().table.getRow("1").getValue("name")).toBe("Tony Hawk");
    });
  });

  describe("rows", () => {
    it("clears cell and row selection when a row is added", async () => {
      const { result } = renderGridHook({
        createRow: () => ({ id: "4", name: "", trick: "" }),
      });

      act(() => {
        result.current.table.setRowSelection({ "2": true });
        result.current.table.selectCellRange({
          anchorRowId: "1",
          anchorColumnId: "name",
          focusRowId: "2",
          focusColumnId: "trick",
        });
      });
      await act(async () => {
        await result.current.onRowAdd?.();
      });

      expect(result.current.table.getHasCellRangeSelection()).toBe(false);
      expect(result.current.table.atoms.rowSelection.get()).toEqual({});
      expect(result.current.table.getFocusedCell()?.id).toBe("4_name");
    });

    it("hands row selection changes to onRowSelectionChange", () => {
      const onRowSelectionChange = vi.fn();
      const { result } = renderGridHook({ onRowSelectionChange });

      act(() => {
        result.current.table.getRow("2").toggleSelected(true);
      });

      expect(onRowSelectionChange).toHaveBeenCalledOnce();
      const updater = onRowSelectionChange.mock.calls[0]?.[0] as
        | RowSelectionState
        | ((previous: RowSelectionState) => RowSelectionState);
      expect(
        typeof updater === "function" ? updater({}) : updater,
      ).toMatchObject({ "2": true });
    });
  });
});

function renderGridHook(options: Partial<UseDataGridProps<TestData>> = {}) {
  return renderHook(() => {
    const [data, setData] = useState(testData);
    const grid = useDataGrid({
      data,
      onDataChange: setData,
      columns: testColumns,
      getRowId: (row) => row.id,
      ...options,
    });
    return { ...grid, data };
  });
}

function renderGridElement() {
  const gridRef: { current?: ReturnType<typeof useDataGrid<TestData>> } = {};

  function Harness() {
    const [data, setData] = useState(testData);
    const grid = useDataGrid({
      data,
      onDataChange: setData,
      columns: testColumns,
      getRowId: (row) => row.id,
    });
    gridRef.current = grid;
    return <div ref={grid.dataGridRef} data-slot="data-grid" tabIndex={0} />;
  }

  const view = render(<Harness />);
  const grid = view.container.querySelector<HTMLElement>(
    '[data-slot="data-grid"]',
  );
  if (!grid) throw new Error("Grid did not render");

  function getGrid() {
    if (!gridRef.current) throw new Error("Grid did not render");
    return gridRef.current;
  }

  return { grid, getGrid };
}

function pressKey(
  target: HTMLElement,
  key: string,
  init: KeyboardEventInit = {},
) {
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
