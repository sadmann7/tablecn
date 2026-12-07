import {
  notifyManager,
  QueryClient,
  QueryClientProvider,
  useInfiniteQuery,
} from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import * as React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { DataTableFeatures } from "@/lib/data-table-features";
import type { DataResult, DataTableQuery } from "@/lib/data-table-types";

import { createDataTableConfig } from "@/lib/data-table-config";
import { fromTanStackInfiniteQuery } from "@/lib/data-table-tanstack-query";
import { DataTable as AriaDataTable } from "@/registry/bases/aria/components/data-table/data-table";
import {
  useControlledDataTable as useAriaControlledDataTable,
  useDataTableQuery as useAriaDataTableQuery,
} from "@/registry/bases/aria/hooks/use-data-table";
import { DataTable as BaseDataTable } from "@/registry/bases/base/components/data-table/data-table";
import {
  useControlledDataTable as useBaseControlledDataTable,
  useDataTableQuery as useBaseDataTableQuery,
} from "@/registry/bases/base/hooks/use-data-table";
import { DataTable as RadixDataTable } from "@/registry/bases/radix/components/data-table/data-table";
import {
  useControlledDataTable as useRadixControlledDataTable,
  useDataTableQuery as useRadixDataTableQuery,
} from "@/registry/bases/radix/hooks/use-data-table";

vi.mock("@/registry/bases/aria/ui/direction", () => ({
  useDirection: () => "ltr",
}));
vi.mock("@/registry/bases/base/ui/direction", () => ({
  useDirection: () => "ltr",
}));
vi.mock("@/registry/bases/radix/ui/direction", () => ({
  useDirection: () => "ltr",
}));

interface Task {
  id: string;
  title: string;
  status: string;
}

interface Request {
  query: DataTableQuery;
  cursor: string;
  resolve: (result: DataResult<Task>) => void;
  reject: (error: unknown) => void;
}

const bases = [
  {
    name: "radix",
    DataTable: RadixDataTable,
    useControlledDataTable: useRadixControlledDataTable,
    useDataTableQuery: useRadixDataTableQuery,
  },
  {
    name: "base",
    DataTable: BaseDataTable,
    useControlledDataTable: useBaseControlledDataTable,
    useDataTableQuery: useBaseDataTableQuery,
  },
  {
    name: "aria",
    DataTable: AriaDataTable,
    useControlledDataTable: useAriaControlledDataTable,
    useDataTableQuery: useAriaDataTableQuery,
  },
] as const;

type Base = (typeof bases)[number];

const renderedTitles: string[] = [];

beforeAll(() => {
  notifyManager.setScheduler(queueMicrotask);
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
  renderedTitles.length = 0;
});

describe.each(bases)("DataTable Load more ($name)", (ui) => {
  it("renders a Load more row in place of the pager", async () => {
    const { container, requests } = renderTable(ui);
    await settle(requests[0], getPage(["a", "b"], "c1", 6));

    const button = screen.getByRole("button", { name: "Load more" });
    const loadMoreRow = button.closest("tr");
    expect(loadMoreRow?.querySelectorAll("td")).toHaveLength(1);
    expect(loadMoreRow?.querySelector("td")?.getAttribute("colspan")).toBe("2");
    expect(loadMoreRow?.hasAttribute("aria-rowindex")).toBe(false);
    expect(
      container.querySelector("[data-slot=data-table-pagination]"),
    ).toBeNull();
    expect(requests[0]?.cursor).toBe("");
  });

  it("sets aria-rowcount and aria-rowindex", async () => {
    const { container, requests } = renderTable(ui);
    await settle(requests[0], getPage(["a", "b"], "c1", 6));

    expect(getTable(container).getAttribute("aria-rowcount")).toBe("7");
    expect(getRowIndexes(container)).toEqual(["2", "3"]);
  });

  it("uses -1 for aria-rowcount when the total is unknown", async () => {
    const { container, requests } = renderTable(ui);
    await settle(requests[0], getPage(["a", "b"], "c1"));

    expect(getTable(container).getAttribute("aria-rowcount")).toBe("-1");
    expect(screen.getByText("2 loaded")).toBeDefined();
  });

  it("appends each page in order and drops the row on the last page", async () => {
    const { container, requests } = renderTable(ui);
    await settle(requests[0], getPage(["a", "b"], "c1", 5));

    await clickLoadMore();
    expect(requests[1]?.cursor).toBe("c1");
    await settle(requests[1], getPage(["c", "d"], "c2"));
    await clickLoadMore();
    expect(requests[2]?.cursor).toBe("c2");
    await settle(requests[2], getPage(["e"], null));

    expect(getTitles(container)).toEqual(["a", "b", "c", "d", "e"]);
    expect(getRowIndexes(container)).toEqual(["2", "3", "4", "5", "6"]);
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
    expect(getTable(container).getAttribute("aria-rowcount")).toBe("6");
  });

  it("keeps the loaded rows undimmed and ignores clicks while loading more", async () => {
    const { container, requests } = renderTable(ui);
    await settle(requests[0], getPage(["a", "b"], "c1", 6));

    await clickLoadMore();

    const button = screen.getByRole("button", { name: "Loading more..." });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(container.querySelector("tbody")?.dataset.status).toBeUndefined();
    expect(getTable(container).hasAttribute("aria-busy")).toBe(false);

    fireEvent.click(button);
    await flush();
    expect(requests).toHaveLength(2);
  });

  it("drops a row that a later page repeats", async () => {
    const { container, requests } = renderTable(ui);
    await settle(requests[0], getPage(["a", "b"], "c1", 6));

    await clickLoadMore();
    await settle(requests[1], getPage(["b", "c"], "c2", 6));

    expect(getTitles(container)).toEqual(["a", "b", "c"]);
  });

  it("moves focus to the first new row and reads the loaded count", async () => {
    vi.useFakeTimers();
    const { container, requests } = renderTable(ui);
    await settle(requests[0], getPage(["a", "b"], "c1", 6));

    screen.getByRole("button", { name: "Load more" }).focus();
    await clickLoadMore();
    await settleResultStatus();
    expect(getResultCount()).toBe("2 of 6 results loaded");
    await settle(requests[1], getPage(["c", "d"], "c2"));

    const rows = getTable(container).querySelectorAll("tbody tr");
    expect(document.activeElement).toBe(rows[2]);
    expect(rows[2]?.getAttribute("aria-rowindex")).toBe("4");
    await settleResultStatus();
    expect(getResultCount()).toBe("4 of 6 results loaded");
  });

  it("keeps focus on the button and offers Retry when loading more fails", async () => {
    const { container, requests } = renderTable(ui);
    await settle(requests[0], getPage(["a", "b"], "c1", 6));

    const button = screen.getByRole("button", { name: "Load more" });
    button.focus();
    await clickLoadMore();
    await fail(requests[1], new Error("Network down"));

    expect(screen.getByRole("alert").textContent).toBe("Network down");
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(retry).toBe(button);
    expect(document.activeElement).toBe(retry);
    expect(getTitles(container)).toEqual(["a", "b"]);

    fireEvent.click(retry);
    await flush();
    expect(requests[2]?.cursor).toBe("c1");
    await settle(requests[2], getPage(["c"], "c2"));

    expect(getTitles(container)).toEqual(["a", "b", "c"]);
    expect(document.activeElement).toBe(
      getTable(container).querySelectorAll("tbody tr")[2],
    );
  });

  it("doesn't move focus later after a Load more failed", async () => {
    const { container, requests, getTable: getTanStackTable } = renderTable(ui);
    await settle(requests[0], getPage(["a", "b"], "c1", 6));

    screen.getByRole("button", { name: "Load more" }).focus();
    await clickLoadMore();
    await fail(requests[1], new Error("Network down"));
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();

    act(() => getTanStackTable()?.setSorting([{ id: "title", desc: true }]));
    await flush();
    await settle(requests.at(-1), getPage(["a", "b", "c", "d"], "c9", 6));

    expect(getTitles(container)).toEqual(["a", "b", "c", "d"]);
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it("starts over from the first page when the query changes", async () => {
    const { container, requests, getTable: getTanStackTable } = renderTable(ui);
    await settle(requests[0], getPage(["a", "b"], "c1", 6));
    await clickLoadMore();
    await settle(requests[1], getPage(["c", "d"], "c2"));

    act(() => getTanStackTable()?.setSorting([{ id: "title", desc: true }]));
    await flush();

    expect(requests[2]?.cursor).toBe("");
    expect(requests[2]?.query.sorting).toEqual([{ id: "title", desc: true }]);
    await settle(requests[2], getPage(["x1", "x2"], "x", 3));

    expect(getTitles(container)).toEqual(["x1", "x2"]);
    expect(getRowIndexes(container)).toEqual(["2", "3"]);
    expect(getTable(container).getAttribute("aria-rowcount")).toBe("4");
  });

  it("renders only the new rows when a page is appended", async () => {
    const { requests } = renderTable(ui);
    await settle(requests[0], getPage(["a", "b"], "c1", 6));
    await clickLoadMore();
    renderedTitles.length = 0;

    await settle(requests[1], getPage(["c", "d"], "c2"));

    expect([...renderedTitles].sort()).toEqual(["c", "d"]);
  });
});

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

const columns = columnHelper.columns([
  columnHelper.accessor("title", {
    id: "title",
    header: "Title",
    cell: ({ getValue }) => {
      const title = getValue();
      renderedTitles.push(title);
      return title;
    },
  }),
  columnHelper.accessor("status", { id: "status", header: "Status" }),
]);

const config = createDataTableConfig({
  columns: { title: { variant: "text" }, status: {} },
  defaultPageSize: 2,
});

function renderTable(ui: Base) {
  const { DataTable, useControlledDataTable, useDataTableQuery } = ui;
  const requests: Request[] = [];
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const tableRef: {
    current: ReturnType<typeof useControlledDataTable<Task>>["table"] | null;
  } = { current: null };

  function Harness() {
    const { query, debouncedQuery, onQueryChange } = useDataTableQuery({
      config,
    });
    const tasksQuery = useInfiniteQuery({
      queryKey: ["tasks", debouncedQuery],
      queryFn: ({ pageParam }) =>
        new Promise<DataResult<Task>>((resolve, reject) => {
          requests.push({
            query: debouncedQuery,
            cursor: pageParam,
            resolve,
            reject,
          });
        }),
      initialPageParam: "",
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    });
    const { table } = useControlledDataTable<Task>({
      config,
      columns,
      query,
      onQueryChange,
      ...fromTanStackInfiniteQuery(tasksQuery),
      getRowId: (row) => row.id,
    });
    React.useEffect(() => {
      tableRef.current = table;
    });
    return <DataTable aria-label="Tasks" table={table} />;
  }

  const view = render(
    <QueryClientProvider client={queryClient}>
      <NuqsTestingAdapter hasMemory>
        <Harness />
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  );
  return { ...view, requests, getTable: () => tableRef.current };
}

function getPage(
  titles: string[],
  nextCursor: string | null,
  rowCount?: number,
): DataResult<Task> {
  return {
    rows: titles.map((title) => ({ id: title, title, status: "todo" })),
    rowCount,
    nextCursor,
  };
}

async function flush() {
  await act(async () => {
    await new Promise<void>((resolve) => queueMicrotask(resolve));
  });
}

async function settle(request: Request | undefined, page: DataResult<Task>) {
  if (!request) throw new Error("No request to settle");
  await act(async () => request.resolve(page));
  await flush();
}

async function fail(request: Request | undefined, error: unknown) {
  if (!request) throw new Error("No request to fail");
  await act(async () => request.reject(error));
  await flush();
}

async function clickLoadMore() {
  fireEvent.click(screen.getByRole("button", { name: "Load more" }));
  await flush();
}

function getTable(container: HTMLElement) {
  const table = container.querySelector("table");
  if (!table) throw new Error("Table did not render");
  return table;
}

function getTitles(container: HTMLElement) {
  return [...getTable(container).querySelectorAll("tbody tr[aria-rowindex]")]
    .map((row) => row.querySelector("td, th")?.textContent ?? "")
    .filter(Boolean);
}

function getRowIndexes(container: HTMLElement) {
  return [
    ...getTable(container).querySelectorAll("tbody tr[aria-rowindex]"),
  ].map((row) => row.getAttribute("aria-rowindex"));
}

function getResultCount() {
  return (
    document.querySelector('[data-slot="data-table"] > [role="status"]')
      ?.textContent ?? null
  );
}

async function settleResultStatus() {
  await act(() => vi.advanceTimersByTimeAsync(500));
}
