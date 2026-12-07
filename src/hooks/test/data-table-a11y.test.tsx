import { virtual } from "@guidepup/virtual-screen-reader";
import { createColumnHelper } from "@tanstack/react-table";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DataTableFeatures } from "@/lib/data-table-features";

import { createDataTableConfig } from "@/lib/data-table-config";
import { DataTable as AriaDataTable } from "@/registry/bases/aria/components/data-table/data-table";
import { getDataTableSelectColumn as getAriaSelectColumn } from "@/registry/bases/aria/components/data-table/data-table-select-column";
import { DataTableSkeleton as AriaDataTableSkeleton } from "@/registry/bases/aria/components/data-table/data-table-skeleton";
import { DataTableToolbar as AriaDataTableToolbar } from "@/registry/bases/aria/components/data-table/data-table-toolbar";
import { useDataTable as useAriaDataTable } from "@/registry/bases/aria/hooks/use-data-table";
import { DataTable as BaseDataTable } from "@/registry/bases/base/components/data-table/data-table";
import { getDataTableSelectColumn as getBaseSelectColumn } from "@/registry/bases/base/components/data-table/data-table-select-column";
import { DataTableSkeleton as BaseDataTableSkeleton } from "@/registry/bases/base/components/data-table/data-table-skeleton";
import { DataTableToolbar as BaseDataTableToolbar } from "@/registry/bases/base/components/data-table/data-table-toolbar";
import { useDataTable as useBaseDataTable } from "@/registry/bases/base/hooks/use-data-table";
import { DataTable as RadixDataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { getDataTableSelectColumn as getRadixSelectColumn } from "@/registry/bases/radix/components/data-table/data-table-select-column";
import { DataTableSkeleton as RadixDataTableSkeleton } from "@/registry/bases/radix/components/data-table/data-table-skeleton";
import { DataTableToolbar as RadixDataTableToolbar } from "@/registry/bases/radix/components/data-table/data-table-toolbar";
import { useDataTable as useRadixDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { DataTable as UiSdkDataTable } from "@/registry/bases/ui-sdk/components/data-table/data-table";
import { getDataTableSelectColumn as getUiSdkSelectColumn } from "@/registry/bases/ui-sdk/components/data-table/data-table-select-column";
import { DataTableSkeleton as UiSdkDataTableSkeleton } from "@/registry/bases/ui-sdk/components/data-table/data-table-skeleton";
import { DataTableToolbar as UiSdkDataTableToolbar } from "@/registry/bases/ui-sdk/components/data-table/data-table-toolbar";
import { useDataTable as useUiSdkDataTable } from "@/registry/bases/ui-sdk/hooks/use-data-table";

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
    DataTableSkeleton: RadixDataTableSkeleton,
    DataTableToolbar: RadixDataTableToolbar,
    useDataTable: useRadixDataTable,
    getDataTableSelectColumn: getRadixSelectColumn,
    tableRole: "table",
    pageSizeSelect: { role: "combobox", name: "Rows per page" },
    filterPopoverName: "Status filter",
    exposesMenuSeparator: false,
  },
  {
    name: "base",
    DataTable: BaseDataTable,
    DataTableSkeleton: BaseDataTableSkeleton,
    DataTableToolbar: BaseDataTableToolbar,
    useDataTable: useBaseDataTable,
    getDataTableSelectColumn: getBaseSelectColumn,
    tableRole: "table",
    pageSizeSelect: { role: "combobox", name: "Rows per page" },
    filterPopoverName: "Status filter",
    exposesMenuSeparator: false,
  },
  {
    name: "ui-sdk",
    DataTable: UiSdkDataTable,
    DataTableSkeleton: UiSdkDataTableSkeleton,
    DataTableToolbar: UiSdkDataTableToolbar,
    useDataTable: useUiSdkDataTable,
    getDataTableSelectColumn: getUiSdkSelectColumn,
    tableRole: "table",
    pageSizeSelect: { role: "combobox", name: "Rows per page" },
    filterPopoverName: "Status filter",
    exposesMenuSeparator: false,
  },
  {
    name: "aria",
    DataTable: AriaDataTable,
    DataTableSkeleton: AriaDataTableSkeleton,
    DataTableToolbar: AriaDataTableToolbar,
    useDataTable: useAriaDataTable,
    getDataTableSelectColumn: getAriaSelectColumn,
    // React Aria's Table is an interactive grid.
    tableRole: "grid",
    // React Aria's Select is a listbox button named by its value and label.
    pageSizeSelect: { role: "button", name: "10 Rows per page" },
    // React Aria names a popover by its trigger.
    filterPopoverName: /^Status/,
    // React Aria menus expose their separators.
    exposesMenuSeparator: true,
  },
] as const;

type Base = (typeof bases)[number];

describe.each(bases)("DataTable accessibility ($name)", (ui) => {
  afterEach(async () => {
    vi.useRealTimers();
    await virtual.stop();
  });

  it("names the table element", () => {
    const { container } = renderTable(ui);

    expect(screen.getByRole(ui.tableRole, { name: "Tasks" })).toBe(
      container.querySelector("table"),
    );
  });

  it("marks only the primary sorted column with aria-sort", () => {
    const { container, table } = renderTable(ui);

    expect(getSortedHeaders(container)).toEqual([]);

    act(() =>
      table.setSorting([
        { id: "title", desc: false },
        { id: "status", desc: true },
      ]),
    );
    expect(getSortedHeaders(container)).toEqual([["Title", "ascending"]]);

    act(() => table.setSorting([{ id: "status", desc: true }]));
    expect(getSortedHeaders(container)).toEqual([["Status", "descending"]]);

    act(() => table.resetSorting(true));
    expect(getSortedHeaders(container)).toEqual([]);
  });

  it("names each row by its first data column, skipping the select column", () => {
    const { table } = renderTable(ui);

    expect(getRowHeaderTexts().slice(0, 2)).toEqual(["Task 00", "Task 01"]);
    expect(screen.getAllByRole("rowheader")).toHaveLength(10);

    act(() => table.setColumnPinning({ start: ["status"], end: [] }));
    expect(getRowHeaderTexts().slice(0, 2)).toEqual(["done", "todo"]);

    act(() => table.setColumnVisibility({ status: false, title: false }));
    expect(screen.queryAllByRole("rowheader")).toHaveLength(10);
  });

  it("labels the page size select and announces selection and page changes", () => {
    const { table } = renderTable(ui);

    expect(
      screen.getByRole(ui.pageSizeSelect.role, {
        name: ui.pageSizeSelect.name,
      }),
    ).toBeDefined();

    const statuses = screen.getAllByRole("status");
    expect(statuses.map((status) => status.textContent)).toEqual([
      "30 results, page 1 of 3",
      "0 rows selected.",
    ]);

    vi.useFakeTimers();
    act(() => {
      table.toggleAllPageRowsSelected(true);
      table.nextPage();
    });
    settleResultStatus();
    expect(statuses.map((status) => status.textContent)).toEqual([
      "30 results, page 2 of 3",
      "10 rows selected (10 not shown).",
    ]);
  });

  it("reads the selection count once when the first row is checked", async () => {
    renderTable(ui);
    await virtual.start({ container: document.body });
    await virtual.clearSpokenPhraseLog();

    const [firstRowCheckbox] = screen.getAllByRole("checkbox", {
      name: /^Select row/,
    });
    if (!firstRowCheckbox) throw new Error("No row checkbox rendered");
    fireEvent.click(firstRowCheckbox);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    const log = await virtual.spokenPhraseLog();
    expect(log.filter((phrase) => phrase.startsWith("polite: "))).toEqual([
      "polite: 1 row selected.",
    ]);
  });

  it("reads the result count once a client filter settles", () => {
    const { table } = renderTable(ui);
    vi.useFakeTimers();

    expect(getResultStatus()).toBe("30 results, page 1 of 3");

    act(() => table.setColumnFilters([{ id: "status", value: ["todo"] }]));
    act(() => table.setColumnFilters([{ id: "status", value: ["done"] }]));
    expect(getResultStatus()).toBe("30 results, page 1 of 3");
    settleResultStatus();
    expect(getResultStatus()).toBe("15 results, page 1 of 2");

    act(() => table.setColumnFilters([{ id: "status", value: ["archived"] }]));
    settleResultStatus();
    expect(getResultStatus()).toBe("No results");
  });

  it("reads the server result count once new data arrives", () => {
    const { table, rerender } = renderServerTable(ui, data.slice(0, 10), 3);
    vi.useFakeTimers();

    expect(getResultStatus()).toBe("Page 1 of 3");

    act(() => table.setColumnFilters([{ id: "status", value: ["done"] }]));
    settleResultStatus();
    expect(getResultStatus()).toBe("Page 1 of 3");

    rerender(data.slice(0, 1), 1);
    settleResultStatus();
    expect(getResultStatus()).toBe("1 result");

    rerender([], 0);
    settleResultStatus();
    expect(getResultStatus()).toBe("No results");
  });

  it("reads only the page when the server doesn't know the page count", () => {
    const { rerender } = renderServerTable(ui, data.slice(0, 10), -1);
    vi.useFakeTimers();

    expect(getResultStatus()).toBe("Page 1");

    rerender([], -1);
    settleResultStatus();
    expect(getResultStatus()).toBe("No results");
  });

  it("keeps a known row count when the page count is unknown", () => {
    renderServerTable(ui, data.slice(0, 10), -1, 120);

    expect(getResultStatus()).toBe("120 results, page 1");
  });

  it("keeps the filter clear icon out of the trigger's focus and accessibility tree", () => {
    const { table } = renderTable(ui, "?status=todo");

    const trigger = screen.getByRole("button", { name: /^Status/ });
    const icon = trigger.querySelector("[aria-hidden=true]");
    if (!icon) throw new Error("Missing clear icon");

    expect(
      trigger.querySelectorAll("[tabindex], button, [role=button]"),
    ).toHaveLength(0);

    fireEvent.click(icon);

    expect(table.getColumn("status")?.getFilterValue()).toBeUndefined();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("names the filter popover and offers a clear option inside it", () => {
    renderTable(ui, "?status=todo");

    fireEvent.click(screen.getByRole("button", { name: /^Status/ }));

    const dialog = screen.getByRole("dialog", { name: ui.filterPopoverName });
    expect(within(dialog).queryByRole("separator") !== null).toBe(
      ui.exposesMenuSeparator,
    );
    expect(within(dialog).getByText("Clear filters")).toBeDefined();
  });
});

const data: Task[] = Array.from({ length: 30 }, (_, index) => ({
  id: String(index),
  title: `Task ${String(index).padStart(2, "0")}`,
  status: index % 2 ? "todo" : "done",
}));

const config = createDataTableConfig({
  columns: { title: {}, status: { variant: "select" } },
});

function renderTable(ui: Base, search = "") {
  const { DataTable, DataTableToolbar, useDataTable } = ui;
  const columns = getColumns(ui);
  const tableRef: {
    current?: ReturnType<typeof useRadixDataTable<Task>>["table"];
  } = {};

  function Harness() {
    const { table } = useDataTable<Task>({
      config,
      mode: "client",
      data,
      columns,
      getRowId: (row) => row.id,
    });
    tableRef.current = table;

    return (
      <DataTable aria-label="Tasks" table={table}>
        <DataTableToolbar table={table} />
      </DataTable>
    );
  }

  const view = render(
    <NuqsTestingAdapter hasMemory searchParams={search}>
      <Harness />
    </NuqsTestingAdapter>,
  );

  const table = tableRef.current;
  if (!table) throw new Error("Table did not render");

  return { ...view, table };
}

function renderServerTable(
  ui: Base,
  rows: Task[],
  pageCount: number,
  rowCount?: number,
) {
  const { DataTable, useDataTable } = ui;
  const columns = getColumns(ui);
  const tableRef: {
    current?: ReturnType<typeof useRadixDataTable<Task>>["table"];
  } = {};

  function Harness(props: { rows: Task[]; pageCount: number }) {
    const { table } = useDataTable<Task>({
      config,
      data: props.rows,
      pageCount: props.pageCount,
      rowCount,
      columns,
      getRowId: (row) => row.id,
    });
    tableRef.current = table;

    return <DataTable aria-label="Tasks" table={table} />;
  }

  function renderHarness(nextRows: Task[], nextPageCount: number) {
    return (
      <NuqsTestingAdapter hasMemory>
        <Harness rows={nextRows} pageCount={nextPageCount} />
      </NuqsTestingAdapter>
    );
  }

  const view = render(renderHarness(rows, pageCount));

  const table = tableRef.current;
  if (!table) throw new Error("Table did not render");

  return {
    table,
    rerender: (nextRows: Task[], nextPageCount: number) =>
      view.rerender(renderHarness(nextRows, nextPageCount)),
  };
}

function getResultStatus() {
  return screen
    .getAllByRole("status")
    .find((status) => !/selected/.test(status.textContent ?? ""))?.textContent;
}

function settleResultStatus() {
  act(() => {
    vi.advanceTimersByTime(500);
  });
}

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

function getColumns({ getDataTableSelectColumn }: Base) {
  return columnHelper.columns([
    getDataTableSelectColumn<Task>(),
    columnHelper.accessor("title", { id: "title", header: "Title" }),
    columnHelper.accessor("status", {
      id: "status",
      header: "Status",
      enableColumnFilter: true,
      meta: {
        label: "Status",
        variant: "select",
        options: [
          { label: "Todo", value: "todo" },
          { label: "Done", value: "done" },
        ],
      },
    }),
  ]);
}

function getRowHeaderTexts() {
  return screen.getAllByRole("rowheader").map((cell) => cell.textContent);
}

function getSortedHeaders(container: HTMLElement) {
  return Array.from(container.querySelectorAll("th[aria-sort]"), (th) => [
    th.textContent,
    th.getAttribute("aria-sort"),
  ]);
}

describe.each(bases)(
  "DataTableSkeleton accessibility ($name)",
  ({ DataTableSkeleton }) => {
    it("announces loading and hides the placeholder table", () => {
      render(<DataTableSkeleton columnCount={3} />);

      expect(screen.getByRole("status").textContent).toBe("Loading table…");
      expect(screen.queryByRole("table")).toBeNull();
    });
  },
);
