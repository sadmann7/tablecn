import type { ColumnDef } from "@tanstack/react-table";
import type * as React from "react";

import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { pinColumn } from "@/lib/data-grid-utils";
import { DataGrid as BaseDataGrid } from "@/registry/bases/base/components/data-grid/data-grid";
import { useDataGrid as useBaseDataGrid } from "@/registry/bases/base/hooks/use-data-grid";
import { TooltipProvider as BaseTooltipProvider } from "@/registry/bases/base/ui/tooltip";
import { DataGrid as RadixDataGrid } from "@/registry/bases/radix/components/data-grid/data-grid";
import { useDataGrid as useRadixDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";
import { TooltipProvider as RadixTooltipProvider } from "@/registry/bases/radix/ui/tooltip";
import { DataGrid as UiSdkDataGrid } from "@/registry/bases/ui-sdk/components/data-grid/data-grid";
import { useDataGrid as useUiSdkDataGrid } from "@/registry/bases/ui-sdk/hooks/use-data-grid";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));
vi.mock("@/registry/bases/radix/ui/direction", () => ({
  useDirection: () => "ltr",
}));
vi.mock("@/registry/bases/base/ui/direction", () => ({
  useDirection: () => "ltr",
}));
vi.mock("@/registry/bases/ui-sdk/ui/direction", () => ({
  useDirection: () => "ltr",
}));

type Row = Record<string, string>;

const columnIds = Array.from({ length: 20 }, (_, index) => `column-${index}`);
const lastColumnId = "column-19";
const data: Row[] = [
  Object.fromEntries(columnIds.map((columnId) => [columnId, columnId])),
];
const columns: ColumnDef<DataGridFeatures, Row>[] = columnIds.map(
  (columnId) => ({ id: columnId, accessorKey: columnId, header: columnId }),
);

const bases = [
  ["radix", RadixDataGrid, useRadixDataGrid, RadixTooltipProvider],
  ["base", BaseDataGrid, useBaseDataGrid, BaseTooltipProvider],
  ["ui-sdk", UiSdkDataGrid, useUiSdkDataGrid, UiSdkTooltipProvider],
] as const;

describe.each(bases)(
  "DataGrid focused column (%s)",
  (_, DataGrid, useDataGrid, TooltipProvider) => {
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(
        600,
      );
      vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(
        600,
      );
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    function renderGrid() {
      const gridRef: { current?: ReturnType<typeof useDataGrid<Row>> } = {};

      function Grid() {
        const dataGrid = useDataGrid({
          data,
          columns,
          getRowId: () => "row",
        });
        gridRef.current = dataGrid;
        return <DataGrid {...dataGrid} />;
      }

      const { container } = render(<Grid />, { wrapper: TooltipProvider });
      const table = gridRef.current?.table;
      if (!table) throw new Error("No table");
      act(() => table.setFocusedCell("row", lastColumnId));

      return {
        table,
        getColumnIds: () =>
          Array.from(
            container.querySelectorAll('[data-slot="data-grid-cell"]'),
            (cell) => cell.getAttribute("data-column-id"),
          ),
      };
    }

    it.each(["start", "end"] as const)(
      "pins the last column to the %s and unpins it while it has focus",
      (position) => {
        const { table, getColumnIds } = renderGrid();
        const column = table.getColumn(lastColumnId);
        if (!column) throw new Error("No column");

        act(() => pinColumn(column, position));
        expect(getColumnIds().at(position === "start" ? 0 : -1)).toBe(
          lastColumnId,
        );

        act(() => pinColumn(column, false));
        expect(getColumnIds().at(-1)).toBe(lastColumnId);
      },
    );

    it("hides the last column while it has focus", () => {
      const { table, getColumnIds } = renderGrid();

      act(() => table.getColumn(lastColumnId)?.toggleVisibility(false));

      expect(getColumnIds()).toContain("column-0");
      expect(getColumnIds()).not.toContain(lastColumnId);
    });

    it("keeps the focused column mounted when the columns are reordered", () => {
      const { table, getColumnIds } = renderGrid();

      act(() =>
        table.setColumnOrder([
          ...columnIds.slice(0, 10),
          lastColumnId,
          ...columnIds.slice(10, 19),
        ]),
      );

      expect(getColumnIds()).toContain(lastColumnId);
      expect(getColumnIds()).not.toContain("column-18");
    });
  },
);

function UiSdkTooltipProvider({ children }: { children: React.ReactNode }) {
  return children;
}
