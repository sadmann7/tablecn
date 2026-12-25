import type * as React from "react";

import { type Column, createColumnHelper } from "@tanstack/react-table";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { DataTableFeatures } from "@/lib/data-table-features";
import type { DataTableFacets } from "@/lib/data-table-types";

import { createDataTableConfig } from "@/lib/data-table-config";
import { DataTable as AriaDataTable } from "@/registry/bases/aria/components/data-table/data-table";
import { DataTableColumnHeader as AriaColumnHeader } from "@/registry/bases/aria/components/data-table/data-table-column-header";
import { DataTableToolbar as AriaDataTableToolbar } from "@/registry/bases/aria/components/data-table/data-table-toolbar";
import { useDataTable as useAriaDataTable } from "@/registry/bases/aria/hooks/use-data-table";
import { DataTable as BaseDataTable } from "@/registry/bases/base/components/data-table/data-table";
import { DataTableColumnHeader as BaseColumnHeader } from "@/registry/bases/base/components/data-table/data-table-column-header";
import { DataTableToolbar as BaseDataTableToolbar } from "@/registry/bases/base/components/data-table/data-table-toolbar";
import { useDataTable as useBaseDataTable } from "@/registry/bases/base/hooks/use-data-table";
import { DataTable as RadixDataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableColumnHeader as RadixColumnHeader } from "@/registry/bases/radix/components/data-table/data-table-column-header";
import { DataTableToolbar as RadixDataTableToolbar } from "@/registry/bases/radix/components/data-table/data-table-toolbar";
import { useDataTable as useRadixDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { DataTable as UiSdkDataTable } from "@/registry/bases/ui-sdk/components/data-table/data-table";
import { DataTableColumnHeader as UiSdkColumnHeader } from "@/registry/bases/ui-sdk/components/data-table/data-table-column-header";
import { DataTableToolbar as UiSdkDataTableToolbar } from "@/registry/bases/ui-sdk/components/data-table/data-table-toolbar";
import { useDataTable as useUiSdkDataTable } from "@/registry/bases/ui-sdk/hooks/use-data-table";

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
  status: string;
  priority: string;
  hours: number;
}

const data: Task[] = [
  { status: "todo", priority: "high", hours: 2 },
  { status: "todo", priority: "low", hours: 5 },
  { status: "done", priority: "low", hours: 9 },
];

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

const config = createDataTableConfig<Task>()({
  columns: {
    status: { variant: "select" },
    priority: { variant: "select" },
    hours: { variant: "number" },
  },
});

const bases = [
  {
    name: "radix",
    DataTable: RadixDataTable,
    DataTableToolbar: RadixDataTableToolbar,
    useDataTable: useRadixDataTable,
    columns: getColumns(RadixColumnHeader),
  },
  {
    name: "base",
    DataTable: BaseDataTable,
    DataTableToolbar: BaseDataTableToolbar,
    useDataTable: useBaseDataTable,
    columns: getColumns(BaseColumnHeader),
  },
  {
    name: "ui-sdk",
    DataTable: UiSdkDataTable,
    DataTableToolbar: UiSdkDataTableToolbar,
    useDataTable: useUiSdkDataTable,
    columns: getColumns(UiSdkColumnHeader),
  },
  {
    name: "aria",
    DataTable: AriaDataTable,
    DataTableToolbar: AriaDataTableToolbar,
    useDataTable: useAriaDataTable,
    columns: getColumns(AriaColumnHeader),
  },
];

describe.each(bases)(
  "facets ($name)",
  ({ DataTable, DataTableToolbar, useDataTable, columns }) => {
    function ServerTable({ facets }: { facets?: DataTableFacets }) {
      const { table } = useDataTable({
        queryState: { config, query: config.defaultQuery, onQueryChange },
        columns,
        data,
        rowCount: data.length,
        facets,
      });
      return (
        <DataTable table={table}>
          <DataTableToolbar table={table} />
        </DataTable>
      );
    }

    function RowsTable() {
      const { table } = useDataTable({
        columns,
        data,
        facets: true,
      });
      return (
        <>
          <button
            type="button"
            onClick={() => table.getColumn("priority")?.setFilterValue(["low"])}
          >
            Low only
          </button>
          <DataTable table={table}>
            <DataTableToolbar table={table} />
          </DataTable>
        </>
      );
    }

    it("keeps the counts in meta until facets arrive, then prefers facets", () => {
      const { rerender } = render(<ServerTable />);
      openFilter("Status");
      expect(getOptions()).toEqual(["Todo7", "Done"]);

      rerender(<ServerTable facets={{ status: { todo: 1200 } }} />);
      expect(getOptions()).toEqual(["Todo1,200", "Done0"]);
    });

    it("keeps an open filter, its search text and focus when facets change", () => {
      const { rerender } = render(<ServerTable />);
      openFilter("Status");
      const input = screen.getByPlaceholderText("Status");
      act(() => input.focus());
      fireEvent.change(input, { target: { value: "To" } });

      rerender(<ServerTable facets={{ status: { todo: 2 } }} />);
      rerender(<ServerTable facets={{ status: { todo: 3 } }} />);

      expect(screen.getByPlaceholderText("Status")).toBe(input);
      expect(document.activeElement).toBe(input);
      expect(input).toHaveProperty("value", "To");
      expect(getOptions()[0]).toBe("Todo3");
    });

    it("keeps the header elements when facets change", () => {
      const { rerender } = render(<ServerTable />);
      const trigger = screen.getByTitle("Status");
      act(() => trigger.closest("button")?.focus());
      const { activeElement } = document;

      rerender(<ServerTable facets={{ status: { todo: 2 } }} />);

      expect(screen.getByTitle("Status")).toBe(trigger);
      expect(trigger.closest("table")?.contains(activeElement)).toBe(true);
      expect(document.activeElement).toBe(activeElement);
    });

    it("shows a slider with the facet's bounds on a number column", () => {
      render(<ServerTable facets={{ hours: [3, 40] }} />);
      openFilter("Hours");
      expect(screen.getByLabelText("From")).toHaveProperty("value", "3");
      expect(screen.getByLabelText("to")).toHaveProperty("value", "40");
    });

    it.each([
      ["Status", ["Todo1", "Done1"]],
      ["Priority", ["High1", "Low2"]],
    ])(
      "counts %s within the other filters with `facets: true`",
      (name, counts) => {
        render(<RowsTable />);
        fireEvent.click(screen.getByText("Low only"));

        openFilter(name);
        expect(getOptions()).toEqual(counts);
      },
    );

    it("keeps the range of every row with `facets: true`", () => {
      render(<RowsTable />);
      fireEvent.click(screen.getByText("Low only"));

      openFilter("Hours");
      expect(screen.getByLabelText("From")).toHaveProperty("value", "2");
      expect(screen.getByLabelText("to")).toHaveProperty("value", "9");
    });
  },
);

type HeaderComponent = (props: {
  column: Column<DataTableFeatures, Task, string>;
}) => React.ReactNode;

function getColumns(Header: HeaderComponent) {
  return columnHelper.columns([
    columnHelper.accessor("status", {
      header: ({ column }) => <Header column={column} />,
      meta: {
        label: "Status",
        variant: "select",
        options: [
          { label: "Todo", value: "todo", count: 7 },
          { label: "Done", value: "done" },
        ],
      },
    }),
    columnHelper.accessor("priority", {
      meta: {
        label: "Priority",
        variant: "select",
        options: [
          { label: "High", value: "high" },
          { label: "Low", value: "low" },
        ],
      },
    }),
    columnHelper.accessor("hours", {
      meta: { label: "Hours", variant: "number", min: 0, max: 24 },
    }),
  ]);
}

function onQueryChange() {}

function openFilter(name: string) {
  const [trigger] = screen
    .getAllByRole("button", { name: new RegExp(`^${name}`) })
    .filter((button) => !button.closest("table"));
  if (!trigger) throw new Error(`No ${name} filter.`);
  fireEvent.click(trigger);
}

function getOptions() {
  const options = document.querySelectorAll("[data-slot=faceted-item]");
  return [...options].map((option) => option.textContent?.replace(", ", ""));
}
