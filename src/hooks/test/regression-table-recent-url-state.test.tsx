import { createColumnHelper } from "@tanstack/react-table";
import { renderHook } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";

import type { DataTableFeatures } from "@/lib/data-table-features";
import type { DataTableMode } from "@/lib/data-table-state";

import { createDataTableConfig } from "@/lib/data-table-config";
import {
  useDataTable,
  type UseDataTableProps,
} from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";

interface Task {
  id: string;
  title: string;
  tags: string[];
}

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

const tasks: Task[] = [
  { id: "1", title: "Fix login", tags: ["urgent", "bug"] },
  { id: "2", title: "Write docs", tags: ["docs"] },
  { id: "3", title: "Ship it", tags: ["urgent"] },
];

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("useDataTable URL state", () => {
  it("keeps the same filters when navigating to another page", () => {
    const { result, navigate } = renderDataTable("?title=fix");
    const filters = result.current.table.state.columnFilters;

    navigate("?title=fix&page=3");
    navigate("?page=2&title=fix");

    expect(result.current.table.state.pagination.pageIndex).toBe(1);
    expect(result.current.table.state.columnFilters).toBe(filters);
  });

  it("applies a column's own filter function to a filter read from the URL", () => {
    const { result } = renderDataTable("?tags=urgent", {
      mode: "client",
      data: tasks,
    });

    expect(
      result.current.table.getRowModel().rows.map((row) => row.original.id),
    ).toEqual(["1", "3"]);
  });
});

const columns = columnHelper.columns([
  columnHelper.accessor("title", { id: "title" }),
  columnHelper.accessor((row) => row.tags, {
    id: "tags",
    meta: { multiple: true },
    filterFn: (row, columnId, value: string[]) =>
      value.some((tag) => row.getValue<string[]>(columnId).includes(tag)),
  }),
]);

const config = createDataTableConfig({
  columns: {
    title: { variant: "text" },
    tags: { variant: "select" },
  },
  enableGlobalFilter: true,
});

function renderDataTable(
  search: string,
  {
    mode = "server",
    ...props
  }: Partial<UseDataTableProps<Task>> & { mode?: DataTableMode } = {},
) {
  let currentSearch = search;
  window.history.replaceState(null, "", `/${search}`);

  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <NuqsTestingAdapter hasMemory searchParams={currentSearch}>
        {children}
      </NuqsTestingAdapter>
    );
  }

  const hook = renderHook(
    () =>
      useDataTable<Task>({
        state: useDataTableUrlState(config, { mode }),
        data: [],
        columns,
        rowCount: mode === "server" ? 100 : undefined,
        ...props,
      } as UseDataTableProps<Task>),
    { wrapper: Wrapper },
  );

  function navigate(nextSearch: string) {
    currentSearch = nextSearch;
    window.history.replaceState(null, "", `/${nextSearch}`);
    hook.rerender();
  }

  return { ...hook, navigate };
}
