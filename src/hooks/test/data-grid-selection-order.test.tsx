import type { CellSelectionState, ColumnDef } from "@tanstack/react-table";

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { useDataGrid as useBaseDataGrid } from "@/registry/bases/base/hooks/use-data-grid";
import {
  type UseDataGridProps,
  useDataGrid as useRadixDataGrid,
} from "@/registry/bases/radix/hooks/use-data-grid";
import { useDataGrid as useUiSdkDataGrid } from "@/registry/bases/ui-sdk/hooks/use-data-grid";

interface Skater {
  id: string;
  name: string;
  score: number;
}

const skaters: Skater[] = [
  { id: "1", name: "a", score: 4 },
  { id: "2", name: "b", score: 1 },
  { id: "3", name: "c", score: 3 },
  { id: "4", name: "d", score: 2 },
];

const columns: ColumnDef<DataGridFeatures, Skater>[] = [
  {
    id: "name",
    accessorKey: "name",
    filterFn: (row, columnId, value) => row.getValue(columnId) !== value,
  },
  { id: "score", accessorKey: "score", meta: { variant: "number" } },
];

const byScore = [{ id: "score", desc: false }];

describe.each([
  ["radix", useRadixDataGrid],
  ["base", useBaseDataGrid],
  ["ui-sdk", useUiSdkDataGrid],
])("selection in a reordered %s grid", (_base, useDataGrid) => {
  const writeText = vi.fn<(text: string) => Promise<void>>();

  beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
  });

  function renderGrid(
    options: Partial<UseDataGridProps<Skater>> = {},
    initialData = skaters,
    useOptions: () => Partial<UseDataGridProps<Skater>> = () => ({}),
  ) {
    const scrollToIndex = vi.fn();
    let grid: {
      table: ReturnType<typeof useDataGrid<Skater>>["table"];
      data: Skater[];
      setData: React.Dispatch<React.SetStateAction<Skater[]>>;
    } | null = null;

    function Grid() {
      const [data, setData] = React.useState(initialData);
      const { table, dataGridRef, dataGridBodyProps, rowVirtualizerRef } =
        useDataGrid({
          data,
          onDataChange: setData,
          columns,
          getRowId: (row) => row.id,
          ...options,
          ...useOptions(),
        });
      React.useEffect(() => {
        Reflect.set(rowVirtualizerRef, "current", {
          scrollToIndex,
          getVirtualItems: () => [],
        });
      });
      React.useEffect(() => {
        grid = { table, data, setData };
      }, [table, data]);
      return (
        <div ref={dataGridRef} role="grid" tabIndex={0} {...dataGridBodyProps}>
          {data.map(({ id }) => (
            <div
              key={id}
              data-slot="data-grid-cell"
              data-row-id={id}
              data-column-id="name"
              data-testid={id}
              tabIndex={-1}
            />
          ))}
        </div>
      );
    }
    render(<Grid />);

    function getGrid() {
      if (!grid) throw new Error("The grid didn't render");
      return grid;
    }

    return {
      scrollToIndex,
      getTable: () => getGrid().table,
      setData: (data: Skater[]) => act(() => getGrid().setData(data)),
      sort: () => act(() => getGrid().table.setSorting(byScore)),
      filterOut: (name: string | null) =>
        act(() =>
          getGrid().table.setColumnFilters(
            name === null ? [] : [{ id: "name", value: name }],
          ),
        ),
      check: (...rowIds: string[]) =>
        act(() =>
          getGrid().table.setRowSelection(
            Object.fromEntries(rowIds.map((id) => [id, true])),
          ),
        ),
      selectNames: (from: string, to: string) => {
        for (const [rowId, shiftKey] of [
          [from, false],
          [to, true],
        ] as const) {
          const cell = screen.getByTestId(rowId);
          fireEvent.mouseDown(cell, { shiftKey });
          fireEvent.mouseUp(cell, { shiftKey });
          fireEvent.click(cell, { shiftKey });
        }
      },
      press: (key: string, ctrlKey = false) =>
        fireEvent.keyDown(screen.getByRole("grid"), { key, ctrlKey }),
      getNames: () =>
        getGrid()
          .data.map(({ id, name }) => `${id}:${name}`)
          .join(" "),
      getSelectedRowIds: () => [
        ...new Set(
          getGrid()
            .table.getSelectedCells()
            .map(({ rowId }) => rowId),
        ),
      ],
    };
  }

  it("selects only the focused cell after a sort", () => {
    const onFocusedCellChange = vi.fn();
    const grid = renderGrid({ onFocusedCellChange });
    grid.selectNames("2", "1");
    onFocusedCellChange.mockClear();

    grid.sort();

    expect(grid.getTable().getHasCellRangeSelection()).toBe(false);
    expect(grid.getTable().getFocusedCell()?.id).toBe("2_name");
    expect(onFocusedCellChange).not.toHaveBeenCalled();
    grid.press("Delete");
    expect(grid.getNames()).toBe("1:a 2: 3:c 4:d");
  });

  it("leaves a row alone when clearing a filter brings it back", () => {
    const grid = renderGrid();
    grid.filterOut("b");
    grid.selectNames("3", "1");

    grid.filterOut(null);
    grid.press("Delete");

    expect(grid.getNames()).toBe("1:a 2:b 3: 4:d");
  });

  it("copies exactly the checked rows after a sort", async () => {
    const grid = renderGrid();
    grid.check("1", "2", "3");

    grid.sort();

    expect(grid.getTable().atoms.rowSelection.get()).toEqual({
      "1": true,
      "2": true,
      "3": true,
    });
    await act(() => grid.getTable().copySelectedCells());
    expect(writeText).toHaveBeenLastCalledWith("b\t1\nc\t3\na\t4");
  });

  it("follows checked rows when sorted data arrives later", () => {
    const grid = renderGrid({ manualSorting: true });
    grid.check("1", "2");

    grid.sort();
    grid.setData([...skaters].sort((a, b) => a.score - b.score));

    expect(grid.getSelectedRowIds()).toEqual(["2", "1"]);
  });

  it("doesn't select the checked rows again over a cell picked since", () => {
    const grid = renderGrid();
    grid.check("1", "2");
    fireEvent.contextMenu(screen.getByTestId("4"));

    grid.sort();
    grid.setData([...skaters, { id: "5", name: "e", score: 0 }]);

    expect(grid.getSelectedRowIds()).toEqual(["4"]);
    expect(grid.getTable().atoms.rowSelection.get()).toEqual({
      "1": true,
      "2": true,
    });
  });

  it("doesn't select the checked rows again over a range picked since", () => {
    const grid = renderGrid();
    grid.check("1", "2");
    fireEvent.contextMenu(screen.getByTestId("4"));
    const [range] = grid.getTable().atoms.cellSelection.get();
    if (!range) throw new Error("No cell was picked");
    act(() =>
      grid.getTable().setCellSelection([{ ...range, focusRowId: "3" }]),
    );

    grid.sort();
    grid.setData([...skaters, { id: "5", name: "e", score: 0 }]);

    expect(grid.getSelectedRowIds()).toEqual(["4"]);
  });

  it("keeps the checked rows selected when a checkbox cell has focus", () => {
    const grid = renderGrid({ columns: [{ id: "select" }, ...columns] });
    fireEvent.contextMenu(screen.getByTestId("4"));
    grid.check("1", "2", "3");
    act(() =>
      grid.getTable().setCellSelection((ranges) => [
        ...ranges.slice(0, -1),
        {
          anchorRowId: "4",
          anchorColumnId: "select",
          focusRowId: "4",
          focusColumnId: "select",
        },
      ]),
    );

    grid.sort();

    expect(grid.getSelectedRowIds()).toEqual(["2", "3", "1"]);
  });

  it("leaves focus alone when data loads under preselected rows", () => {
    const grid = renderGrid(
      { initialState: { rowSelection: { "1": true } } },
      [],
    );

    grid.setData(skaters);

    expect(grid.getTable().getFocusedCell()).toBeUndefined();
  });

  it("doesn't scroll when a controlled selection clears after a sort", () => {
    const grid = renderGrid({}, skaters, function useControlledSelection() {
      const [cellSelection, setCellSelection] =
        React.useState<CellSelectionState>([]);
      return {
        state: { cellSelection },
        onCellSelectionChange: setCellSelection,
      };
    });
    grid.selectNames("2", "1");
    expect(grid.getTable().getHasCellRangeSelection()).toBe(true);
    grid.scrollToIndex.mockClear();

    grid.sort();

    expect(grid.getTable().getHasCellRangeSelection()).toBe(false);
    expect(grid.scrollToIndex).not.toHaveBeenCalled();
  });

  it("keeps the selection through an edit", async () => {
    const grid = renderGrid();
    grid.sort();
    grid.selectNames("2", "4");

    act(() =>
      grid
        .getTable()
        .updateCells({ rowId: "1", columnId: "name", value: "edited" }),
    );

    await waitFor(() => expect(grid.getNames()).toContain("1:edited"));
    expect(grid.getSelectedRowIds()).toEqual(["2", "4"]);
  });
});
