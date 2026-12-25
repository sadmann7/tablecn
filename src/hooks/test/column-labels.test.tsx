import type { ColumnDef, Table } from "@tanstack/react-table";

import { createColumnHelper } from "@tanstack/react-table";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";
import type { DataTableFeatures } from "@/lib/data-table-features";

import { createDataTableConfig } from "@/lib/data-table-config";
import { DataTable as AriaDataTable } from "@/registry/bases/aria/components/data-table/data-table";
import { DataTableFilterMenu as AriaDataTableFilterMenu } from "@/registry/bases/aria/components/data-table/data-table-filter-menu";
import { DataTableToolbar as AriaDataTableToolbar } from "@/registry/bases/aria/components/data-table/data-table-toolbar";
import { useDataTable as useAriaDataTable } from "@/registry/bases/aria/hooks/use-data-table";
import { DataGridFilterMenu as BaseDataGridFilterMenu } from "@/registry/bases/base/components/data-grid/data-grid-filter-menu";
import { DataGridSortMenu as BaseDataGridSortMenu } from "@/registry/bases/base/components/data-grid/data-grid-sort-menu";
import { DataGridViewMenu as BaseDataGridViewMenu } from "@/registry/bases/base/components/data-grid/data-grid-view-menu";
import { DataTable as BaseDataTable } from "@/registry/bases/base/components/data-table/data-table";
import { DataTableFilterMenu as BaseDataTableFilterMenu } from "@/registry/bases/base/components/data-table/data-table-filter-menu";
import { DataTableToolbar as BaseDataTableToolbar } from "@/registry/bases/base/components/data-table/data-table-toolbar";
import { useDataGrid as useBaseDataGrid } from "@/registry/bases/base/hooks/use-data-grid";
import { useDataTable as useBaseDataTable } from "@/registry/bases/base/hooks/use-data-table";
import { DataGridFilterMenu as RadixDataGridFilterMenu } from "@/registry/bases/radix/components/data-grid/data-grid-filter-menu";
import { DataGridSortMenu as RadixDataGridSortMenu } from "@/registry/bases/radix/components/data-grid/data-grid-sort-menu";
import { DataGridViewMenu as RadixDataGridViewMenu } from "@/registry/bases/radix/components/data-grid/data-grid-view-menu";
import { DataTable as RadixDataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableFilterMenu as RadixDataTableFilterMenu } from "@/registry/bases/radix/components/data-table/data-table-filter-menu";
import { DataTableToolbar as RadixDataTableToolbar } from "@/registry/bases/radix/components/data-table/data-table-toolbar";
import { useDataGrid as useRadixDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";
import { useDataTable as useRadixDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { DataGridFilterMenu as UiSdkDataGridFilterMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-filter-menu";
import { DataGridSortMenu as UiSdkDataGridSortMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-sort-menu";
import { DataGridViewMenu as UiSdkDataGridViewMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-view-menu";
import { DataTable as UiSdkDataTable } from "@/registry/bases/ui-sdk/components/data-table/data-table";
import { DataTableFilterMenu as UiSdkDataTableFilterMenu } from "@/registry/bases/ui-sdk/components/data-table/data-table-filter-menu";
import { DataTableToolbar as UiSdkDataTableToolbar } from "@/registry/bases/ui-sdk/components/data-table/data-table-toolbar";
import { useDataGrid as useUiSdkDataGrid } from "@/registry/bases/ui-sdk/hooks/use-data-grid";
import { useDataTable as useUiSdkDataTable } from "@/registry/bases/ui-sdk/hooks/use-data-table";

import { useUrlQuery } from "./use-url-query";

vi.mock("@/registry/bases/radix/ui/direction", () => ({
  useDirection: () => "ltr",
}));
vi.mock("@/registry/bases/base/ui/direction", () => ({
  useDirection: () => "ltr",
}));
vi.mock("@/registry/bases/ui-sdk/ui/direction", () => ({
  useDirection: () => "ltr",
}));
vi.mock("@/registry/bases/aria/ui/direction", () => ({
  useDirection: () => "ltr",
}));

interface Task {
  id: string;
  taskTitle: string;
  estHours: number;
}

const data: Task[] = [{ id: "1", taskTitle: "Fix bug", estHours: 4 }];

const tableColumns = createColumnHelper<DataTableFeatures, Task>().columns([
  {
    id: "taskTitle",
    accessorKey: "taskTitle",
    header: "Task",
    meta: { variant: "text" },
    enableColumnFilter: true,
  },
  {
    id: "estHours",
    accessorKey: "estHours",
    header: "Estimate",
    meta: { variant: "number" },
    enableColumnFilter: true,
  },
]);

const gridColumns: ColumnDef<DataGridFeatures, Task>[] = [
  {
    id: "estHours",
    accessorKey: "estHours",
    header: "Estimate",
    meta: { variant: "number" },
  },
];

const config = createDataTableConfig<Task>()({
  columns: {
    taskTitle: { variant: "text" },
    estHours: { variant: "number" },
  },
});

const tableBases = [
  [
    "radix",
    RadixDataTable,
    RadixDataTableFilterMenu,
    RadixDataTableToolbar,
    useRadixDataTable,
  ],
  [
    "base",
    BaseDataTable,
    BaseDataTableFilterMenu,
    BaseDataTableToolbar,
    useBaseDataTable,
  ],
  [
    "ui-sdk",
    UiSdkDataTable,
    UiSdkDataTableFilterMenu,
    UiSdkDataTableToolbar,
    useUiSdkDataTable,
  ],
  [
    "aria",
    AriaDataTable,
    AriaDataTableFilterMenu,
    AriaDataTableToolbar,
    useAriaDataTable,
  ],
] as const;

const gridBases = [
  [
    "radix",
    RadixDataGridFilterMenu,
    RadixDataGridSortMenu,
    RadixDataGridViewMenu,
    useRadixDataGrid,
  ],
  [
    "base",
    BaseDataGridFilterMenu,
    BaseDataGridSortMenu,
    BaseDataGridViewMenu,
    useBaseDataGrid,
  ],
  [
    "ui-sdk",
    UiSdkDataGridFilterMenu,
    UiSdkDataGridSortMenu,
    UiSdkDataGridViewMenu,
    useUiSdkDataGrid,
  ],
] as const;

describe.each(tableBases)(
  "data table column labels (%s)",
  (name, DataTable, DataTableFilterMenu, DataTableToolbar, useDataTable) => {
    function renderTable(Menu: typeof DataTableFilterMenu) {
      const tableRef: { current?: Table<DataTableFeatures, Task> } = {};

      function Harness() {
        const { table } = useDataTable<Task>({
          ...useUrlQuery(config, "client"),
          data,
          columns: tableColumns,
          getRowId: (row) => row.id,
        });
        tableRef.current = table;

        return (
          <DataTable aria-label="Tasks" table={table}>
            <Menu table={table} />
          </DataTable>
        );
      }

      render(
        <NuqsTestingAdapter hasMemory>
          <Harness />
        </NuqsTestingAdapter>,
      );

      return tableRef;
    }

    it("names the field and range inputs by the text header", () => {
      const tableRef = renderTable(DataTableFilterMenu);
      act(() =>
        tableRef.current?.setColumnFilters([
          {
            id: "estHours",
            value: ["1", "5"],
            operator: "isBetween",
            variant: "number",
            filterId: "estHours-0",
          },
        ]),
      );
      fireEvent.click(screen.getByRole("button", { name: /^filter/i }));

      expect(screen.queryByText("Select field")).toBeNull();
      expect(screen.getByLabelText("Estimate minimum value")).not.toBeNull();
      expect(screen.getByLabelText("Estimate maximum value")).not.toBeNull();
    });

    it.each(["Estimate", "estHours"])(
      "finds a column by typing %s",
      async (search) => {
        renderTable(DataTableToolbar);
        fireEvent.click(screen.getByRole("button", { name: "View columns" }));
        const input = await screen.findByPlaceholderText("Search columns...");
        fireEvent.change(input, { target: { value: search } });

        expect(
          screen.getByRole(name === "aria" ? "menuitemcheckbox" : "option", {
            name: "Estimate",
          }),
        ).not.toBeNull();
      },
    );

    it("uses the text header as the toolbar placeholder", () => {
      renderTable(DataTableToolbar);

      expect(screen.getByPlaceholderText("Task")).not.toBeNull();
    });
  },
);

describe.each(gridBases)(
  "data grid column labels (%s)",
  (_, DataGridFilterMenu, DataGridSortMenu, DataGridViewMenu, useDataGrid) => {
    it.each([
      ["sort", DataGridSortMenu, "Estimate sort direction"],
      ["filter", DataGridFilterMenu, "Estimate filter operator"],
    ] as const)(
      "names a column by its text header in the %s menu",
      (menu, Menu, label) => {
        function Grid() {
          const { table } = useDataGrid({
            data,
            columns: gridColumns,
            initialState: {
              sorting: [{ id: "estHours", desc: false }],
              columnFilters: [
                { id: "estHours", value: { operator: "equals", value: 4 } },
              ],
            },
          });

          return <Menu table={table} />;
        }

        render(<Grid />);
        fireEvent.click(
          screen.getByRole("button", { name: new RegExp(menu, "i") }),
        );

        expect(screen.getByLabelText(label)).not.toBeNull();
        expect(screen.queryByText("estHours")).toBeNull();
      },
    );

    it("names a column by its text header in the view menu", () => {
      function Grid() {
        const { table } = useDataGrid({ data, columns: gridColumns });
        return <DataGridViewMenu table={table} />;
      }

      render(<Grid />);
      fireEvent.click(screen.getByRole("combobox", { name: "Toggle columns" }));

      expect(screen.getByRole("option", { name: "Estimate" })).not.toBeNull();
    });
  },
);
