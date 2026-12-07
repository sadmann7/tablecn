import { createColumnHelper } from "@tanstack/react-table";
import { act, render, renderHook } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DataTableFeatures } from "@/lib/data-table-features";
import type { DataTableQuery } from "@/lib/data-table-types";

import { createDataTableConfig } from "@/lib/data-table-config";
import {
  useControlledDataTable,
  type UseControlledDataTableProps,
} from "@/registry/bases/radix/hooks/use-data-table";

interface Task {
  id: string;
  title: string;
  status: string;
}

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

const config = createDataTableConfig({
  columns: {
    title: { variant: "text" },
    status: { variant: "select" },
  },
});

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
]);

const rows: Task[] = [
  { id: "1", title: "a", status: "todo" },
  { id: "2", title: "b", status: "done" },
];

type TestTable = ReturnType<typeof useTable>["table"];

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

describe("useDataTable controlled query", () => {
  it("reads the state from the query without a nuqs adapter", () => {
    const query: DataTableQuery = {
      page: 3,
      perPage: 20,
      sorting: [{ id: "title", desc: true }],
      filters: [
        {
          id: "status",
          value: ["todo"],
          variant: "select",
          operator: "inArray",
          filterId: "status-0",
        },
      ],
      joinOperator: "or",
      globalFilter: "fix",
    };
    const { result } = renderHook(() =>
      useTable({ data: rows, pageCount: 5, query }),
    );

    const { state } = result.current.table;
    expect(state.sorting).toEqual(query.sorting);
    expect(state.columnFilters).toEqual(query.filters);
    expect(state.joinOperator).toBe("or");
    expect(state.globalFilter).toBe("fix");
    expect(state.pagination).toEqual({ pageIndex: 2, pageSize: 20 });
  });

  it("writes changes through onQueryChange and leaves the URL alone", () => {
    const onQueryChange = vi.fn();
    const { result } = renderHook(() =>
      useTable({
        data: rows,
        pageCount: 5,
        query: config.defaultQuery,
        onQueryChange,
      }),
    );

    act(() => result.current.table.setPageIndex(3));

    expect(onQueryChange).toHaveBeenLastCalledWith({
      ...config.defaultQuery,
      page: 4,
    });
    expect(window.location.search).toBe("");
  });

  it("stays on the query it was given until the app passes a new one", () => {
    const onQueryChange = vi.fn();
    const { result } = renderHook(() =>
      useTable({
        data: rows,
        pageCount: 5,
        query: config.defaultQuery,
        onQueryChange,
      }),
    );

    act(() => result.current.table.setSorting([{ id: "title", desc: false }]));

    expect(onQueryChange).toHaveBeenCalledOnce();
    expect(result.current.table.state.sorting).toEqual([]);
  });

  it.each([
    [
      "sorting",
      (table: TestTable) => table.setSorting([{ id: "title", desc: true }]),
    ],
    [
      "filters",
      (table: TestTable) =>
        table.setColumnFilters([{ id: "title", value: "bug" }]),
    ],
    ["search", (table: TestTable) => table.setGlobalFilter("fix")],
    ["join operator", (table: TestTable) => table.setJoinOperator("or")],
  ])("resets the page when the %s changes", (_, change) => {
    const { result, onQueryChange } = renderControlled({
      ...config.defaultQuery,
      page: 5,
    });

    act(() => change(result.current.table));

    expect(onQueryChange).toHaveBeenCalledOnce();
    expect(onQueryChange.mock.lastCall?.[0].page).toBe(1);
  });

  it("keeps the first visible row when only the page size changes", () => {
    const { result, onQueryChange } = renderControlled({
      ...config.defaultQuery,
      page: 5,
    });

    act(() => result.current.table.setPageSize(20));

    expect(onQueryChange.mock.lastCall?.[0]).toMatchObject({
      page: 3,
      perPage: 20,
    });
  });

  it("moves a page past the last page to the last page", () => {
    const { result, onQueryChange } = renderControlled({
      ...config.defaultQuery,
      page: 11,
    });

    expect(result.current.table.state.pagination.pageIndex).toBe(4);
    expect(onQueryChange).toHaveBeenCalledOnce();
    expect(onQueryChange.mock.lastCall?.[0].page).toBe(5);
  });

  it("writes filters in the same shape the URL reads them", () => {
    const { result, onQueryChange } = renderControlled(config.defaultQuery);

    act(() =>
      result.current.table.setColumnFilters([
        { id: "status", value: ["todo", "done"] },
        { id: "title", value: "bug" },
      ]),
    );

    expect(onQueryChange.mock.lastCall?.[0].filters).toEqual([
      {
        id: "status",
        value: ["todo", "done"],
        variant: "select",
        operator: "inArray",
        filterId: "status-0",
      },
      {
        id: "title",
        value: "bug",
        variant: "text",
        operator: "iLike",
        filterId: "title-0",
      },
    ]);
  });

  it("keeps an empty filter as a draft without writing it", () => {
    const { result, onQueryChange } = renderControlled(config.defaultQuery);

    act(() =>
      result.current.table.setColumnFilters([
        {
          id: "title",
          value: "",
          variant: "text",
          operator: "iLike",
          filterId: "draft",
        },
      ]),
    );

    expect(onQueryChange).not.toHaveBeenCalled();
    expect(result.current.table.state.columnFilters).toHaveLength(1);
  });

  it("merges several changes made in one event", () => {
    const { result, onQueryChange } = renderControlled(config.defaultQuery);

    act(() => {
      result.current.table.setGlobalFilter("fix");
      result.current.table.setSorting([{ id: "title", desc: true }]);
    });

    expect(onQueryChange.mock.lastCall?.[0]).toMatchObject({
      globalFilter: "fix",
      sorting: [{ id: "title", desc: true }],
    });
  });

  it("keeps two tables on one page independent", () => {
    const tables: TestTable[] = [];

    function Tables() {
      const [first, setFirst] = React.useState<DataTableQuery>(
        config.defaultQuery,
      );
      const [second, setSecond] = React.useState<DataTableQuery>(
        config.defaultQuery,
      );
      tables[0] = useTable({
        data: rows,
        pageCount: 5,
        query: first,
        onQueryChange: setFirst,
      }).table;
      tables[1] = useTable({
        data: rows,
        pageCount: 5,
        query: second,
        onQueryChange: setSecond,
      }).table;
      return null;
    }

    render(<Tables />);
    act(() => tables[0]?.setPageIndex(2));
    act(() => tables[1]?.setSorting([{ id: "title", desc: true }]));

    expect(tables[0]?.state.pagination.pageIndex).toBe(2);
    expect(tables[0]?.state.sorting).toEqual([]);
    expect(tables[1]?.state.pagination.pageIndex).toBe(0);
    expect(tables[1]?.state.sorting).toEqual([{ id: "title", desc: true }]);
    expect(window.location.search).toBe("");
  });

  it("moves a page past the last page using only the row count", () => {
    const onQueryChange = vi.fn<(query: DataTableQuery) => void>();
    const { result } = renderHook(() =>
      useTable({
        data: rows,
        rowCount: 42,
        query: { ...config.defaultQuery, page: 99 },
        onQueryChange,
      }),
    );

    expect(result.current.table.state.pagination.pageIndex).toBe(4);
    expect(onQueryChange.mock.lastCall?.[0].page).toBe(5);
  });

  it("waits for a settled status before moving past the last page", () => {
    const onQueryChange = vi.fn<(query: DataTableQuery) => void>();
    const { rerender } = renderHook(
      ({ status }: { status: "refreshing" | "idle" }) =>
        useTable({
          data: rows,
          rowCount: 42,
          status,
          query: { ...config.defaultQuery, page: 99 },
          onQueryChange,
        }),
      { initialProps: { status: "refreshing" } },
    );

    expect(onQueryChange).not.toHaveBeenCalled();
    rerender({ status: "idle" });
    expect(onQueryChange.mock.lastCall?.[0].page).toBe(5);
  });
});

function renderControlled(query: DataTableQuery) {
  const onQueryChange = vi.fn<(query: DataTableQuery) => void>();
  const rendered = renderHook(() =>
    useTable({ data: rows, pageCount: 5, query, onQueryChange }),
  );
  return { ...rendered, onQueryChange };
}

function useTable(props: Partial<UseControlledDataTableProps<Task>>) {
  return useControlledDataTable<Task>({
    config,
    columns,
    getRowId: (row) => row.id,
    ...props,
  } as UseControlledDataTableProps<Task>);
}
