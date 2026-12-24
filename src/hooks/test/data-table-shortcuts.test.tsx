import { createColumnHelper } from "@tanstack/react-table";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";

import type { DataTableFeatures } from "@/lib/data-table-features";

import { createDataTableConfig } from "@/lib/data-table-config";
import { DataTable as AriaDataTable } from "@/registry/bases/aria/components/data-table/data-table";
import { DataTableSortMenu as AriaDataTableSortMenu } from "@/registry/bases/aria/components/data-table/data-table-sort-menu";
import { useDataTable as useAriaDataTable } from "@/registry/bases/aria/hooks/use-data-table";
import { DataTable as BaseDataTable } from "@/registry/bases/base/components/data-table/data-table";
import { DataTableSortMenu as BaseDataTableSortMenu } from "@/registry/bases/base/components/data-table/data-table-sort-menu";
import { useDataTable as useBaseDataTable } from "@/registry/bases/base/hooks/use-data-table";
import { DataTable as RadixDataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableSortMenu as RadixDataTableSortMenu } from "@/registry/bases/radix/components/data-table/data-table-sort-menu";
import { useDataTable as useRadixDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { DataTable as UiSdkDataTable } from "@/registry/bases/ui-sdk/components/data-table/data-table";
import { DataTableSortMenu as UiSdkDataTableSortMenu } from "@/registry/bases/ui-sdk/components/data-table/data-table-sort-menu";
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
  title: string;
}

const bases = [
  ["radix", RadixDataTable, RadixDataTableSortMenu, useRadixDataTable],
  ["base", BaseDataTable, BaseDataTableSortMenu, useBaseDataTable],
  ["ui-sdk", UiSdkDataTable, UiSdkDataTableSortMenu, useUiSdkDataTable],
  ["aria", AriaDataTable, AriaDataTableSortMenu, useAriaDataTable],
] as const;

describe.each(bases)(
  "menu shortcuts with two tables (%s)",
  (_, DataTable, DataTableSortMenu, useDataTable) => {
    function Table({
      config,
      label,
    }: {
      config: typeof firstConfig;
      label: string;
    }) {
      const { table } = useDataTable<Task>({
        ...useUrlQuery(config, "client"),
        data,
        columns,
        getRowId: (row) => row.id,
      });

      return (
        <DataTable aria-label={label} table={table}>
          <DataTableSortMenu table={table} />
        </DataTable>
      );
    }

    function renderTables() {
      return render(
        <NuqsTestingAdapter hasMemory>
          <Table config={firstConfig} label="First" />
          <Table config={secondConfig} label="Second" />
        </NuqsTestingAdapter>,
      );
    }

    it("opens only the menu of the table the key was pressed in", async () => {
      renderTables();
      const cell = getTableRoot("Second").querySelector(
        '[aria-label="Second"] tbody *',
      );
      if (!cell) throw new Error("Missing cell in the second table");

      await pressSortShortcut(cell);

      expect(screen.getAllByText("No sorting applied")).toHaveLength(1);
      expect(
        getTableRoot("Second").querySelector("button[aria-expanded='true']"),
      ).not.toBeNull();
    });

    it("closes from inside the open menu without opening another", async () => {
      renderTables();
      await pressSortShortcut(getTableRoot("Second"));
      await pressSortShortcut(screen.getByRole("button", { name: "Add sort" }));

      expect(document.querySelector("button[aria-expanded='true']")).toBeNull();
    });

    it("opens the menu of a table in a dialog, not the one behind it", async () => {
      render(
        <NuqsTestingAdapter hasMemory>
          <Table config={firstConfig} label="First" />
          <button type="button" aria-controls="dialog">
            Edit
          </button>
          <div id="dialog" role="dialog" aria-label="Edit">
            <Table config={secondConfig} label="Second" />
          </div>
        </NuqsTestingAdapter>,
      );
      await pressSortShortcut(getTableRoot("Second"));

      expect(
        getTableRoot("Second").querySelector("button[aria-expanded='true']"),
      ).not.toBeNull();
      expect(
        getTableRoot("First").querySelector("button[aria-expanded='true']"),
      ).toBeNull();
    });

    it("opens only the first table's menu from outside every table", async () => {
      renderTables();

      await pressSortShortcut(document.body);

      expect(screen.getAllByText("No sorting applied")).toHaveLength(1);
      expect(
        getTableRoot("First").querySelector("button[aria-expanded='true']"),
      ).not.toBeNull();
    });
  },
);

const data: Task[] = Array.from({ length: 3 }, (_, index) => ({
  id: String(index),
  title: `Task ${index}`,
}));

const firstConfig = createDataTableConfig<Task>()({
  id: "first",
  columns: { title: {} },
  enableGlobalFilter: true,
});
const secondConfig = createDataTableConfig<Task>()({
  id: "second",
  columns: { title: {} },
  enableGlobalFilter: true,
});

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

const columns = columnHelper.columns([
  columnHelper.accessor("title", { id: "title", header: "Title" }),
]);

async function pressSortShortcut(target: Element) {
  await act(async () => {
    fireEvent.keyDown(target, {
      key: "s",
      ctrlKey: true,
      shiftKey: true,
      bubbles: true,
    });
  });
}

function getTableRoot(label: string) {
  const root = document
    .querySelector(`[aria-label="${label}"]`)
    ?.closest('[data-slot="data-table"]');
  if (!root) throw new Error(`Missing table ${label}`);
  return root;
}
