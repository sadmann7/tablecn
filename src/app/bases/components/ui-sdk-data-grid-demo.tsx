"use client";

import { Trash2 } from "lucide-react";
import * as React from "react";

import { generateId } from "@/lib/id";
import { DataGrid } from "@/registry/bases/ui-sdk/components/data-grid/data-grid";
import { getDataGridActionsColumn } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-actions-column";
import { DataGridFilterMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-filter-menu";
import { DataGridKeyboardShortcuts } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-keyboard-shortcuts";
import { DataGridRowHeightMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-row-height-menu";
import { getDataGridSelectColumn } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-select-column";
import { DataGridSortMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-sort-menu";
import { DataGridViewMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-view-menu";
import { useDataGrid } from "@/registry/bases/ui-sdk/hooks/use-data-grid";
import { DirectionProvider } from "@/registry/bases/ui-sdk/ui/direction";
import { DropdownMenuItem } from "@/registry/bases/ui-sdk/ui/dropdown-menu";

import { type Person } from "../../data-grid/lib/seeds";
import { useBasesDataGrid } from "../hooks/use-bases-data-grid";
import { getBasesDataGridColumns } from "../lib/data-grid-columns";

export function UiSdkDataGridDemo() {
  const { dir, data, setData, labels, columnFilters, sorting } =
    useBasesDataGrid();

  const columns = React.useMemo(
    () =>
      getBasesDataGridColumns({
        labels,
        selectColumn: getDataGridSelectColumn<Person>({
          enableRowMarkers: true,
        }),
        actionsColumn: getDataGridActionsColumn<Person>({
          actions: ({ row, table }) => (
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => table.deleteRows([row.id])}
            >
              <Trash2 />
              Delete
            </DropdownMenuItem>
          ),
        }),
      }),
    [labels],
  );

  const { table, ...dataGridProps } = useDataGrid({
    data,
    columns,
    getRowId: (row) => row.id,
    onDataChange: setData,
    createRow: () => ({ id: generateId() }),
    initialState: {
      columnPinning: { start: ["select"], end: ["actions"] },
      columnFilters,
      sorting,
    },
    dir,
    enableRowDeletion: true,
    enableSearch: true,
    enablePaste: true,
  });

  return (
    <DirectionProvider direction={dir}>
      <div className="flex flex-col gap-2.5">
        <div
          role="toolbar"
          aria-orientation="horizontal"
          className="flex flex-wrap items-center justify-end gap-2"
        >
          <DataGridFilterMenu table={table} align="start" />
          <DataGridSortMenu table={table} align="start" />
          <DataGridRowHeightMenu table={table} align="start" />
          <DataGridViewMenu table={table} align="end" />
        </div>
        <DataGridKeyboardShortcuts table={table} />
        <DataGrid
          {...dataGridProps}
          table={table}
          height={560}
          aria-label="People"
        />
      </div>
    </DirectionProvider>
  );
}
