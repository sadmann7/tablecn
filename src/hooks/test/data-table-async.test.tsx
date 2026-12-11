import { virtual } from "@guidepup/virtual-screen-reader";
import { createColumnHelper } from "@tanstack/react-table";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DataTableFeatures } from "@/lib/data-table-features";

import { createDataTableConfig } from "@/lib/data-table-config";
import { DataTable as AriaDataTable } from "@/registry/bases/aria/components/data-table/data-table";
import { DataTableToolbar as AriaDataTableToolbar } from "@/registry/bases/aria/components/data-table/data-table-toolbar";
import * as ariaHooks from "@/registry/bases/aria/hooks/use-data-table";
import { DataTable as BaseDataTable } from "@/registry/bases/base/components/data-table/data-table";
import { DataTableToolbar as BaseDataTableToolbar } from "@/registry/bases/base/components/data-table/data-table-toolbar";
import * as baseHooks from "@/registry/bases/base/hooks/use-data-table";
import { DataTable as RadixDataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableToolbar as RadixDataTableToolbar } from "@/registry/bases/radix/components/data-table/data-table-toolbar";
import * as radixHooks from "@/registry/bases/radix/hooks/use-data-table";
import { DataTable as UiSdkDataTable } from "@/registry/bases/ui-sdk/components/data-table/data-table";
import { DataTableToolbar as UiSdkDataTableToolbar } from "@/registry/bases/ui-sdk/components/data-table/data-table-toolbar";
import * as uiSdkHooks from "@/registry/bases/ui-sdk/hooks/use-data-table";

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
    tableRole: "table",
  },
  {
    name: "base",
    DataTable: BaseDataTable,
    DataTableToolbar: BaseDataTableToolbar,
    hooks: baseHooks,
    tableRole: "table",
  },
  {
    name: "ui-sdk",
    DataTable: UiSdkDataTable,
    DataTableToolbar: UiSdkDataTableToolbar,
    hooks: uiSdkHooks,
    tableRole: "table",
  },
  {
    name: "aria",
    DataTable: AriaDataTable,
    DataTableToolbar: AriaDataTableToolbar,
    hooks: ariaHooks,
    tableRole: "grid",
  },
] as const;

type Base = (typeof bases)[number];

const tasks: Task[] = Array.from({ length: 6 }, (_, index) => ({
  id: `${index + 1}`,
  title: `Task ${index + 1}`,
  status: index % 2 === 0 ? "todo" : "done",
}));

const config = createDataTableConfig({
  columns: {
    title: { variant: "text" },
    status: { variant: "select" },
  },
  defaultPageSize: 2,
  pageSizeOptions: [2, 10],
});

const columnHelper = createColumnHelper<DataTableFeatures, Task>();
const columns = columnHelper.columns([
  columnHelper.accessor("title", { id: "title", header: "Title" }),
  columnHelper.accessor("status", { id: "status", header: "Status" }),
]);

interface AsyncProps {
  data: Task[] | undefined;
  rowCount?: number;
  isFetching?: boolean;
  error?: unknown;
  onRetry?: () => void;
}

describe.each(bases)("useDataTableView async states ($name)", (ui) => {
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

  it("keeps the rows dimmed while a request for the same rows runs", () => {
    const { rerender } = renderAsync(ui, {
      data: tasks.slice(0, 2),
      rowCount: 6,
    });
    expect(getTable(ui).getAttribute("aria-busy")).toBe("false");

    rerender({ data: tasks.slice(0, 2), rowCount: 6, isFetching: true });

    expect(getTable(ui).getAttribute("aria-busy")).toBe("true");
    expect(screen.getByText("Task 1")).toBeDefined();
    expect(
      document.querySelector('[data-slot="data-table-progress"]'),
    ).not.toBeNull();
  });

  it("keeps the last rows, the page count and the pager when a new query fails", () => {
    const onRetry = vi.fn();
    const { rerender } = renderAsync(ui, {
      data: tasks.slice(0, 2),
      rowCount: 6,
      onRetry,
    });

    rerender({ data: undefined, onRetry });
    expect(screen.getByText("Task 1")).toBeDefined();
    expect(getTable(ui).getAttribute("aria-busy")).toBe("true");

    rerender({ data: undefined, error: new Error("Server is down."), onRetry });

    expect(screen.getByText("Task 1")).toBeDefined();
    expect(screen.getByRole("alert").textContent).toBe("Server is down.");
    expect(screen.getByText(/Page 1/).textContent).toMatch(/Page 1\s*of 3/);
    expect(getIsDisabled(getPagerButton("Go to next page"))).toBe(false);
  });

  it("dims the kept rows and keeps the notice in place while retrying", () => {
    const error = new Error("Server is down.");
    const onRetry = vi.fn();
    const { rerender } = renderAsync(ui, {
      data: tasks.slice(0, 2),
      rowCount: 6,
      onRetry,
    });
    rerender({ data: undefined, error, onRetry });
    expect(getTable(ui).querySelector("tbody")?.className).toMatch(
      /opacity-60/,
    );

    rerender({ data: undefined, error, isFetching: true, onRetry });
    expect(screen.getByText("Server is down.")).toBeDefined();
    expect(getIsDisabled(screen.getByRole("button", { name: "Retry" }))).toBe(
      true,
    );

    rerender({ data: tasks.slice(2, 4), rowCount: 6, onRetry });
    expect(screen.queryByText("Server is down.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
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

  it("moves focus to the table frame after Reset clears the filters", () => {
    const hooks = ui.hooks as typeof radixHooks;
    const tableRef: {
      current?: ReturnType<typeof radixHooks.useDataTableView<Task>>["table"];
    } = {};

    function Harness() {
      const state = hooks.useDataTableState({ config });
      const { table } = hooks.useDataTableView({
        state,
        columns,
        data: tasks.slice(0, 2),
        rowCount: 6,
      });
      tableRef.current = table;
      return (
        <ui.DataTable aria-label="Tasks" table={table}>
          <ui.DataTableToolbar table={table} />
        </ui.DataTable>
      );
    }

    render(<Harness />);
    act(() =>
      tableRef.current?.setColumnFilters([{ id: "title", value: "Task" }]),
    );
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));

    expect(document.activeElement).toBe(
      document.querySelector('[data-slot="data-table-frame"]'),
    );
  });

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

describe("useDataTableUrlState and useDataTableState", () => {
  afterEach(() => vi.useRealTimers());

  it("sends one fetch query and writes the URL once for 13 typed keys", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
    const { fetchQueries, getTable: getUrlTable } = renderStateHook("url", {
      onUrlUpdate,
    });

    typeTitle(getUrlTable, "refactor grid");
    expect(fetchQueries).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(fetchQueries.map((query) => query.filters[0]?.value)).toEqual([
      undefined,
      "refactor grid",
    ]);
    expect(onUrlUpdate).toHaveBeenCalledTimes(1);
    expect(onUrlUpdate.mock.calls[0]?.[0].searchParams.get("title")).toBe(
      "refactor grid",
    );
  });

  it("sends one fetch query for 13 typed keys in local state", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const { fetchQueries, getTable: getLocalTable } = renderStateHook("local");

    typeTitle(getLocalTable, "refactor grid");
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(fetchQueries.map((query) => query.filters[0]?.value)).toEqual([
      undefined,
      "refactor grid",
    ]);
  });

  it("moves pages and sorting without waiting for the debounce", () => {
    const { fetchQueries, getTable: getLocalTable } = renderStateHook("local");

    act(() => getLocalTable().nextPage());
    act(() => getLocalTable().setSorting([{ id: "title", desc: true }]));

    expect(
      fetchQueries.map((query) => [query.page, query.sorting[0]?.id]),
    ).toEqual([
      [1, undefined],
      [2, undefined],
      [1, "title"],
    ]);
  });
});

describe.each(["url", "local"] as const)("state.setQuery (%s)", (kind) => {
  it("changes fetchQuery at once, even when it adds a filter", () => {
    const { fetchQueries, getState } = renderStateHook(kind);

    act(() => getState().setQuery({ filters: [doneFilter] }));

    expect(getState().isDebouncing).toBe(false);
    expect(fetchQueries.map((query) => query.filters[0]?.value)).toEqual([
      undefined,
      ["done"],
    ]);
  });

  it("keeps setQuery stable, so an effect that calls it runs once", () => {
    const { fetchQueries, renderCount, getTable } = renderStateHook(kind, {
      hasScopeEffect: true,
    });

    expect(renderCount()).toBeLessThan(10);
    act(() => getTable().nextPage());

    expect(fetchQueries.at(-1)?.page).toBe(2);
    expect(fetchQueries.at(-1)?.filters[0]?.value).toEqual(["done"]);
  });

  it("ignores keys set to undefined", () => {
    const { fetchQueries, getState } = renderStateHook(kind);

    act(() =>
      getState().setQuery({
        filters: undefined,
        sorting: [{ id: "title", desc: true }],
      }),
    );

    expect(fetchQueries.at(-1)?.filters).toEqual([]);
    expect(fetchQueries.at(-1)?.sorting[0]?.id).toBe("title");
  });
});

describe("useDataTable server call sites", () => {
  it("renders an existing server call idle and still clamps the page in the URL", async () => {
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();

    function Harness() {
      const { table } = radixHooks.useDataTable<Task>({
        config,
        columns,
        data: tasks.slice(0, 2),
        pageCount: 3,
        shallow: false,
      });
      return <RadixDataTable aria-label="Tasks" table={table} />;
    }

    render(
      <NuqsTestingAdapter searchParams="?page=9" onUrlUpdate={onUrlUpdate}>
        <Harness />
      </NuqsTestingAdapter>,
    );

    expect(screen.getByRole("table").getAttribute("aria-busy")).toBe("false");
    expect(screen.getByRole("alert").textContent).toBe("");
    expect(
      document.querySelector('[data-slot="data-table-progress"]'),
    ).toBeNull();
    expect(screen.getByText("Task 1")).toBeDefined();
    await waitFor(() =>
      expect(onUrlUpdate.mock.calls.at(-1)?.[0].queryString).toBe("?page=3"),
    );
  });
});

function renderAsync(ui: Base, props: AsyncProps) {
  const hooks = ui.hooks as typeof radixHooks;

  function Harness(harnessProps: AsyncProps) {
    const state = hooks.useDataTableState({ config });
    const { table } = hooks.useDataTableView({
      state,
      columns,
      getRowId: (row) => row.id,
      ...harnessProps,
    });
    return <ui.DataTable aria-label="Tasks" table={table} />;
  }

  const view = render(<Harness {...props} />);
  return {
    ...view,
    rerender: (next: AsyncProps) => view.rerender(<Harness {...next} />),
  };
}

type StateKind = "url" | "local";

interface StateHookOptions {
  onUrlUpdate?: (event: UrlUpdateEvent) => void;
  hasScopeEffect?: boolean;
}

const doneFilter = {
  id: "status",
  value: ["done"],
  variant: "select",
  operator: "inArray",
  filterId: "done",
} as const satisfies radixHooks.DataTableState["fetchQuery"]["filters"][number];

function renderStateHook(
  kind: StateKind,
  { onUrlUpdate, hasScopeEffect = false }: StateHookOptions = {},
) {
  const fetchQueries: radixHooks.DataTableState["fetchQuery"][] = [];
  const stateRef: { current?: radixHooks.DataTableState } = {};
  let renders = 0;
  const tableRef: {
    current?: ReturnType<typeof radixHooks.useDataTableView<Task>>["table"];
  } = {};

  function Table({ state }: { state: radixHooks.DataTableState }) {
    renders++;
    stateRef.current = state;
    const { fetchQuery, setQuery } = state;
    React.useEffect(() => {
      if (hasScopeEffect) setQuery({ filters: [doneFilter] });
    }, [setQuery]);
    React.useEffect(() => {
      fetchQueries.push(fetchQuery);
    }, [fetchQuery]);

    const { table } = radixHooks.useDataTableView({
      state,
      columns,
      data: tasks.slice(0, 2),
      rowCount: 6,
    });
    tableRef.current = table;
    return null;
  }

  function UrlHarness() {
    return <Table state={radixHooks.useDataTableUrlState({ config })} />;
  }

  function LocalHarness() {
    return <Table state={radixHooks.useDataTableState({ config })} />;
  }

  render(
    kind === "url" ? (
      <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate}>
        <UrlHarness />
      </NuqsTestingAdapter>
    ) : (
      <LocalHarness />
    ),
  );

  return {
    fetchQueries,
    renderCount: () => renders,
    getState: () => {
      if (!stateRef.current) throw new Error("State did not render");
      return stateRef.current;
    },
    getTable: () => {
      if (!tableRef.current) throw new Error("Table did not render");
      return tableRef.current;
    },
  };
}

function typeTitle(
  getTable: () => ReturnType<typeof radixHooks.useDataTableView<Task>>["table"],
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
