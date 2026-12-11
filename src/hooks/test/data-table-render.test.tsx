import { createColumnHelper } from "@tanstack/react-table";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";

import type { DataTableFeatures } from "@/lib/data-table-features";

import { createDataTableConfig } from "@/lib/data-table-config";
import { DataTable as AriaDataTable } from "@/registry/bases/aria/components/data-table/data-table";
import { useDataTable as useAriaDataTable } from "@/registry/bases/aria/hooks/use-data-table";
import { DataTable as BaseDataTable } from "@/registry/bases/base/components/data-table/data-table";
import { useDataTable as useBaseDataTable } from "@/registry/bases/base/hooks/use-data-table";
import { DataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { getDataTableSelectColumn } from "@/registry/bases/radix/components/data-table/data-table-select-column";
import { useDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";
import { DataTable as UiSdkDataTable } from "@/registry/bases/ui-sdk/components/data-table/data-table";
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
  { name: "radix", DataTable, useDataTable },
  { name: "base", DataTable: BaseDataTable, useDataTable: useBaseDataTable },
  {
    name: "ui-sdk",
    DataTable: UiSdkDataTable,
    useDataTable: useUiSdkDataTable,
  },
  { name: "aria", DataTable: AriaDataTable, useDataTable: useAriaDataTable },
] as const;

type Base = (typeof bases)[number];

describe("DataTable rendering", () => {
  it("only re-renders the row when one row is selected", () => {
    const { container, measure } = renderTable();
    const checkbox = screen.getAllByRole("checkbox", { name: "Select row" })[0];
    if (!checkbox) throw new Error("Missing row checkbox");

    const counts = measure(() => fireEvent.click(checkbox));

    expect(counts).toEqual({ cells: 0, headers: 0 });
    expect(checkbox.getAttribute("data-state")).toBe("checked");
    expect(
      container.querySelectorAll('tr[data-state="selected"]'),
    ).toHaveLength(1);
  });

  it("does not re-render cells or headers when every row is selected", () => {
    const { container, measure } = renderTable();

    const counts = measure(() =>
      fireEvent.click(screen.getByRole("checkbox", { name: "Select all" })),
    );

    expect(counts).toEqual({ cells: 0, headers: 0 });
    expect(
      container.querySelectorAll('tr[data-state="selected"]'),
    ).toHaveLength(10);
  });

  it("updates select all when the page changes", () => {
    const { table } = renderTable();
    const selectAll = screen.getByRole("checkbox", { name: "Select all" });

    act(() => table.toggleAllPageRowsSelected(true));
    expect(selectAll.getAttribute("data-state")).toBe("checked");

    act(() => table.nextPage());
    expect(selectAll.getAttribute("data-state")).toBe("unchecked");

    act(() => table.previousPage());
    expect(selectAll.getAttribute("data-state")).toBe("checked");
  });

  it("only renders the cells of a column whose visibility or pinning changes", () => {
    const { container, table, measure } = renderTable();

    expect(
      measure(() => table.getColumn("status")?.toggleVisibility(false)).cells,
    ).toBe(0);
    expect(container.querySelectorAll("tbody td, tbody th")).toHaveLength(20);

    expect(
      measure(() => table.getColumn("status")?.toggleVisibility(true)).cells,
    ).toBe(10);

    // Pinning doesn't change a cell's content, so the compiler may skip its renderer.
    expect(
      measure(() => table.getColumn("title")?.pin("start")).cells,
    ).toBeLessThanOrEqual(10);
    const titleCells = [
      ...container.querySelectorAll("tbody td, tbody th"),
    ].filter((cell) => cell.textContent?.startsWith("Task "));
    expect(titleCells).toHaveLength(10);
    for (const cell of titleCells) {
      expect((cell as HTMLElement).style.position).toBe("sticky");
    }
  });

  it("does not re-render cells when columns resize", () => {
    const { table, measure } = renderTable();

    const counts = measure(() => table.setColumnSizing({ title: 300 }));

    expect(counts).toEqual({ cells: 0, headers: 0 });
  });

  it("does not re-render cells on an unrelated parent render", () => {
    const { rerenderParent, measure } = renderTable();

    const counts = measure(() => rerenderParent());

    expect(counts).toEqual({ cells: 0, headers: 0 });
  });

  it("keeps row selection isolated after columns change", () => {
    const { container, table, setEditable, measure } = renderTable();

    act(() => setEditable(true));
    expect(screen.getAllByRole("textbox")).toHaveLength(10);

    const rowSpies = table
      .getRowModel()
      .rows.map((row) => vi.spyOn(row, "getVisibleCells"));
    const checkbox = screen.getAllByRole("checkbox", { name: "Select row" })[0];
    if (!checkbox) throw new Error("Missing row checkbox");

    const counts = measure(() => fireEvent.click(checkbox));

    expect(counts).toEqual({ cells: 0, headers: 0 });
    expect(rowSpies.map((spy) => spy.mock.calls.length)).toEqual([
      1, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    ]);
    expect(checkbox.getAttribute("data-state")).toBe("checked");
    expect(
      container.querySelectorAll('tr[data-state="selected"]'),
    ).toHaveLength(1);
  });
});

describe.each(bases)("DataTable column updates ($name)", (ui) => {
  it("re-renders rows when columns change without changing data", () => {
    const { setEditable } = renderColumnUpdateTable(ui);

    expect(screen.getByRole("columnheader", { name: "Title" })).toBeTruthy();
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);

    act(() => setEditable(true));

    expect(
      screen.getByRole("columnheader", { name: "Title (editable)" }),
    ).toBeTruthy();
    const inputs = screen.getAllByRole("textbox");
    expect(inputs).toHaveLength(3);
    expect(inputs.map((input) => (input as HTMLInputElement).value)).toEqual([
      "Task 00",
      "Task 01",
      "Task 02",
    ]);

    act(() => setEditable(false));

    expect(screen.getByRole("columnheader", { name: "Title" })).toBeTruthy();
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    expect(screen.getByText("Task 00")).toBeTruthy();
  });

  it("updates rows when a column is added or removed without changing data", () => {
    const { setShowStatus } = renderColumnUpdateTable(ui);

    expect(screen.getByRole("columnheader", { name: "Status" })).toBeTruthy();
    expect(screen.getAllByText("done")).toHaveLength(2);

    act(() => setShowStatus(false));

    expect(screen.queryByRole("columnheader", { name: "Status" })).toBeNull();
    expect(screen.queryAllByText("done")).toHaveLength(0);

    act(() => setShowStatus(true));

    expect(screen.getByRole("columnheader", { name: "Status" })).toBeTruthy();
    expect(screen.getAllByText("done")).toHaveLength(2);
  });
});

const data: Task[] = Array.from({ length: 30 }, (_, index) => ({
  id: String(index),
  title: `Task ${String(index).padStart(2, "0")}`,
  status: index % 2 ? "todo" : "done",
}));

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

const config = createDataTableConfig({
  columns: { title: {}, status: {} },
  enableGlobalFilter: true,
});

function renderTable() {
  const cellRenders = new Map<string, number>();
  const headerRenders = new Map<string, number>();
  const controls: {
    table?: ReturnType<typeof useDataTable<Task>>["table"];
    setEditable?: React.Dispatch<React.SetStateAction<boolean>>;
    rerenderParent?: () => void;
  } = {};

  function countRender(counts: Map<string, number>, id: string) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  function buildColumns(isEditable: boolean) {
    return columnHelper.columns([
      getDataTableSelectColumn<Task>(),
      columnHelper.accessor("title", {
        id: "title",
        header: () => {
          countRender(headerRenders, "title");
          return isEditable ? "Title (editable)" : "Title";
        },
        cell: ({ getValue }) => {
          countRender(cellRenders, "title");
          return isEditable ? (
            <input aria-label="Edit title" defaultValue={getValue()} />
          ) : (
            getValue()
          );
        },
      }),
      columnHelper.accessor("status", {
        id: "status",
        header: () => {
          countRender(headerRenders, "status");
          return "Status";
        },
        cell: ({ getValue }) => {
          countRender(cellRenders, "status");
          return getValue();
        },
      }),
    ]);
  }

  function Harness() {
    const [isEditable, setEditable] = React.useState(false);
    const [, setTick] = React.useState(0);
    controls.setEditable = setEditable;
    controls.rerenderParent = () => setTick((tick) => tick + 1);

    const columns = React.useMemo(() => buildColumns(isEditable), [isEditable]);

    const { table } = useDataTable<Task>({
      state: useDataTableUrlState(config, { mode: "client" }),
      data,
      columns,
      getRowId: (row) => row.id,
      enableRowRangeSelection: true,
    });
    controls.table = table;
    return <DataTable table={table} />;
  }

  const view = render(
    <NuqsTestingAdapter hasMemory>
      <Harness />
    </NuqsTestingAdapter>,
  );

  const { table, setEditable, rerenderParent } = controls;
  if (!table || !setEditable || !rerenderParent) {
    throw new Error("Table did not render");
  }

  function measure(action: () => void) {
    cellRenders.clear();
    headerRenders.clear();
    act(action);
    const sum = (counts: Map<string, number>) =>
      [...counts.values()].reduce((total, count) => total + count, 0);
    return { cells: sum(cellRenders), headers: sum(headerRenders) };
  }

  return { ...view, table, measure, setEditable, rerenderParent };
}

const smallData = data.slice(0, 3);

function renderColumnUpdateTable(ui: Base) {
  const controls: {
    setEditable?: React.Dispatch<React.SetStateAction<boolean>>;
    setShowStatus?: React.Dispatch<React.SetStateAction<boolean>>;
  } = {};

  function Harness() {
    const [isEditable, setEditable] = React.useState(false);
    const [showStatus, setShowStatus] = React.useState(true);
    controls.setEditable = setEditable;
    controls.setShowStatus = setShowStatus;

    const columns = React.useMemo(
      () =>
        columnHelper.columns([
          columnHelper.accessor("title", {
            id: "title",
            header: isEditable ? "Title (editable)" : "Title",
            cell: ({ getValue }) =>
              isEditable ? (
                <input aria-label="Edit title" defaultValue={getValue()} />
              ) : (
                getValue()
              ),
          }),
          ...(showStatus
            ? [
                columnHelper.accessor("status", {
                  id: "status",
                  header: "Status",
                  cell: ({ getValue }) => getValue(),
                }),
              ]
            : []),
        ]),
      [isEditable, showStatus],
    );

    const { table } = ui.useDataTable<Task>({
      data: smallData,
      columns,
      getRowId: (row) => row.id,
    });

    return <ui.DataTable table={table} aria-label="Tasks" />;
  }

  const view = render(
    <NuqsTestingAdapter hasMemory>
      <Harness />
    </NuqsTestingAdapter>,
  );

  const { setEditable, setShowStatus } = controls;
  if (!setEditable || !setShowStatus) {
    throw new Error("Table did not render");
  }

  return { ...view, setEditable, setShowStatus };
}
