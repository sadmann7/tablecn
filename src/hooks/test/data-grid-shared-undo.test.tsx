import type { ColumnDef } from "@tanstack/react-table";

import { act, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { useDataGrid as useBaseDataGrid } from "@/registry/bases/base/hooks/use-data-grid";
import {
  type UseDataGridProps,
  useDataGrid as useRadixDataGrid,
} from "@/registry/bases/radix/hooks/use-data-grid";
import { useDataGrid as useUiSdkDataGrid } from "@/registry/bases/ui-sdk/hooks/use-data-grid";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

interface Skater {
  id: string;
  name: string;
  trick: string | null;
  started: string | Date | null;
}

const skaters: Skater[] = [
  { id: "1", name: "Edwardo", trick: "Ollie", started: null },
  { id: "2", name: "Janessa", trick: "Kickflip", started: null },
];

const columns: ColumnDef<DataGridFeatures, Skater>[] = [
  { id: "name", accessorKey: "name" },
  { id: "trick", accessorKey: "trick" },
  { id: "started", accessorKey: "started", meta: { variant: "date" } },
];

describe.each([
  ["radix", useRadixDataGrid],
  ["base", useBaseDataGrid],
  ["ui-sdk", useUiSdkDataGrid],
])("undo in a shared %s grid", (_base, useDataGrid) => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function renderSharedGrid(options: Partial<UseDataGridProps<Skater>> = {}) {
    const ref: {
      current: {
        table: ReturnType<typeof useDataGrid<Skater>>["table"];
        data: Skater[];
        setData: React.Dispatch<React.SetStateAction<Skater[]>>;
      } | null;
    } = { current: null };

    function SharedGrid() {
      const [data, setData] = React.useState(skaters);
      const { table, dataGridRef } = useDataGrid({
        data,
        onDataChange: setData,
        columns,
        getRowId: (row) => row.id,
        ...options,
      });
      React.useEffect(() => {
        ref.current = { table, data, setData };
      }, [table, data]);
      return <div ref={dataGridRef} role="grid" tabIndex={0} />;
    }
    render(<SharedGrid />);

    function getGrid() {
      if (!ref.current) throw new Error("The grid didn't render");
      return ref.current;
    }

    return {
      getTable: () => getGrid().table,
      getSkater: (rowId: string) =>
        getGrid().data.find((skater) => skater.id === rowId),
      edit: (rowId: string, values: Partial<Skater>) =>
        act(() => getGrid().table.updateCells({ rowId, values })),
      editRemotely: (rowId: string, values: Partial<Skater>) =>
        act(() =>
          getGrid().setData((data) =>
            data.map((skater) =>
              skater.id === rowId ? { ...skater, ...values } : { ...skater },
            ),
          ),
        ),
      deleteRemotely: (rowId: string) =>
        act(() =>
          getGrid().setData((data) =>
            data.filter((skater) => skater.id !== rowId),
          ),
        ),
      press: (key: string, shiftKey = false) =>
        fireEvent.keyDown(screen.getByRole("grid"), {
          key,
          shiftKey,
          ctrlKey: true,
        }),
    };
  }

  it("keeps another editor's newer value and says so", () => {
    const grid = renderSharedGrid();
    grid.edit("1", { name: "Mia" });
    grid.editRemotely("1", { name: "Theo" });

    grid.press("z");

    expect(grid.getSkater("1")?.name).toBe("Theo");
    expect(vi.mocked(toast.info).mock.calls).toEqual([
      ["Nothing undone because the cell has changed since"],
    ]);
    expect(toast.success).not.toHaveBeenCalled();
    expect(grid.getTable().getCanUndo()).toBe(false);
    expect(grid.getTable().getCanRedo()).toBe(false);
  });

  it("undoes and redoes the cells nobody else changed", () => {
    const onUndoRedoSkip = vi.fn();
    const grid = renderSharedGrid({ onUndoRedoSkip });
    grid.edit("1", { name: "Mia", trick: "Heelflip" });
    grid.editRemotely("1", { name: "Theo" });

    grid.press("z");
    expect(grid.getSkater("1")).toMatchObject({ name: "Theo", trick: "Ollie" });
    expect(onUndoRedoSkip.mock.calls).toEqual([
      [{ reason: "undo", appliedCount: 1, skippedCount: 1 }],
    ]);

    grid.press("z", true);
    expect(grid.getSkater("1")).toMatchObject({
      name: "Theo",
      trick: "Heelflip",
    });
    expect(onUndoRedoSkip).toHaveBeenCalledTimes(1);
  });

  it("keeps another editor's newer value on redo", () => {
    const grid = renderSharedGrid();
    grid.edit("1", { name: "Mia", trick: "Heelflip" });
    grid.press("z");
    grid.editRemotely("1", { name: "Theo" });

    grid.press("y");

    expect(grid.getSkater("1")).toMatchObject({
      name: "Theo",
      trick: "Heelflip",
    });
    expect(vi.mocked(toast.info).mock.calls).toEqual([
      ["Action redone, except 1 cell that has changed since"],
    ]);
  });

  it("undoes an edit that came back from the server as a copy", () => {
    const grid = renderSharedGrid();
    grid.edit("1", { started: "2024-01-15" });
    grid.editRemotely("1", { started: new Date("2024-01-15") });

    grid.press("z");

    expect(grid.getSkater("1")?.started).toBeNull();
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("returns to another editor's value that landed between quick edits", () => {
    const grid = renderSharedGrid();
    grid.edit("1", { trick: "Nollie" });
    grid.editRemotely("1", { trick: "Nollie, Kickflip" });
    grid.edit("1", { trick: "Nollie, Kickflip, Heelflip" });

    grid.press("z");

    expect(grid.getSkater("1")?.trick).toBe("Nollie, Kickflip");
  });

  it("skips a cell whose row another editor deleted", () => {
    const grid = renderSharedGrid();
    grid.edit("1", { trick: null });
    grid.deleteRemotely("1");

    grid.press("z");

    expect(grid.getSkater("1")).toBeUndefined();
    expect(toast.info).toHaveBeenCalledTimes(1);
  });
});
