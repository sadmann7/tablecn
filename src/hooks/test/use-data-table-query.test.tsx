import {
  keepPreviousData,
  notifyManager,
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { act, renderHook } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import * as React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { DataTableFeatures } from "@/lib/data-table-features";
import type {
  DataResult,
  DataTableAsyncProps,
  DataTableQuery,
} from "@/lib/data-table-types";

import { useDataTableFetch } from "@/hooks/use-data-table-fetch";
import { createDataTableConfig } from "@/lib/data-table-config";
import { fromTanStackQuery } from "@/lib/data-table-tanstack-query";
import {
  useControlledDataTable,
  useControlledDataTableQuery,
  useDataTableQuery,
} from "@/registry/bases/radix/hooks/use-data-table";

interface Task {
  id: string;
  title: string;
  status: string;
}

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

const columns = columnHelper.columns([
  columnHelper.accessor("title", { id: "title" }),
  columnHelper.accessor("status", { id: "status" }),
]);

const config = createDataTableConfig({
  columns: {
    title: { variant: "text" },
    status: { variant: "select" },
  },
});

const SEARCH =
  "?page=3&perPage=20&sort=title.desc&joinOperator=or&search=fix&status=todo,done";

const TYPED_TEXT = "refactor grid";

beforeAll(() => {
  notifyManager.setScheduler(queueMicrotask);
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

describe("useDataTableQuery", () => {
  it("reads the query from the URL in the shape config.parse returns", () => {
    const { result } = renderWithUrl(SEARCH, () =>
      useDataTableQuery({ config }),
    );

    expect(result.current.query).toEqual({
      page: 3,
      perPage: 20,
      sorting: [{ id: "title", desc: true }],
      filters: [
        {
          id: "status",
          value: ["todo", "done"],
          variant: "select",
          operator: "inArray",
          filterId: "status-0",
        },
      ],
      joinOperator: "or",
      globalFilter: "fix",
    });
    expect(result.current.query).toEqual(
      config.parse(new URLSearchParams(SEARCH)),
    );
  });

  it("round-trips through config.serialize and config.parse", () => {
    const { result } = renderWithUrl(SEARCH, () =>
      useDataTableQuery({ config }),
    );
    const serialized = config.serialize(result.current.query);

    expect(config.parse(new URLSearchParams(serialized))).toEqual(
      result.current.query,
    );
  });

  it("keeps the same query object while the state is equal by value", () => {
    const { result, rerender } = renderWithUrl("?page=2&title=bug", () =>
      useDataTableQuery({ config }),
    );
    const first = result.current.query;

    rerender();

    expect(result.current.query).toBe(first);
    expect(result.current.debouncedQuery).toBe(first);
  });

  it("writes the table's changes to the URL", () => {
    vi.useFakeTimers();
    const { result } = renderWithUrl("", () => {
      const state = useDataTableQuery({ config });
      const { table } = useControlledDataTable({
        config,
        columns,
        data: [],
        rowCount: 100,
        query: state.query,
        onQueryChange: state.onQueryChange,
      });
      return { ...state, table };
    });

    act(() => result.current.table.setPageIndex(2));

    expect(result.current.query.page).toBe(3);
    expect(result.current.debouncedQuery.page).toBe(3);
  });

  it("passes a controlled query through and leaves the URL alone", () => {
    const { result } = renderHook(() => {
      const [query, setQuery] = React.useState(config.defaultQuery);
      return useControlledDataTableQuery({
        config,
        query,
        onQueryChange: setQuery,
      });
    });

    act(() =>
      result.current.onQueryChange({ ...result.current.query, page: 4 }),
    );

    expect(result.current.query.page).toBe(4);
    expect(result.current.debouncedQuery.page).toBe(4);
    expect(window.location.search).toBe("");
  });

  it("debounces typed search and filter values, and nothing else", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => {
      const [query, setQuery] = React.useState(config.defaultQuery);
      return useControlledDataTableQuery({
        config,
        query,
        onQueryChange: setQuery,
      });
    });

    act(() =>
      result.current.onQueryChange({
        ...result.current.query,
        globalFilter: "fi",
      }),
    );
    expect(result.current.query.globalFilter).toBe("fi");
    expect(result.current.debouncedQuery.globalFilter).toBe("");

    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(result.current.debouncedQuery.globalFilter).toBe("");
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.debouncedQuery.globalFilter).toBe("fi");

    act(() =>
      result.current.onQueryChange({
        ...result.current.query,
        sorting: [{ id: "title", desc: true }],
      }),
    );
    expect(result.current.debouncedQuery.sorting).toEqual([
      { id: "title", desc: true },
    ]);

    act(() =>
      result.current.onQueryChange({
        ...result.current.query,
        globalFilter: "",
      }),
    );
    expect(result.current.debouncedQuery.globalFilter).toBe("");
  });

  it("sends a page change typed during the debounce at once, with the text", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => {
      const [query, setQuery] = React.useState(config.defaultQuery);
      return useControlledDataTableQuery({
        config,
        query,
        onQueryChange: setQuery,
      });
    });

    act(() =>
      result.current.onQueryChange({
        ...result.current.query,
        globalFilter: "fix",
      }),
    );
    act(() =>
      result.current.onQueryChange({ ...result.current.query, page: 2 }),
    );

    expect(result.current.debouncedQuery).toMatchObject({
      globalFilter: "fix",
      page: 2,
    });
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(result.current.debouncedQuery).toBe(result.current.query);
  });
});

describe("a TanStack Query refresh that fails", () => {
  it("keeps the last rows and row count for a new query", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { result } = renderWithUrl(
      "",
      () => {
        const state = useControlledQueryState();
        const tasksQuery = useQuery({
          queryKey: ["tasks", state.debouncedQuery],
          queryFn: () =>
            state.debouncedQuery.page === 1
              ? Promise.resolve(getResult(state.debouncedQuery))
              : Promise.reject(new Error("Network down")),
          placeholderData: keepPreviousData,
        });
        return useControlledDataTable({
          config,
          columns,
          query: state.query,
          onQueryChange: state.onQueryChange,
          ...fromTanStackQuery(tasksQuery),
        });
      },
      queryClient,
    );
    await act(async () => {});
    expect(result.current.table.getRowModel().rows).toHaveLength(1);

    await act(async () => result.current.table.setPageIndex(1));

    expect(result.current.table.options.status).toBe("error");
    expect(result.current.table.getRowModel().rows[0]?.original.title).toBe(
      "a",
    );
    expect(result.current.table.options.rowCount).toBe(1);
    queryClient.clear();
  });
});

describe.each([
  ["url", useUrlQueryState],
  ["controlled", useControlledQueryState],
] as const)(
  "typing 13 characters into a filter (%s query)",
  (_, useQueryHook) => {
    it("sends one request through useDataTableFetch", async () => {
      vi.useFakeTimers();
      const fetcher = vi.fn((query: DataTableQuery) =>
        Promise.resolve(getResult(query)),
      );
      const { result } = renderWithUrl("", () => {
        const state = useQueryHook();
        const fetched = useDataTableFetch(fetcher, {
          query: state.debouncedQuery,
        });
        return useFetchedTable(state, fetched);
      });
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(fetcher).toHaveBeenCalledTimes(1);

      await typeTitle(() => result.current.table);

      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(fetcher.mock.lastCall?.[0].filters[0]?.value).toBe(TYPED_TEXT);
      expect(result.current.table.getRowModel().rows[0]?.original.title).toBe(
        TYPED_TEXT,
      );
    });

    it("sends one request through TanStack Query", async () => {
      vi.useFakeTimers();
      const queryFn = vi.fn((query: DataTableQuery) =>
        Promise.resolve(getResult(query)),
      );
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      const { result } = renderWithUrl(
        "",
        () => {
          const state = useQueryHook();
          const tasksQuery = useQuery({
            queryKey: ["tasks", state.debouncedQuery],
            queryFn: () => queryFn(state.debouncedQuery),
            placeholderData: keepPreviousData,
          });
          return useFetchedTable(state, fromTanStackQuery(tasksQuery));
        },
        queryClient,
      );
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(queryFn).toHaveBeenCalledTimes(1);

      await typeTitle(() => result.current.table);

      expect(queryFn).toHaveBeenCalledTimes(2);
      expect(queryFn.mock.lastCall?.[0].filters[0]?.value).toBe(TYPED_TEXT);
      queryClient.clear();
    });
  },
);

function useFetchedTable(
  state: ReturnType<typeof useUrlQueryState>,
  fetched: DataTableAsyncProps<Task>,
) {
  return useControlledDataTable({
    config,
    columns,
    query: state.query,
    onQueryChange: state.onQueryChange,
    ...fetched,
    getRowId: (row) => row.id,
  });
}

async function typeTitle(getTable: () => { setColumnFilters: Function }) {
  for (let index = 1; index <= TYPED_TEXT.length; index++) {
    act(() => {
      getTable().setColumnFilters([
        { id: "title", value: TYPED_TEXT.slice(0, index) },
      ]);
    });
    await act(() => vi.advanceTimersByTimeAsync(40));
  }
  await act(() => vi.advanceTimersByTimeAsync(400));
}

function useUrlQueryState() {
  return useDataTableQuery({ config });
}

function useControlledQueryState() {
  const [query, setQuery] = React.useState(config.defaultQuery);
  return useControlledDataTableQuery({
    config,
    query,
    onQueryChange: setQuery,
  });
}

function getResult(query: DataTableQuery): DataResult<Task> {
  const title = query.filters.find((filter) => filter.id === "title")?.value;
  return {
    rows: [
      {
        id: "1",
        title: typeof title === "string" ? title : "a",
        status: "todo",
      },
    ],
    rowCount: 1,
  };
}

function renderWithUrl<TResult>(
  searchParams: string,
  hook: () => TResult,
  queryClient?: QueryClient,
) {
  return renderHook(hook, {
    wrapper: ({ children }) => {
      const tree = (
        <NuqsTestingAdapter hasMemory searchParams={searchParams}>
          {children}
        </NuqsTestingAdapter>
      );
      return queryClient ? (
        <QueryClientProvider client={queryClient}>{tree}</QueryClientProvider>
      ) : (
        tree
      );
    },
  });
}
