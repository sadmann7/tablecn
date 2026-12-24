import type * as React from "react";

import { type Column, createColumnHelper } from "@tanstack/react-table";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { DataTableFeatures } from "@/lib/data-table-features";

import { DataTable as AriaDataTable } from "@/registry/bases/aria/components/data-table/data-table";
import { DataTableColumnHeader as AriaDataTableColumnHeader } from "@/registry/bases/aria/components/data-table/data-table-column-header";
import { useDataTable as useAriaDataTable } from "@/registry/bases/aria/hooks/use-data-table";
import { DataTable as BaseDataTable } from "@/registry/bases/base/components/data-table/data-table";
import { DataTableColumnHeader as BaseDataTableColumnHeader } from "@/registry/bases/base/components/data-table/data-table-column-header";
import { useDataTable as useBaseDataTable } from "@/registry/bases/base/hooks/use-data-table";
import { DataTable as RadixDataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableColumnHeader as RadixDataTableColumnHeader } from "@/registry/bases/radix/components/data-table/data-table-column-header";
import { useDataTable as useRadixDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { DataTable as UiSdkDataTable } from "@/registry/bases/ui-sdk/components/data-table/data-table";
import { DataTableColumnHeader as UiSdkDataTableColumnHeader } from "@/registry/bases/ui-sdk/components/data-table/data-table-column-header";
import { useDataTable as useUiSdkDataTable } from "@/registry/bases/ui-sdk/hooks/use-data-table";

interface Task {
  code: string;
  title: string;
  status: string;
}

type RenderHeader = (
  column: Column<DataTableFeatures, Task, string>,
) => React.ReactNode;

const data: Task[] = [{ code: "T-1", title: "Write", status: "todo" }];

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

const bases = [
  [
    "radix",
    RadixDataTable,
    useRadixDataTable,
    getColumns((column) => <RadixDataTableColumnHeader column={column} />),
    pressEnter,
  ],
  [
    "base",
    BaseDataTable,
    useBaseDataTable,
    getColumns((column) => <BaseDataTableColumnHeader column={column} />),
    click,
  ],
  [
    "ui-sdk",
    UiSdkDataTable,
    useUiSdkDataTable,
    getColumns((column) => <UiSdkDataTableColumnHeader column={column} />),
    click,
  ],
  [
    "aria",
    AriaDataTable,
    useAriaDataTable,
    getColumns((column) => <AriaDataTableColumnHeader column={column} />),
    click,
  ],
] as const;

describe.each(bases)(
  "hiding a data table column from its header (%s)",
  (_base, DataTable, useDataTable, columns, openMenu) => {
    async function hideColumn(name: string) {
      const trigger = screen.getByRole("button", { name });
      act(() => trigger.focus());
      openMenu(trigger);
      fireEvent.click(await screen.findByText("Hide"));
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      expect(screen.queryByRole("button", { name })).toBeNull();
    }

    async function expectFocus(getElement: () => Element | null) {
      await waitFor(() => expect(document.activeElement).toBe(getElement()));
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
      expect(document.activeElement).toBe(getElement());
    }

    it("focuses the next header, then the previous one, then the table", async () => {
      function Harness() {
        const { table } = useDataTable<Task>({ data, columns });
        return <DataTable aria-label="Tasks" table={table} />;
      }
      const { container } = render(<Harness />);

      await hideColumn("title");
      await expectFocus(() => screen.getByRole("button", { name: "status" }));

      await hideColumn("status");
      await expectFocus(() => screen.getByRole("button", { name: "code" }));

      await hideColumn("code");
      await expectFocus(() =>
        container.querySelector('[data-slot="data-table-frame"]'),
      );
    });
  },
);

function getColumns(renderHeader: RenderHeader) {
  return columnHelper.columns([
    columnHelper.display({
      id: "select",
      header: () => <button type="button" role="checkbox" aria-checked />,
    }),
    columnHelper.accessor("code", {
      header: ({ column }) => renderHeader(column),
    }),
    columnHelper.accessor("title", {
      header: ({ column }) => renderHeader(column),
    }),
    columnHelper.accessor("status", {
      header: ({ column }) => renderHeader(column),
    }),
    columnHelper.display({ id: "actions", header: "Actions" }),
  ]);
}

function pressEnter(trigger: HTMLElement) {
  fireEvent.keyDown(trigger, { key: "Enter" });
}

function click(trigger: HTMLElement) {
  fireEvent.click(trigger);
}
