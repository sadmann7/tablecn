import { virtual } from "@guidepup/virtual-screen-reader";
import { createColumnHelper, useTable } from "@tanstack/react-table";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createDataTableConfig,
  type InferDataTableQuery,
} from "@/lib/data-table-config";
import {
  type DataTableFeatures,
  dataTableFeatures,
} from "@/lib/data-table-features";
import { DataTable as AriaDataTable } from "@/registry/bases/aria/components/data-table/data-table";
import { DataTableToolbar as AriaDataTableToolbar } from "@/registry/bases/aria/components/data-table/data-table-toolbar";
import * as ariaHooks from "@/registry/bases/aria/hooks/use-data-table";
import * as ariaUrlHooks from "@/registry/bases/aria/hooks/use-data-table-url-state";
import { DataTable as BaseDataTable } from "@/registry/bases/base/components/data-table/data-table";
import { DataTableToolbar as BaseDataTableToolbar } from "@/registry/bases/base/components/data-table/data-table-toolbar";
import * as baseHooks from "@/registry/bases/base/hooks/use-data-table";
import * as baseUrlHooks from "@/registry/bases/base/hooks/use-data-table-url-state";
import { DataTable as RadixDataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableToolbar as RadixDataTableToolbar } from "@/registry/bases/radix/components/data-table/data-table-toolbar";
import * as radixHooks from "@/registry/bases/radix/hooks/use-data-table";
import * as radixUrlHooks from "@/registry/bases/radix/hooks/use-data-table-url-state";
import { DataTable as UiSdkDataTable } from "@/registry/bases/ui-sdk/components/data-table/data-table";
import { DataTableToolbar as UiSdkDataTableToolbar } from "@/registry/bases/ui-sdk/components/data-table/data-table-toolbar";
import * as uiSdkHooks from "@/registry/bases/ui-sdk/hooks/use-data-table";
import * as uiSdkUrlHooks from "@/registry/bases/ui-sdk/hooks/use-data-table-url-state";

vi.mock("@/registry/bases/aria/ui/direction", () => ({
  useDirection: () => "ltr",
}));
vi.mock("@/registry/bases/base/ui/direction", () => ({
  useDirection: () => "ltr",
}));
vi.mock("@/registry/bases/ui-sdk/ui/direction", () => ({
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

const bases = [
  {
    name: "radix",
    DataTable: RadixDataTable,
    DataTableToolbar: RadixDataTableToolbar,
    hooks: radixHooks,
    urlHooks: radixUrlHooks,
    tableRole: "table",
  },
  {
    name: "base",
    DataTable: BaseDataTable,
    DataTableToolbar: BaseDataTableToolbar,
    hooks: baseHooks,
    urlHooks: baseUrlHooks,
    tableRole: "table",
  },
  {
    name: "ui-sdk",
    DataTable: UiSdkDataTable,
    DataTableToolbar: UiSdkDataTableToolbar,
    hooks: uiSdkHooks,
    urlHooks: uiSdkUrlHooks,
    tableRole: "table",
  },
  {
    name: "aria",
    DataTable: AriaDataTable,
    DataTableToolbar: AriaDataTableToolbar,
    hooks: ariaHooks,
    urlHooks: ariaUrlHooks,
    tableRole: "grid",
  },
] as const;

type Base = (typeof bases)[number];

const tasks: Task[] = Array.from({ length: 6 }, (_, index) => ({
  id: `${index + 1}`,
  title: `Task ${index + 1}`,
  status: index % 2 === 0 ? "todo" : "done",
}));

const config = createDataTableConfig<Task>()({
  columns: {
    title: { variant: "text" },
    status: { variant: "select" },
  },
  defaultPageSize: 2,
  pageSizeOptions: [2, 10],
  enableGlobalFilter: true,
});

const columnHelper = createColumnHelper<DataTableFeatures, Task>();
const columns = columnHelper.columns([
  columnHelper.accessor("title", { id: "title", header: "Title" }),
  columnHelper.accessor("status", { id: "status", header: "Status" }),
]);

type Query = InferDataTableQuery<typeof config>;
type TaskTable = ReturnType<typeof radixHooks.useDataTable<Task>>["table"];

interface AsyncProps {
  data: Task[] | undefined;
  rowCount?: number;
  isFetching?: boolean;
  error?: unknown;
  onRetry?: () => void;
}

describe.each(bases)("useDataTable async states ($name)", (ui) => {
  afterEach(async () => {
    vi.useRealTimers();
    await virtual.stop();
  });

  it("shows a busy table with a disabled pager before the first rows", () => {
    renderAsync(ui, { data: undefined });

    expect(getTable(ui).getAttribute("aria-busy")).toBe("true");
    expect(screen.queryByText("Task 1")).toBeNull();
    expect(getIsDisabled(getPagerButton("Go to next page"))).toBe(true);
  });

  it("keeps the rows on screen and busy while a request for the same rows runs", () => {
    const { rerender } = renderAsync(ui, {
      data: tasks.slice(0, 2),
      rowCount: 6,
    });
    expect(getTable(ui).getAttribute("aria-busy")).toBe("false");

    rerender({ data: tasks.slice(0, 2), rowCount: 6, isFetching: true });

    expect(getTable(ui).getAttribute("aria-busy")).toBe("true");
    expect(screen.getByText("Task 1")).toBeDefined();
  });

  it.each([
    {
      name: "search",
      type: (table: TaskTable, text: string) => table.setGlobalFilter(text),
    },
    {
      name: "a text filter",
      type: (table: TaskTable, text: string) =>
        table.getColumn("title")?.setFilterValue(text),
    },
  ])("dims the rows for a request but not while $name waits", ({ type }) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const props = { data: tasks.slice(0, 2), rowCount: 6 };
    const { rerender, getInstance } = renderAsync(ui, props);

    act(() => type(getInstance(), "T"));
    expect(getTable(ui).getAttribute("aria-busy")).toBe("true");
    expect(getIsDimmed(ui)).toBe(false);

    advance(300);
    rerender({ ...props, isFetching: true });
    expect(getIsDimmed(ui)).toBe(true);

    act(() => type(getInstance(), "Ta"));
    expect(getIsDimmed(ui)).toBe(true);

    rerender({ ...props, isFetching: false });
    expect(getTable(ui).getAttribute("aria-busy")).toBe("true");
    expect(getIsDimmed(ui)).toBe(false);
  });

  it("keeps the rows of a failed refresh dimmed while typed text waits", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { getInstance } = renderAsync(ui, {
      data: tasks.slice(0, 2),
      rowCount: 6,
      error: new Error("Server is down."),
    });
    expect(getIsDimmed(ui)).toBe(true);

    act(() => getInstance().setGlobalFilter("T"));

    expect(getInstance().options.status).toBe("refreshing");
    expect(getIsDimmed(ui)).toBe(true);
  });

  it("dims the rows for a refreshing status set without isFetching", () => {
    function Harness() {
      const table = useTable({
        features: dataTableFeatures,
        columns,
        data: tasks,
        status: "refreshing",
      });
      return <ui.DataTable aria-label="Tasks" table={table} />;
    }
    render(<Harness />);

    expect(getIsDimmed(ui)).toBe(true);
  });

  it("shows skeleton rows while the data is undefined, even after rows", () => {
    const { rerender } = renderAsync(ui, {
      data: tasks.slice(0, 2),
      rowCount: 6,
    });

    rerender({ data: undefined });

    expect(screen.queryByText("Task 1")).toBeNull();
    expect(getTable(ui).getAttribute("aria-busy")).toBe("true");
  });

  it("shows the notice over no rows when a new query fails", () => {
    const { rerender } = renderAsync(ui, {
      data: tasks.slice(0, 2),
      rowCount: 6,
    });

    rerender({ data: undefined, error: new Error("Server is down.") });

    expect(screen.getByRole("alert").textContent).toBe("Server is down.");
    expect(screen.getByText("No rows loaded.")).toBeDefined();
  });

  it("dims the rows a data source keeps and the notice stays while retrying", () => {
    const error = new Error("Server is down.");
    const onRetry = vi.fn();
    const rows = tasks.slice(0, 2);
    const { rerender } = renderAsync(ui, { data: rows, rowCount: 6, onRetry });
    rerender({ data: rows, rowCount: 6, error, onRetry });
    expect(getTable(ui).querySelector("tbody")?.className).toMatch(
      /opacity-60/,
    );
    expect(screen.getByText(/Page 1/).textContent).toMatch(/Page 1\s*of 3/);

    rerender({ data: rows, rowCount: 6, error, isFetching: true, onRetry });
    expect(screen.getByText("Server is down.")).toBeDefined();
    expect(getIsDisabled(screen.getByRole("button", { name: "Retry" }))).toBe(
      true,
    );

    rerender({ data: tasks.slice(2, 4), rowCount: 6, onRetry });
    expect(screen.queryByText("Server is down.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("shows the notice with Retry disabled when it mounts failed and fetching", () => {
    renderAsync(ui, {
      data: undefined,
      error: new Error("Server is down."),
      isFetching: true,
      onRetry: vi.fn(),
    });

    expect(screen.getByText("Server is down.")).toBeDefined();
    expect(getIsDisabled(screen.getByRole("button", { name: "Retry" }))).toBe(
      true,
    );
  });

  it("drops the notice when a request for another query starts", () => {
    const rows = tasks.slice(0, 2);
    const { rerender } = renderAsync(ui, {
      data: rows,
      rowCount: 6,
      error: new Error("Page 2 failed."),
      onRetry: vi.fn(),
    });

    rerender({ data: rows, rowCount: 6, isFetching: true, onRetry: vi.fn() });

    expect(screen.queryByText("Page 2 failed.")).toBeNull();
  });

  it("disables Next when the first request fails and the total is unknown", () => {
    renderAsync(ui, { data: undefined, error: new Error("Nope.") });

    expect(getIsDisabled(getPagerButton("Go to next page"))).toBe(true);
  });

  it("calls onRetry and moves focus to the table frame", () => {
    const onRetry = vi.fn();
    renderAsync(ui, { data: undefined, error: new Error("Nope."), onRetry });

    const retry = screen.getByRole("button", { name: "Retry" });
    retry.focus();
    fireEvent.click(retry);

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.contains(getTable(ui))).toBe(true);
  });

  it("moves focus to the table frame when a failed page change disables Next", () => {
    const rows = tasks.slice(0, 2);
    const { rerender } = renderAsync(ui, { data: rows, rowCount: 6 });
    getPagerButton("Go to next page").focus();

    rerender({ data: undefined, error: new Error("Server is down.") });

    expect(getIsDisabled(getPagerButton("Go to next page"))).toBe(true);
    expect(document.activeElement).toBe(
      document.querySelector('[data-slot="data-table-frame"]'),
    );
  });

  it.each([
    ["inside", true],
    ["outside", false],
  ])(
    "moves focus to the table frame after Reset, with the toolbar %s the table",
    (_, isInside) => {
      const { hooks } = ui;
      const tableRef: {
        current?: ReturnType<typeof radixHooks.useDataTable<Task>>["table"];
      } = {};

      function Harness() {
        const [query, setQuery] = React.useState<Query>(config.defaultQuery);
        const { table } = hooks.useDataTable({
          queryState: { config, query, onQueryChange: setQuery },
          columns,
          data: tasks.slice(0, 2),
          rowCount: 6,
        });
        tableRef.current = table;
        const toolbar = <ui.DataTableToolbar table={table} />;
        return (
          <>
            {isInside ? null : toolbar}
            <ui.DataTable aria-label="Tasks" table={table}>
              {isInside ? toolbar : null}
            </ui.DataTable>
          </>
        );
      }

      render(<Harness />);
      act(() =>
        tableRef.current?.setColumnFilters([{ id: "status", value: ["todo"] }]),
      );
      fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));

      expect(document.activeElement).toBe(
        document.querySelector('[data-slot="data-table-frame"]'),
      );
    },
  );

  it("speaks an error once, and the result count only after loading settles", async () => {
    const { rerender } = renderAsync(ui, { data: undefined, rowCount: 6 });
    await virtual.start({ container: document.body });
    await virtual.clearSpokenPhraseLog();

    rerender({ data: tasks.slice(0, 2), rowCount: 6 });
    await wait(600);
    expect(getResultStatus()).toBe("");

    rerender({ data: tasks.slice(0, 2), rowCount: 6, isFetching: true });
    await wait(600);
    expect(getResultStatus()).toBe("");

    rerender({ data: undefined, rowCount: 6, error: new Error("Boom.") });
    await wait(50);
    rerender({ data: undefined, rowCount: 6, error: new Error("Boom.") });
    await wait(50);

    const log = await virtual.spokenPhraseLog();
    expect(log.filter((phrase) => phrase.startsWith("assertive: "))).toEqual([
      "assertive: Boom.",
    ]);
    expect(log.filter((phrase) => /^polite: \S/.test(phrase))).toEqual([]);
  });
});

describe.each(bases)(
  "useDataTable without the React Compiler ($name)",
  (ui) => {
    it("re-renders with rows rebuilt on every render", () => {
      function Harness({ revision }: { revision: number }) {
        "use no memo";
        const { table } = ui.hooks.useDataTable({
          columns,
          data: tasks.map((task) => ({ ...task, title: task.title })),
        });
        return <ui.DataTable aria-label={`Tasks ${revision}`} table={table} />;
      }

      const { rerender } = render(<Harness revision={0} />);
      rerender(<Harness revision={1} />);
      rerender(<Harness revision={2} />);

      expect(screen.getByText("Task 1")).toBeDefined();
    });
  },
);

describe.each(bases)("useDataTable without a config ($name)", ({ hooks }) => {
  it("stays on the page when a row is edited or deleted", async () => {
    const app = renderLocal(hooks);
    act(() => app.getTable().setPageIndex(1));

    app.setData(tasks.map((task) => ({ ...task, title: `${task.title}!` })));
    await flushMicrotasks();
    expect(app.getTable().state.pagination.pageIndex).toBe(1);

    app.setData(tasks.slice(1));
    await flushMicrotasks();
    expect(app.getTable().state.pagination.pageIndex).toBe(1);
  });

  it("keeps the next page when the app rebuilds the rows on every render", async () => {
    const app = renderLocal(hooks, { isRebuilt: true });

    act(() => app.getTable().nextPage());
    await flushMicrotasks();

    expect(app.getTable().state.pagination.pageIndex).toBe(1);
  });

  it("goes back to page 1 when sorting or filters change the rows", async () => {
    const app = renderLocal(hooks);
    const changes = [
      () => app.getTable().setSorting([{ id: "title", desc: true }]),
      () => app.getTable().setColumnFilters([{ id: "title", value: "Task" }]),
      () => app.getTable().setGlobalFilter("Task"),
      () => app.getTable().setJoinOperator("or"),
    ];

    for (const change of changes) {
      act(() => app.getTable().setPageIndex(1));
      act(change);
      await flushMicrotasks();
      expect(app.getTable().state.pagination.pageIndex).toBe(0);
    }
  });

  it("moves to the last page when the current page loses its rows", async () => {
    const app = renderLocal(hooks);
    act(() => app.getTable().setPageIndex(2));

    app.setData(tasks.slice(0, 4));
    await flushMicrotasks();
    expect(app.getTable().state.pagination.pageIndex).toBe(1);

    app.setData(tasks.slice(0, 1));
    await flushMicrotasks();
    expect(app.getTable().getRowModel().rows).toHaveLength(1);
  });

  it("keeps the first page an app starts on", async () => {
    const app = renderLocal(hooks, { pageIndex: 2 });
    await flushMicrotasks();

    expect(app.getTable().state.pagination.pageIndex).toBe(2);
  });
});

describe("useDataTable with a controlled query", () => {
  afterEach(() => vi.useRealTimers());

  it("calls onQueryChange once for 13 typed keys", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { queries, getTable } = renderControlled();

    typeTitle(getTable, "refactor grid");
    expect(queries).toHaveLength(0);
    expect(getTable().getColumn("title")?.getFilterValue()).toBe(
      "refactor grid",
    );

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(queries.map((query) => query.filters[0]?.value)).toEqual([
      "refactor grid",
    ]);
  });

  it("writes the URL once for 13 typed keys", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    const tableRef: {
      current?: ReturnType<typeof radixHooks.useDataTable<Task>>["table"];
    } = {};

    function Harness() {
      const { query, onQueryChange } =
        radixUrlHooks.useDataTableUrlState(config);
      const { table } = radixHooks.useDataTable({
        queryState: { config, query, onQueryChange },
        columns,
        data: tasks.slice(0, 2),
        rowCount: 6,
      });
      tableRef.current = table;
      return null;
    }

    render(
      <NuqsTestingAdapter
        hasMemory
        searchParams="?page=2"
        onUrlUpdate={onUrlUpdate}
      >
        <Harness />
      </NuqsTestingAdapter>,
    );
    typeTitle(() => {
      if (!tableRef.current) throw new Error("Table did not render");
      return tableRef.current;
    }, "refactor grid");
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(onUrlUpdate).toHaveBeenCalledTimes(1);
    expect(onUrlUpdate.mock.calls[0]?.[0].queryString).toBe(
      "?title=refactor+grid",
    );
  });

  it("applies select filters, pages and sorting at once", () => {
    const { queries, getTable } = renderControlled();

    act(() => getTable().getColumn("status")?.setFilterValue(["done"]));
    act(() => getTable().nextPage());
    act(() => getTable().setSorting([{ id: "title", desc: true }]));

    expect(
      queries.map((query) => [
        query.page,
        query.filters[0]?.value,
        query.sorting[0]?.id,
      ]),
    ).toEqual([
      [1, ["done"], undefined],
      [2, ["done"], undefined],
      [1, ["done"], "title"],
    ]);
  });

  it("sends a typed filter and the next page click as one query", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { queries, getTable } = renderControlled();

    act(() => getTable().setColumnFilters([{ id: "title", value: "Task" }]));
    act(() => getTable().nextPage());
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(
      queries.map((query) => [query.page, query.filters[0]?.value]),
    ).toEqual([[2, "Task"]]);
  });

  it("shows page 1 as refreshing while a typed filter waits", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { getTable } = renderControlled({ page: 3 });
    expect(getTable().state.pagination.pageIndex).toBe(2);

    act(() => getTable().setColumnFilters([{ id: "title", value: "Task" }]));

    expect(getTable().state.pagination.pageIndex).toBe(0);
    expect(getTable().options.status).toBe("refreshing");
  });

  it("leaves the query alone when one event types and clears the search", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { queries, getTable } = renderControlled();

    act(() => {
      getTable().setGlobalFilter("temp");
      getTable().setGlobalFilter("");
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(queries).toHaveLength(0);
    expect(getTable().state.globalFilter).toBe("");
  });

  it("drops a typed edit when the query changes from outside", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { queries, getTable, setQuery } = renderControlled();

    act(() => getTable().setColumnFilters([{ id: "title", value: "Task" }]));
    act(() => setQuery({ ...config.defaultQuery, page: 3 }));
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(queries).toHaveLength(0);
    expect(getTable().state.columnFilters).toEqual([]);
    expect(getTable().state.pagination.pageIndex).toBe(2);
  });

  it.each(bases)("keeps setPageIndex within the last page ($name)", (ui) => {
    const { queries, getTable } = renderControlled({}, { hooks: ui.hooks });

    act(() => getTable().setPageIndex(998));

    expect(queries.map((query) => query.page)).toEqual([3]);
  });

  it.each(bases)(
    "counts pages with a page size set in the same event ($name)",
    (ui) => {
      const { getQuery, getTable } = renderControlled(
        { perPage: 10 },
        { hooks: ui.hooks },
      );

      act(() => {
        getTable().setPageSize(2);
        getTable().setPageIndex(2);
      });

      expect(getQuery()).toMatchObject({ page: 3, perPage: 2 });
    },
  );

  it("keeps a page past the end that has rows and goes back to the last page", () => {
    const { queries, getTable } = renderControlled({ page: 9 });

    expect(getTable().state.pagination.pageIndex).toBe(8);
    expect(queries).toHaveLength(0);

    act(() => getTable().previousPage());

    expect(queries.map((query) => query.page)).toEqual([3]);
  });

  it("keeps typed text while the app commits the query later", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { queries, getTable } = renderControlled({}, { commitDelay: 100 });

    typeTitle(getTable, "abc");
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(getTable().state.columnFilters[0]?.value).toBe("abc");

    act(() => getTable().setColumnFilters([{ id: "title", value: "abcd" }]));
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(getTable().state.columnFilters[0]?.value).toBe("abcd");
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(queries.map((query) => query.filters[0]?.value)).toEqual([
      "abc",
      "abcd",
    ]);
    expect(getTable().state.columnFilters[0]?.value).toBe("abcd");
  });

  it("drops a committed change when the app goes back to the query before it", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { getTable, setQuery } = renderControlled({}, { commitDelay: 100 });

    act(() => getTable().setSorting([{ id: "title", desc: true }]));
    act(() => {
      vi.advanceTimersByTime(100);
    });
    act(() => setQuery(config.defaultQuery));

    expect(getTable().state.sorting).toEqual(config.defaultQuery.sorting);
  });

  it("follows an outside change after the app commits only the last query", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { getTable, setQuery } = renderControlled(
      {},
      { commitDelay: 100, isLatestOnly: true },
    );

    act(() => getTable().nextPage());
    act(() => getTable().previousPage());
    act(() => {
      vi.advanceTimersByTime(200);
    });
    act(() => setQuery({ ...config.defaultQuery, page: 2 }));
    advance(1000);

    expect(getTable().state.pagination.pageIndex).toBe(1);
  });

  it("follows an outside change after a repeated sort", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { getTable, setQuery } = renderControlled(
      {},
      { commitDelay: 100, isLatestOnly: true },
    );
    const ascending: Query["sorting"] = [{ id: "title", desc: false }];
    const descending: Query["sorting"] = [{ id: "title", desc: true }];

    act(() => getTable().setSorting(ascending));
    act(() => getTable().setSorting(descending));
    act(() => getTable().setSorting(ascending));
    advance(1000);
    act(() => setQuery({ ...config.defaultQuery, sorting: descending }));

    expect(getTable().state.sorting).toEqual(descending);
  });

  it("builds a page change on a sort the app has not committed yet", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { queries, getTable } = renderControlled({}, { commitDelay: 100 });

    act(() => getTable().setSorting([{ id: "title", desc: true }]));
    act(() => getTable().nextPage());
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(queries.at(-1)).toMatchObject({
      page: 2,
      sorting: [{ id: "title", desc: true }],
    });
  });

  it("applies an operator change on a typed filter at once", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { queries, getTable } = renderControlled();

    typeTitle(getTable, "bug");
    act(() => {
      vi.advanceTimersByTime(300);
    });
    act(() =>
      getTable().setColumnFilters((filters) =>
        filters.map((filter) => ({ ...filter, operator: "notILike" })),
      ),
    );

    expect(queries.map((query) => query.filters[0]?.operator)).toEqual([
      "iLike",
      "notILike",
    ]);
  });

  it("keeps the page when filters only change order", () => {
    const titleFilter = {
      id: "title",
      value: "bug",
      variant: "text",
      operator: "iLike",
      filterId: "bug",
    } as const satisfies Query["filters"][number];
    const { queries, getTable } = renderControlled({
      page: 2,
      filters: [titleFilter, doneFilter],
    });

    act(() => getTable().setColumnFilters([doneFilter, titleFilter]));

    expect(queries.map((query) => query.page)).toEqual([2]);
  });

  it("keeps the query an app sets while the rows are for another one", () => {
    const { queries, getQuery, setQuery } = renderControlled();

    act(() =>
      setQuery({ ...config.defaultQuery, filters: [doneFilter], page: 4 }),
    );

    expect(getQuery().page).toBe(4);
    expect(queries).toHaveLength(0);
  });

  it("works with a query parsed again from a search string on every render", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const searches: string[] = [];
    let renders = 0;
    const tableRef: {
      current?: ReturnType<typeof radixHooks.useDataTable<Task>>["table"];
    } = {};

    function Harness() {
      renders++;
      const [search, setSearch] = React.useState("?page=2");
      const { table } = radixHooks.useDataTable({
        queryState: {
          config,
          query: config.parse(search),
          onQueryChange: (next) => {
            const nextSearch = config.serialize(next);
            searches.push(nextSearch);
            setSearch(nextSearch);
          },
        },
        columns,
        data: tasks.slice(0, 2),
        rowCount: 6,
      });
      tableRef.current = table;
      return null;
    }

    render(<Harness />);
    const getRouterTable = () => {
      if (!tableRef.current) throw new Error("Table did not render");
      return tableRef.current;
    };
    typeTitle(getRouterTable, "bug");
    act(() => {
      vi.advanceTimersByTime(300);
    });
    act(() => getRouterTable().setSorting([{ id: "title", desc: true }]));

    expect(searches).toEqual(["?title=bug", "?sort=title.desc&title=bug"]);
    expect(renders).toBeLessThan(20);
  });
});

describe.each(bases)(
  "useDataTable while the app commits late ($name)",
  ({ hooks }) => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    });
    afterEach(() => vi.useRealTimers());

    it("never shows a page the user already left", () => {
      const app = renderControlled({}, { hooks, commitDelay: 200 });

      act(() => app.getTable().nextPage());
      advance(50);
      act(() => app.getTable().previousPage());
      advance(2000);

      expect(app.queries.map((query) => query.page)).toEqual([2, 1]);
      expect(app.getQuery().page).toBe(1);
      expect(app.shownPages).toEqual([1, 2, 1]);
    });

    it("stays on the last page picked while earlier ones commit", () => {
      const app = renderControlled({}, { hooks, commitDelay: 200 });

      act(() => app.getTable().nextPage());
      advance(50);
      act(() => app.getTable().nextPage());
      advance(50);
      act(() => app.getTable().previousPage());
      advance(2000);

      expect(app.queries.map((query) => query.page)).toEqual([2, 3, 2]);
      expect(app.getQuery().page).toBe(2);
      expect(app.shownPages).toEqual([1, 2, 3, 2]);
    });

    it("keeps typed text while pages the user left commit", () => {
      const app = renderControlled({}, { hooks, commitDelay: 1000 });

      act(() => app.getTable().nextPage());
      act(() => app.getTable().previousPage());
      act(() => app.getTable().setGlobalFilter("bug"));
      advance(300);
      for (let elapsed = 0; elapsed < 3000; elapsed += 100) {
        advance(100);
        expect(app.getTable().state.globalFilter).toBe("bug");
        expect(app.getTable().state.pagination.pageIndex).toBe(0);
      }

      expect(app.getQuery().globalFilter).toBe("bug");
    });

    it("follows an app that answers two page changes with an earlier page", () => {
      const app = renderControlled(
        {},
        { hooks, commitDelay: 100, isLatestOnly: true, maxPage: 2 },
      );

      act(() => app.getTable().nextPage());
      act(() => app.getTable().nextPage());
      advance(100);
      expect(app.getQuery().page).toBe(2);
      expect(app.getTable().options.status).toBe("refreshing");
      expect(app.getTable().options.isFetching).toBe(true);
      advance(800);

      expect(app.shownPages).toEqual([1, 2, 3, 2]);
      expect(app.getTable().options.status).toBe("idle");
    });

    it("keeps typed text when the app returns the filters in another order", () => {
      const app = renderControlled({}, { hooks, commitDelay: 200 });

      act(() => app.getTable().getColumn("status")?.setFilterValue(["done"]));
      advance(1000);
      act(() => app.getTable().getColumn("title")?.setFilterValue("ab"));
      advance(300);
      act(() => app.getTable().getColumn("title")?.setFilterValue("abc"));
      for (let elapsed = 0; elapsed < 1000; elapsed += 100) {
        advance(100);
        expect(app.getTable().getColumn("title")?.getFilterValue()).toBe("abc");
      }

      expect(app.getQuery().filters.map((filter) => filter.value)).toEqual([
        ["done"],
        "abc",
      ]);
    });

    it("starts from the app's query after the app resets it", () => {
      const app = renderControlled({}, { hooks });

      act(() => app.getTable().setSorting([{ id: "title", desc: true }]));
      act(() => app.getTable().getColumn("status")?.setFilterValue(["done"]));
      act(() => app.setQuery(config.defaultQuery));
      act(() => app.getTable().nextPage());
      expect(app.getQuery()).toEqual({ ...config.defaultQuery, page: 2 });

      act(() => app.setQuery(config.defaultQuery));
      act(() => app.getTable().getColumn("title")?.setFilterValue("bug"));
      advance(300);
      expect(app.getQuery().filters.map((filter) => filter.id)).toEqual([
        "title",
      ]);
    });

    it("keeps a sort made just before typing is sent", () => {
      const app = renderControlled({}, { hooks });

      act(() => app.getTable().setGlobalFilter("bug"));
      act(() => {
        app.getTable().setSorting([{ id: "title", desc: true }]);
        vi.advanceTimersByTime(300);
      });
      advance(300);

      expect(app.queries).toHaveLength(1);
      expect(app.getQuery()).toMatchObject({
        globalFilter: "bug",
        sorting: [{ id: "title", desc: true }],
      });
    });

    it("waits for a slow newer commit while the app is fetching", () => {
      const app = renderControlled(
        {},
        { hooks, commitDelay: 2000, isFetching: true },
      );

      act(() => app.getTable().nextPage());
      advance(1500);
      act(() => app.getTable().nextPage());
      advance(2000);
      act(() => app.setIsFetching(false));
      advance(2000);

      expect(app.shownPages).toEqual([1, 2, 3]);
    });
  },
);

describe.each(bases)(
  "useDataTable when onQueryChange returns a promise ($name)",
  ({ hooks }) => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    });
    afterEach(() => vi.useRealTimers());

    it("counts as fetching from sending typed text until its promise settles", async () => {
      const app = renderAnswering(hooks);

      act(() => app.getTable().setGlobalFilter("bug"));
      expect(app.getTable().options.status).toBe("refreshing");
      expect(app.getTable().options.isFetching).toBe(false);

      advance(300);
      expect(app.queries).toHaveLength(1);
      expect(app.getTable().options.isFetching).toBe(true);

      await app.settle(0);
      expect(app.getTable().options.isFetching).toBe(false);
    });

    it("goes back to page 3 when the app answers page 4 with page 3", async () => {
      const app = renderAnswering(hooks, { page: 3 });

      act(() => app.getTable().nextPage());
      advance(5000);
      expect(app.getPage()).toBe(4);
      expect(app.getTable().options.status).toBe("refreshing");

      await app.settle(0);
      expect(app.getPage()).toBe(3);
      expect(app.getTable().options.status).toBe("idle");
    });

    it("keeps the last change past other commits until its own promise settles", async () => {
      const app = renderAnswering(hooks);

      act(() => app.getTable().nextPage());
      act(() => app.getTable().nextPage());
      act(() => app.setQuery({ ...config.defaultQuery, page: 2 }));
      advance(5000);
      expect(app.getPage()).toBe(3);
      act(() => app.setQuery({ ...config.defaultQuery, page: 5 }));
      expect(app.getPage()).toBe(3);

      await app.settle(1, 2);
      expect(app.shownPages).toEqual([1, 2, 3, 2]);
    });

    it("ignores an older promise and follows the newest one, in either order", async () => {
      const app = renderAnswering(hooks, { page: 3 });

      act(() => app.getTable().nextPage());
      act(() => app.getTable().nextPage());
      await app.settle(0);
      expect(app.getPage()).toBe(5);
      await app.settle(1);
      expect(app.getPage()).toBe(3);

      act(() => app.getTable().nextPage());
      act(() => app.getTable().nextPage());
      await app.settle(3);
      expect(app.getPage()).toBe(3);
      await app.settle(2);
      expect(app.getPage()).toBe(3);
      expect(app.shownPages).toEqual([3, 4, 5, 3, 4, 5, 3]);
    });

    it("follows the app's query after a rejection and leaves the error to the app", async () => {
      const app = renderAnswering(hooks);
      const errors = await collectUnhandledRejections(async () => {
        act(() => app.getTable().setSorting([{ id: "title", desc: true }]));
        await app.reject(0, new Error("Offline."));
      });

      expect(app.getTable().state.sorting).toEqual([]);
      expect(errors).toEqual([new Error("Offline.")]);
    });

    it("keeps working when a promise never settles", async () => {
      const app = renderAnswering(hooks);

      act(() => app.getTable().nextPage());
      act(() => app.setQuery({ ...config.defaultQuery, page: 2 }));
      expect(app.getTable().options.status).toBe("idle");
      act(() => app.setQuery(config.defaultQuery));
      expect(app.getPage()).toBe(1);

      act(() => app.getTable().nextPage());
      advance(60_000);
      expect(app.getPage()).toBe(2);
      act(() => app.getTable().nextPage());
      await app.settle(2);
      expect(app.getPage()).toBe(1);
    });

    it("keeps text typed while an earlier search settles", async () => {
      const app = renderAnswering(hooks);

      act(() => app.getTable().setGlobalFilter("ab"));
      advance(300);
      act(() => app.getTable().setGlobalFilter("abc"));
      await app.settle(0);
      expect(app.getTable().state.globalFilter).toBe("abc");
      advance(300);
      expect(app.queries.map((query) => query.globalFilter)).toEqual([
        "ab",
        "abc",
      ]);

      await app.settle(1);
      expect(app.getTable().state.globalFilter).toBe("");
    });

    it("follows an outside change while the promise for an undone change is open", () => {
      const app = renderAnswering(hooks);

      act(() => {
        app.getTable().nextPage();
        app.getTable().previousPage();
      });
      act(() => app.setQuery({ ...config.defaultQuery, page: 5 }));

      expect(app.getPage()).toBe(5);
      expect(app.getTable().options.status).toBe("idle");
    });

    it("settles a change made while the answer to an earlier one renders", async () => {
      const app = renderAnswering(hooks);

      act(() => app.getTable().setSorting([{ id: "title", desc: true }]));
      act(() => app.getTable().setGlobalFilter("a"));
      await act(async () => {
        app.answers[0]?.resolve();
        await app.answers[0]?.promise;
        await Promise.resolve();
        app.getTable().setGlobalFilter("");
      });

      expect(app.getTable().state.sorting).toEqual([]);
      expect(app.getTable().options.status).toBe("idle");
    });

    it("keeps a change the handler makes to the table while saving", () => {
      const ref: {
        table?: ReturnType<typeof radixHooks.useDataTable<Task>>["table"];
        query?: Query;
      } = {};

      function Harness() {
        const [query, setQuery] = React.useState<Query>(config.defaultQuery);
        ref.query = query;
        ref.table = hooks.useDataTable({
          queryState: {
            config,
            query,
            onQueryChange: (next) => {
              setQuery(next);
              if (next.page === 1) ref.table?.setPageIndex(4);
            },
          },
          columns,
          data: tasks.slice(0, 2),
          rowCount: 20,
        }).table;
        return null;
      }

      render(<Harness />);
      act(() => ref.table?.setSorting([{ id: "title", desc: true }]));

      expect(ref.query).toMatchObject({
        page: 5,
        sorting: [{ id: "title", desc: true }],
      });
    });

    it("keeps text typed just before the app answers a page change", async () => {
      const app = renderAnswering(hooks);

      act(() => app.getTable().nextPage());
      act(() => app.getTable().nextPage());
      act(() => app.getTable().setGlobalFilter("bug"));
      await app.settle(1, 5);
      expect(app.getTable().state.globalFilter).toBe("bug");
      advance(300);

      expect(app.queries.at(-1)).toMatchObject({
        page: 1,
        globalFilter: "bug",
      });
    });

    it("sends typed text without the change the app refused", async () => {
      const app = renderAnswering(hooks);

      act(() => app.getTable().setColumnFilters([doneFilter]));
      act(() =>
        app
          .getTable()
          .setColumnFilters([doneFilter, { id: "title", value: "bug" }]),
      );
      act(() => app.getTable().setGlobalFilter("grid"));
      await collectUnhandledRejections(async () => {
        await app.reject(0, new Error("Offline."));
      });
      expect(app.getTable().state.globalFilter).toBe("grid");
      advance(300);

      expect(app.queries).toHaveLength(2);
      expect(app.queries[1]).toMatchObject({
        globalFilter: "grid",
        filters: [{ id: "title", value: "bug" }],
      });
    });

    it("goes back to page 1 when typing ends on the text already sent", async () => {
      const app = renderAnswering(hooks, { globalFilter: "bug" });

      act(() => app.getTable().nextPage());
      act(() => app.getTable().setGlobalFilter("bugs"));
      act(() => app.getTable().setGlobalFilter("bug"));
      act(() =>
        app.setQuery({ ...config.defaultQuery, page: 2, globalFilter: "bug" }),
      );
      await app.settle(0);

      expect(app.getPage()).toBe(1);
      expect(app.getTable().state.globalFilter).toBe("bug");
    });

    it("keeps a change the app hasn't answered when another query lands while typing", () => {
      const app = renderAnswering(hooks);
      const sorting = [{ id: "title" as const, desc: true }];

      act(() => app.getTable().setSorting(sorting));
      act(() => app.getTable().setGlobalFilter("bug"));
      act(() => app.setQuery({ ...config.defaultQuery, perPage: 10 }));
      expect(app.getTable().state.sorting).toEqual(sorting);
      act(() => app.setQuery({ ...config.defaultQuery, perPage: 10, sorting }));
      expect(app.getTable().state.globalFilter).toBe("bug");
      advance(300);

      expect(app.queries.at(-1)).toMatchObject({
        sorting,
        globalFilter: "bug",
      });
    });

    it("sends typed text on top of an outside change made while a promise is open", () => {
      const app = renderAnswering(hooks);
      const sorting = [{ id: "title" as const, desc: true }];

      act(() => app.getTable().setSorting(sorting));
      act(() => app.getTable().setGlobalFilter("bug"));
      act(() => app.setQuery({ ...config.defaultQuery, sorting }));
      act(() => app.setQuery(config.defaultQuery));
      expect(app.getTable().state.globalFilter).toBe("bug");
      expect(app.getTable().state.sorting).toEqual([]);
      advance(300);

      expect(app.queries.at(-1)).toEqual({
        ...config.defaultQuery,
        globalFilter: "bug",
      });
    });

    it("does nothing when it unmounts before the promise settles", async () => {
      const onError = vi.spyOn(console, "error");
      const app = renderAnswering(hooks);

      act(() => app.getTable().nextPage());
      app.unmount();
      await app.settle(0);

      expect(app.shownPages).toEqual([1, 2]);
      expect(onError).not.toHaveBeenCalled();
      onError.mockRestore();
    });
  },
);

interface PagedState {
  data?: Task[];
  rowCount?: number;
  isFetching?: boolean;
  error?: unknown;
  filters?: Query["filters"][number][];
}

describe.each(bases)(
  "useDataTable on a page that no longer exists ($name)",
  ({ hooks, urlHooks }) => {
    const replace = { replace: true };

    it.each<[string, PagedState, number, number]>([
      ["rows are deleted", { data: tasks.slice(0, 4) }, 2, 2],
      ["new data has fewer rows", { data: tasks.slice(5) }, 1, 1],
      ["every row is gone", { data: [] }, 1, 0],
      ["a filter leaves fewer rows", { filters: [doneFilter] }, 2, 1],
    ])("moves a client table once when %s", (_, change, page, shownRows) => {
      const app = renderPaged(hooks, { mode: "client", page: 3, data: tasks });

      app.update(change);

      expect(app.onQueryChange).toHaveBeenCalledTimes(1);
      expect(app.onQueryChange.mock.calls[0]).toEqual([
        expect.objectContaining({ page }),
        replace,
      ]);
      expect(app.getPage()).toBe(page);
      expect(app.getTable().getRowModel().rows).toHaveLength(shownRows);
    });

    it("moves again each time the page is lost", () => {
      const app = renderPaged(hooks, { mode: "client", page: 3, data: tasks });

      app.update({ data: tasks.slice(0, 4) });
      app.update({ data: tasks });
      app.act((table) => table.setPageIndex(2));
      app.update({ data: tasks.slice(0, 4) });

      expect(app.onQueryChange.mock.calls.map(([query]) => query.page)).toEqual(
        [2, 3, 2],
      );
      expect(app.onQueryChange.mock.calls[1]?.[1]).toBeUndefined();
      expect(app.getPage()).toBe(2);
    });

    it.each<[string, { mode?: "client" }, PagedState, PagedState]>([
      [
        "client",
        { mode: "client" },
        { data: tasks.slice(0, 4) },
        { data: tasks.slice(0, 4) },
      ],
      [
        "server",
        {},
        { data: [], rowCount: 4 },
        { data: tasks.slice(2, 4), rowCount: 4 },
      ],
    ])(
      "moves a %s table again when the app returns to the lost page",
      (_, options, lost, found) => {
        const app = renderPaged(hooks, { ...options, page: 3, ...lost });
        expect(app.getPage()).toBe(2);
        app.update(found);

        app.setPage(3, { ...lost, isFetching: true });
        app.update({ isFetching: false });

        expect(app.getPage()).toBe(2);
        expect(app.onQueryChange).toHaveBeenCalledTimes(2);
      },
    );

    it("moves a server table that reuses one empty array", () => {
      const noRows: Task[] = [];
      const app = renderPaged(hooks, { page: 1, data: noRows, rowCount: 0 });

      app.setPage(3, { isFetching: true });
      app.update({ rowCount: 4, isFetching: false });

      expect(app.getPage()).toBe(2);
    });

    it("waits for loading and fetching to end", () => {
      const app = renderPaged(hooks, {
        mode: "client",
        page: 3,
        data: undefined,
      });

      app.update({ data: [], isFetching: true });
      expect(app.onQueryChange).not.toHaveBeenCalled();
      app.update({ data: tasks, isFetching: false });
      expect(app.onQueryChange).not.toHaveBeenCalled();
      expect(app.getPage()).toBe(3);

      app.update({ data: tasks.slice(0, 4), isFetching: true });
      expect(app.getPage()).toBe(3);
      app.update({ isFetching: false });
      expect(app.getPage()).toBe(2);
      expect(app.onQueryChange).toHaveBeenCalledTimes(1);
    });

    it("leaves a client table idle while text is typed", () => {
      const app = renderPaged(hooks, { mode: "client", page: 1, data: tasks });

      app.act((table) => table.setGlobalFilter("Task"));

      expect(app.getTable().options.status).toBe("idle");
      expect(app.getTable().options.isFetching).toBe(false);
    });

    it("moves a client table whose refresh failed", () => {
      const app = renderPaged(hooks, { mode: "client", page: 3, data: tasks });

      app.update({ data: tasks.slice(0, 4), error: "Boom" });

      expect(app.getPage()).toBe(2);
    });

    it("moves again before a slow router commits the first move", () => {
      const app = renderPaged(hooks, {
        mode: "client",
        page: 1,
        data: tasks,
        isStuck: true,
      });

      app.act((table) => table.setPageIndex(2));
      app.update({ data: tasks.slice(0, 4) });
      app.update({ data: tasks });
      app.act((table) => table.setPageIndex(2));
      app.update({ data: tasks.slice(0, 4) });

      expect(app.onQueryChange.mock.calls.map(([query]) => query.page)).toEqual(
        [3, 2, 3, 2],
      );
      expect(app.getPage()).toBe(2);
    });

    it("doesn't judge a new query by the last query's empty rows", async () => {
      const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
      const noRows: Task[] = [];
      let openPage: (() => void) | undefined;
      let page = 0;

      function Harness() {
        const queryState = urlHooks.useDataTableUrlState(config, {
          shallow: false,
        });
        openPage = () =>
          void queryState.onQueryChange({ ...config.defaultQuery, page: 3 });
        const { table } = hooks.useDataTable({
          queryState,
          isFetching: queryState.isPending,
          columns,
          data: noRows,
          rowCount: 0,
        });
        page = table.state.pagination.pageIndex + 1;
        return null;
      }

      render(
        <NuqsTestingAdapter
          hasMemory
          searchParams="?search=nope"
          onUrlUpdate={onUrlUpdate}
        >
          <Harness />
        </NuqsTestingAdapter>,
      );
      act(() => openPage?.());

      expect(page).toBe(3);
      await vi.waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
      expect(onUrlUpdate.mock.calls[0]?.[0].queryString).toBe("?page=3");
    });

    it("moves a server table once its empty page settles past rowCount", () => {
      const app = renderPaged(hooks, {
        page: 3,
        data: tasks.slice(4),
        rowCount: 6,
      });

      app.update({ data: [], rowCount: 4, isFetching: true });
      expect(app.onQueryChange).not.toHaveBeenCalled();
      app.update({ isFetching: false });

      expect(app.onQueryChange.mock.calls).toEqual([
        [expect.objectContaining({ page: 2 }), replace],
      ]);
      expect(app.getPage()).toBe(2);
    });

    it("moves a server table to page 1 when it has no rows", () => {
      const app = renderPaged(hooks, { page: 3, data: [], rowCount: 0 });

      expect(app.onQueryChange).toHaveBeenCalledTimes(1);
      expect(app.getPage()).toBe(1);
    });

    it.each<[string, PagedState]>([
      ["rowCount is unknown", { data: [], rowCount: undefined }],
      ["the page has rows", { data: tasks.slice(0, 2), rowCount: 2 }],
      ["the request failed", { data: [], rowCount: 0, error: "Boom" }],
    ])("leaves a server table alone when %s", (_, options) => {
      const app = renderPaged(hooks, { page: 3, ...options });

      expect(app.onQueryChange).not.toHaveBeenCalled();
      expect(app.getPage()).toBe(3);
    });

    it("asks once when the app refuses the move", async () => {
      const app = renderPaged(hooks, {
        mode: "client",
        page: 3,
        data: tasks.slice(0, 4),
        isRefusing: true,
      });
      await flushMicrotasks();
      await flushMicrotasks();
      app.update({});

      expect(app.onQueryChange).toHaveBeenCalledTimes(1);
      expect(app.getPage()).toBe(3);

      app.update({ data: tasks.slice(0, 2) });
      await flushMicrotasks();
      expect(app.onQueryChange).toHaveBeenCalledTimes(2);
    });

    it("asks once in Strict Mode", () => {
      const app = renderPaged(
        hooks,
        { mode: "client", page: 3, data: tasks.slice(0, 4) },
        { reactStrictMode: true },
      );

      expect(app.onQueryChange).toHaveBeenCalledTimes(1);
      expect(app.getPage()).toBe(2);
    });

    it("replaces the history entry even when changes push one", async () => {
      const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
      const ref: {
        table?: ReturnType<typeof radixHooks.useDataTable<Task>>["table"];
      } = {};

      function Harness({ data }: { data: Task[] }) {
        ref.table = hooks.useDataTable({
          queryState: urlHooks.useDataTableUrlState(config, {
            history: "push",
          }),
          mode: "client",
          columns,
          data,
        }).table;
        return null;
      }

      const { rerender } = render(<Harness data={tasks} />, {
        wrapper: ({ children }) => (
          <NuqsTestingAdapter
            hasMemory
            searchParams="?page=2"
            onUrlUpdate={onUrlUpdate}
          >
            {children}
          </NuqsTestingAdapter>
        ),
      });
      act(() => ref.table?.nextPage());
      await vi.waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(1));
      rerender(<Harness data={tasks.slice(0, 4)} />);
      await vi.waitFor(() => expect(onUrlUpdate).toHaveBeenCalledTimes(2));

      expect(
        onUrlUpdate.mock.calls.map(([{ queryString, options }]) => [
          queryString,
          options.history,
        ]),
      ).toEqual([
        ["?page=3", "push"],
        ["?page=2", "replace"],
      ]);
    });
  },
);

describe.each(bases)("useDataTableUrlState ($name)", ({ urlHooks }) => {
  it("writes only the page on a page change when defaults stay in the URL", async () => {
    const app = renderUrlState(urlHooks);

    app.change({ page: 2 });
    await vi.waitFor(() => expect(app.getSearch()).toBe("?page=2"));

    app.change({ perPage: 10, page: 1 });
    await vi.waitFor(() => expect(app.getSearch()).toBe("?page=1&perPage=10"));
  });

  it("writes the last of two changes made in one event", async () => {
    const app = renderUrlState(urlHooks);

    app.change({ page: 2 }, { page: 1 });

    await vi.waitFor(() => expect(app.getSearch()).toBe("?page=1"));
  });
});

describe("useDataTableUrlState with server components", () => {
  it("follows an outside change at once after a page change is undone in one event", async () => {
    const ref: {
      table?: ReturnType<typeof radixHooks.useDataTable<Task>>["table"];
      onQueryChange?: (query: Query) => Promise<unknown>;
    } = {};

    function Harness() {
      const { query, onQueryChange } =
        radixUrlHooks.useDataTableUrlState(config);
      ref.onQueryChange = onQueryChange;
      ref.table = radixHooks.useDataTable({
        queryState: { config, query, onQueryChange },
        columns,
        data: tasks.slice(0, 2),
        rowCount: 6,
      }).table;
      return null;
    }

    render(
      <NuqsTestingAdapter hasMemory>
        <Harness />
      </NuqsTestingAdapter>,
    );
    act(() => {
      ref.table?.nextPage();
      ref.table?.previousPage();
    });
    await wait(100);
    await act(async () => {
      await ref.onQueryChange?.({ ...config.defaultQuery, page: 2 });
    });

    expect(ref.table?.state.pagination.pageIndex).toBe(1);
  });

  it("leaves the app's own search param alone without a global filter", async () => {
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    const plainConfig = createDataTableConfig<Task>()({
      columns: { title: {} },
    });

    function Harness() {
      const { query, onQueryChange } =
        radixUrlHooks.useDataTableUrlState(plainConfig);
      return (
        <button onClick={() => onQueryChange({ ...query, page: 2 })}>
          Next
        </button>
      );
    }

    render(
      <NuqsTestingAdapter searchParams="?search=mine" onUrlUpdate={onUrlUpdate}>
        <Harness />
      </NuqsTestingAdapter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    await vi.waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
    expect(onUrlUpdate.mock.calls[0]?.[0].queryString).toBe(
      "?search=mine&page=2",
    );
  });

  it("keeps a page past the end that has rows without writing to the URL", () => {
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();

    function Harness() {
      const { query, onQueryChange, isPending } =
        radixUrlHooks.useDataTableUrlState(config, {
          shallow: false,
        });
      const { table } = radixHooks.useDataTable({
        queryState: { config, query, onQueryChange },
        isFetching: isPending,
        columns,
        data: tasks.slice(0, 2),
        rowCount: 6,
      });
      return <RadixDataTable aria-label="Tasks" table={table} />;
    }

    render(
      <NuqsTestingAdapter searchParams="?page=9" onUrlUpdate={onUrlUpdate}>
        <Harness />
      </NuqsTestingAdapter>,
    );

    expect(screen.getByRole("table").getAttribute("aria-busy")).toBe("false");
    expect(screen.getByText(/Page 9/).textContent).toMatch(/Page 9\s*of 3/);
    expect(onUrlUpdate).not.toHaveBeenCalled();
  });

  it("shows the table as refreshing while the server renders the next page", async () => {
    const pages = new Map([[1, Promise.resolve()]]);
    const nextPage = createDeferred();
    pages.set(2, nextPage.promise);
    const tableRef: {
      current?: ReturnType<typeof radixHooks.useDataTable<Task>>["table"];
    } = {};

    function ServerRows({ page }: { page: number }) {
      React.use(pages.get(page) ?? Promise.resolve());
      return <span>{`Server page ${page}`}</span>;
    }

    function Harness() {
      const { query, onQueryChange, isPending } =
        radixUrlHooks.useDataTableUrlState(config, {
          shallow: false,
        });
      const { table } = radixHooks.useDataTable({
        queryState: { config, query, onQueryChange },
        isFetching: isPending,
        columns,
        data: tasks.slice(0, 2),
        rowCount: 6,
      });
      tableRef.current = table;
      return (
        <>
          <RadixDataTable aria-label="Tasks" table={table} />
          <ServerRows page={query.page} />
        </>
      );
    }

    await act(async () => {
      render(
        <NuqsTestingAdapter hasMemory>
          <React.Suspense fallback="Loading">
            <Harness />
          </React.Suspense>
        </NuqsTestingAdapter>,
      );
    });
    expect(screen.getByText("Server page 1")).toBeDefined();
    expect(screen.getByRole("table").getAttribute("aria-busy")).toBe("false");

    await act(async () => tableRef.current?.nextPage());

    expect(screen.getByText("Server page 1")).toBeDefined();
    expect(screen.getByRole("table").getAttribute("aria-busy")).toBe("true");

    await act(async () => nextPage.resolve());

    expect(screen.getByText("Server page 2")).toBeDefined();
    expect(screen.getByRole("table").getAttribute("aria-busy")).toBe("false");
  });
});

function advance(ms: number) {
  for (let elapsed = 0; elapsed < ms; elapsed += 50) {
    act(() => {
      vi.advanceTimersByTime(50);
    });
  }
}

function createDeferred() {
  let resolve = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<void>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

function renderAsync(ui: Base, props: AsyncProps) {
  const { hooks } = ui;
  const ref: { table?: TaskTable } = {};

  function Harness(harnessProps: AsyncProps) {
    const [query, setQuery] = React.useState<Query>(config.defaultQuery);
    const { table } = hooks.useDataTable({
      queryState: { config, query, onQueryChange: setQuery },
      columns,
      getRowId: (row) => row.id,
      ...harnessProps,
    });
    ref.table = table;
    return <ui.DataTable aria-label="Tasks" table={table} />;
  }

  const view = render(<Harness {...props} />);
  return {
    ...view,
    rerender: (next: AsyncProps) => view.rerender(<Harness {...next} />),
    getInstance: () => {
      if (!ref.table) throw new Error("Table did not render");
      return ref.table;
    },
  };
}

const doneFilter = {
  id: "status",
  value: ["done"],
  variant: "select",
  operator: "inArray",
  filterId: "done",
} as const satisfies Query["filters"][number];

interface ControlledOptions {
  hooks?: Pick<Base["hooks"], "useDataTable">;
  commitDelay?: number;
  isLatestOnly?: boolean;
  maxPage?: number;
  isFetching?: boolean;
}

function renderControlled(
  initialQuery: Partial<Query> = {},
  {
    hooks = radixHooks,
    commitDelay = 0,
    isLatestOnly = false,
    maxPage = Number.POSITIVE_INFINITY,
    isFetching,
  }: ControlledOptions = {},
) {
  let commitTimer: ReturnType<typeof setTimeout> | undefined;
  const queries: Query[] = [];
  const shownPages: number[] = [];
  const ref: {
    table?: ReturnType<typeof radixHooks.useDataTable<Task>>["table"];
    query?: Query;
    setQuery?: (query: Query) => void;
    setIsFetching?: (isFetching: boolean) => void;
  } = {};

  function Harness() {
    const [isAppFetching, setIsFetching] = React.useState(isFetching);
    ref.setIsFetching = setIsFetching;
    const [query, setQuery] = React.useState<Query>({
      ...config.defaultQuery,
      ...initialQuery,
    });
    const [, setRenderCount] = React.useState(0);
    ref.query = query;
    ref.setQuery = setQuery;
    const { table } = hooks.useDataTable({
      queryState: {
        config,
        query: commitDelay > 0 ? config.parse(config.serialize(query)) : query,
        onQueryChange: (next) => {
          queries.push(next);
          if (commitDelay > 0) {
            setRenderCount((count) => count + 1);
            if (isLatestOnly) clearTimeout(commitTimer);
            commitTimer = setTimeout(
              () => setQuery({ ...next, page: Math.min(next.page, maxPage) }),
              commitDelay,
            );
          } else setQuery(next);
        },
      },
      columns,
      data: tasks.slice(0, 2),
      rowCount: maxPage === Number.POSITIVE_INFINITY ? 6 : undefined,
      isFetching: isAppFetching,
    });
    ref.table = table;
    const shownPage = table.state.pagination.pageIndex + 1;
    React.useEffect(() => {
      shownPages.push(shownPage);
    }, [shownPage]);
    return null;
  }

  render(<Harness />);

  return {
    queries,
    shownPages,
    setIsFetching: (next: boolean) => ref.setIsFetching?.(next),
    getTable: () => {
      if (!ref.table) throw new Error("Table did not render");
      return ref.table;
    },
    getQuery: () => {
      if (!ref.query) throw new Error("Table did not render");
      return ref.query;
    },
    setQuery: (query: Query) => ref.setQuery?.(query),
  };
}

function renderAnswering(
  hooks: Pick<Base["hooks"], "useDataTable">,
  initialQuery: Partial<Query> = {},
) {
  const queries: Query[] = [];
  const shownPages: number[] = [];
  const answers: ReturnType<typeof createDeferred>[] = [];
  const ref: {
    table?: ReturnType<typeof radixHooks.useDataTable<Task>>["table"];
    setQuery?: (query: Query) => void;
  } = {};

  function Harness() {
    const [query, setQuery] = React.useState<Query>({
      ...config.defaultQuery,
      ...initialQuery,
    });
    const { table } = hooks.useDataTable({
      queryState: {
        config,
        query,
        onQueryChange: (next) => {
          const answer = createDeferred();
          queries.push(next);
          answers.push(answer);
          return answer.promise;
        },
      },
      columns,
      data: tasks.slice(0, 2),
      rowCount: 20,
    });
    ref.table = table;
    ref.setQuery = setQuery;
    const shownPage = table.state.pagination.pageIndex + 1;
    React.useEffect(() => {
      shownPages.push(shownPage);
    }, [shownPage]);
    return null;
  }

  const { unmount } = render(<Harness />);

  function getTable() {
    if (!ref.table) throw new Error("Table did not render");
    return ref.table;
  }

  return {
    queries,
    shownPages,
    answers,
    unmount,
    getTable,
    getPage: () => getTable().state.pagination.pageIndex + 1,
    setQuery: (query: Query) => ref.setQuery?.(query),
    settle: (index: number, page?: number) =>
      act(async () => {
        if (page) ref.setQuery?.({ ...config.defaultQuery, page });
        answers[index]?.resolve();
      }),
    reject: (index: number, error: Error) =>
      act(async () => answers[index]?.reject(error)),
  };
}

const localColumns = columnHelper.columns([
  columnHelper.accessor("title", {
    id: "title",
    header: "Title",
    meta: { variant: "text" },
  }),
  columnHelper.accessor("status", { id: "status", header: "Status" }),
]);

function renderLocal(
  hooks: Pick<Base["hooks"], "useDataTable">,
  { isRebuilt = false, pageIndex = 0 } = {},
) {
  const ref: {
    table?: ReturnType<typeof radixHooks.useDataTable<Task>>["table"];
    setData?: (data: Task[]) => void;
  } = {};

  function Harness() {
    const [data, setData] = React.useState(tasks);
    ref.setData = setData;
    ref.table = hooks.useDataTable({
      columns: localColumns,
      data: isRebuilt ? data.map((task) => ({ ...task })) : data,
      enableGlobalFilter: true,
      initialState: { pagination: { pageIndex, pageSize: 2 } },
    }).table;
    ref.table.getRowModel();
    return null;
  }

  render(<Harness />);

  return {
    getTable: () => {
      if (!ref.table) throw new Error("Table did not render");
      return ref.table;
    },
    setData: (data: Task[]) => act(() => ref.setData?.(data)),
  };
}

interface PagedOptions extends PagedState {
  mode?: "client";
  page: number;
  isRefusing?: boolean;
  isStuck?: boolean;
}

function renderPaged(
  hooks: Pick<Base["hooks"], "useDataTable">,
  {
    mode,
    page,
    isRefusing = false,
    isStuck = false,
    ...initialState
  }: PagedOptions,
  options?: { reactStrictMode: boolean },
) {
  const onQueryChange =
    vi.fn<(query: Query, options?: { replace?: boolean }) => unknown>();
  const ref: {
    table?: ReturnType<typeof radixHooks.useDataTable<Task>>["table"];
    update?: (change: PagedState) => void;
    setPage?: (page: number) => void;
  } = {};

  function Harness() {
    const [{ data, rowCount, isFetching, error, filters }, setState] =
      React.useState<PagedState>(initialState);
    const [query, setQuery] = React.useState<Query>({
      ...config.defaultQuery,
      page,
    });
    ref.setPage = (page) => setQuery((query) => ({ ...query, page }));
    ref.update = (change) => setState((state) => ({ ...state, ...change }));
    const shared = {
      queryState: {
        config,
        query: filters ? { ...query, filters: [...filters] } : query,
        onQueryChange: (next: Query, options?: { replace?: boolean }) => {
          onQueryChange(next, options);
          if (isRefusing) return Promise.resolve();
          if (!isStuck) setQuery(next);
          return undefined;
        },
      },
      columns: localColumns,
      data,
      isFetching,
      error,
    };
    ref.table = hooks.useDataTable(
      mode ? { ...shared, mode } : { ...shared, rowCount },
    ).table;
    return null;
  }

  render(<Harness />, options);

  function getTable() {
    if (!ref.table) throw new Error("Table did not render");
    return ref.table;
  }

  return {
    onQueryChange,
    getTable,
    getPage: () => getTable().state.pagination.pageIndex + 1,
    act: (change: (table: ReturnType<typeof getTable>) => void) =>
      act(() => change(getTable())),
    update: (change: PagedState) => act(() => ref.update?.(change)),
    setPage: (page: number, change: PagedState) =>
      act(() => {
        ref.setPage?.(page);
        ref.update?.(change);
      }),
  };
}

function renderUrlState(
  urlHooks: Pick<Base["urlHooks"], "useDataTableUrlState">,
) {
  let search = "";
  let onQueryChange: ((query: Query) => unknown) | undefined;

  function Harness() {
    onQueryChange = urlHooks.useDataTableUrlState(config, {
      clearOnDefault: false,
    }).onQueryChange;
    return null;
  }

  render(
    <NuqsTestingAdapter
      hasMemory
      onUrlUpdate={(event) => {
        search = event.queryString;
      }}
    >
      <Harness />
    </NuqsTestingAdapter>,
  );

  return {
    getSearch: () => search,
    change: (...changes: Partial<Query>[]) =>
      act(() => {
        for (const change of changes) {
          onQueryChange?.({ ...config.defaultQuery, ...change });
        }
      }),
  };
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
  });
}

async function collectUnhandledRejections(run: () => Promise<void>) {
  const errors: unknown[] = [];
  const listeners = process.listeners("unhandledRejection");
  process.removeAllListeners("unhandledRejection");
  process.on("unhandledRejection", (error) => errors.push(error));
  await run();
  await new Promise((resolve) => setImmediate(resolve));
  process.removeAllListeners("unhandledRejection");
  for (const listener of listeners) process.on("unhandledRejection", listener);
  return errors;
}

function typeTitle(
  getTable: () => ReturnType<typeof radixHooks.useDataTable<Task>>["table"],
  text: string,
) {
  for (let index = 1; index <= text.length; index++) {
    act(() => {
      getTable().setColumnFilters([
        { id: "title", value: text.slice(0, index) },
      ]);
    });
    act(() => {
      vi.advanceTimersByTime(40);
    });
  }
}

function getIsDisabled(element: HTMLElement) {
  return (
    element.hasAttribute("disabled") ||
    element.getAttribute("aria-disabled") === "true"
  );
}

function getTable(ui: Base) {
  return screen.getByRole(ui.tableRole, { name: "Tasks" });
}

function getIsDimmed(ui: Base) {
  const body = getTable(ui).querySelector("tbody");
  return !!body?.classList.contains("opacity-60");
}

function getPagerButton(name: string) {
  return screen.getByRole("button", { name });
}

function getResultStatus() {
  return screen
    .getAllByRole("status")
    .find((status) => !/selected/.test(status.textContent ?? ""))?.textContent;
}

async function wait(ms: number) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}
