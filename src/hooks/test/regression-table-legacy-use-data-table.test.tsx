import { createColumnHelper } from "@tanstack/react-table";
import { act, renderHook } from "@testing-library/react";
import * as fc from "fast-check";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";

import type { DataTableFeatures } from "@/lib/data-table-features";

import { createDataTableConfig } from "@/lib/data-table-config";
import {
  useDataTable,
  type UseDataTableProps,
} from "@/registry/bases/radix/hooks/use-data-table";

interface Task {
  id: string;
  title: string;
  status: string;
  priority: string;
}

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

const filterParams = {
  title: "bug",
  status: "todo,done",
  priority: "high",
} as const;

type FilterId = keyof typeof filterParams;

const filterIds = Object.keys(filterParams) as FilterId[];

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("useDataTable URL state", () => {
  it("clears every filter from the URL in one update when the filters are reset", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.subarray(filterIds, { minLength: 1 }),
        fc.integer({ min: 1, max: 20 }),
        async (ids, page) => {
          const { result, updates, unmount } = renderTable(
            toSearch({ page: String(page), ...pickFilterParams(ids) }),
            { pageCount: 20, shallow: false, debounceMs: 10_000 },
          );

          try {
            act(() => result.current.table.setColumnFilters([]));
            await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

            expect(updates).toHaveLength(1);
            expect(updates[0]?.queryString).toBe("");
            expect(result.current.table.state.columnFilters).toEqual([]);
          } finally {
            unmount();
          }
        },
      ),
      { numRuns: 20 },
    );
  });

  it("follows the page and page size when the URL changes outside the table", () => {
    const { result, navigate } = renderTable("?page=2&perPage=20", {
      pageCount: 20,
    });

    navigate("?page=5&perPage=50");

    expect(result.current.table.state.pagination).toEqual({
      pageIndex: 4,
      pageSize: 50,
    });

    navigate("");

    expect(result.current.table.state.pagination).toEqual({
      pageIndex: 0,
      pageSize: 10,
    });
  });

  it("keeps a selected row selected by id, not by position, when the page changes", () => {
    let rows = createTasks(0, 10);
    const { result, rerender } = renderHookWithUrl("?page=1", () =>
      useTestDataTable({
        data: rows,
        pageCount: 2,
        getRowId: (row) => row.id,
      }),
    );

    act(() => result.current.table.getRowModel().rows[0]?.toggleSelected());
    rows = createTasks(10, 10);
    act(() => result.current.table.nextPage());
    rerender();

    expect(result.current.table.state.pagination.pageIndex).toBe(1);
    expect(result.current.table.store.state.rowSelection).toEqual({
      "task-0": true,
    });
    expect(
      result.current.table
        .getRowModel()
        .rows.filter((row) => row.getIsSelected()),
    ).toEqual([]);
  });
});

function createTasks(start: number, count: number): Task[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `task-${start + index}`,
    title: `Task ${start + index}`,
    status: "todo",
    priority: "low",
  }));
}

function pickFilterParams(ids: FilterId[]) {
  return Object.fromEntries(ids.map((id) => [id, filterParams[id]]));
}

function toSearch(params: Record<string, string>) {
  const search = new URLSearchParams(params).toString();
  return search ? `?${search}` : "";
}

const columns = columnHelper.columns([
  columnHelper.accessor("title", {
    id: "title",
    meta: { variant: "text" },
    enableColumnFilter: true,
  }),
  columnHelper.accessor("status", {
    id: "status",
    meta: { variant: "select" },
    enableColumnFilter: true,
  }),
  columnHelper.accessor("priority", {
    id: "priority",
    meta: { variant: "select" },
    enableColumnFilter: true,
  }),
]);

const config = createDataTableConfig({
  columns: {
    title: { variant: "text" },
    status: { variant: "select" },
    priority: { variant: "select" },
  },
});

function useTestDataTable(props: Partial<UseDataTableProps<Task>>) {
  return useDataTable<Task>({
    config,
    data: [],
    columns,
    pageCount: 10,
    debounceMs: 10,
    ...props,
  } as UseDataTableProps<Task>);
}

function renderTable(search: string, props: Partial<UseDataTableProps<Task>>) {
  return renderHookWithUrl(search, () => useTestDataTable(props));
}

function renderHookWithUrl<TResult>(search: string, useResult: () => TResult) {
  const updates: UrlUpdateEvent[] = [];
  let currentSearch = search;
  window.history.replaceState(null, "", `/${search}`);

  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <NuqsTestingAdapter
        hasMemory
        searchParams={currentSearch}
        onUrlUpdate={(event) => {
          updates.push(event);
        }}
      >
        {children}
      </NuqsTestingAdapter>
    );
  }

  const hook = renderHook(useResult, { wrapper: Wrapper });

  function navigate(nextSearch: string) {
    currentSearch = nextSearch;
    window.history.replaceState(null, "", `/${nextSearch}`);
    hook.rerender();
  }

  return { ...hook, updates, navigate };
}
