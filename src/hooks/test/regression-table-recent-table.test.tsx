import { createColumnHelper } from "@tanstack/react-table";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";

import type { DataTableFeatures } from "@/lib/data-table-features";

import { createDataTableConfig } from "@/lib/data-table-config";
import { DataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableColumnHeader } from "@/registry/bases/radix/components/data-table/data-table-column-header";
import { getDataTableSelectColumn } from "@/registry/bases/radix/components/data-table/data-table-select-column";
import { DataTableSortMenu } from "@/registry/bases/radix/components/data-table/data-table-sort-menu";
import { useDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";

vi.mock("@/registry/bases/radix/ui/direction", () => ({
  useDirection: () => "ltr",
}));

interface Task {
  id: string;
  title: string;
  status: string;
}

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

describe("DataTable (radix)", () => {
  it("shows the action bar only while a selected row is on the current page", () => {
    const { table } = renderTable({ rows: createTasks(30) });

    act(() => table.getRow("0").toggleSelected(true));
    expect(screen.getByText("Selection actions")).toBeTruthy();

    act(() => table.nextPage());
    expect(screen.queryByText("Selection actions")).toBeNull();
    expect(table.getRow("0").getIsSelected()).toBe(true);

    act(() => table.previousPage());
    expect(screen.getByText("Selection actions")).toBeTruthy();
  });

  it("lets row hover and selection colors reach pinned cells", () => {
    const { table, container } = renderTable({ rows: createTasks(3) });

    act(() => {
      table.setColumnPinning({ start: ["title"], end: [] });
      table.getRow("0").toggleSelected(true);
    });

    const row = container.querySelector('tbody tr[data-state="selected"]');
    const pinnedCell = Array.from(row?.children ?? []).find(
      (cell) => (cell as HTMLElement).style.position === "sticky",
    ) as HTMLElement | undefined;

    expect(row?.className).toContain("group/row");
    expect(pinnedCell?.className).toContain(
      "group-data-[state=selected]/row:bg-muted",
    );
    expect(pinnedCell?.className).toContain("group-hover/row:");
    expect(pinnedCell?.style.background).toBe("");
    expect(pinnedCell?.style.backgroundColor).toBe("");
  });

  it("puts the full column label on the header trigger", () => {
    renderTable({ rows: createTasks(1) });

    const trigger = screen.getByRole("button", {
      name: "A very long task title column label",
    });

    expect(trigger.getAttribute("title")).toBe(
      "A very long task title column label",
    );
  });

  it("formats the selected row counts for the locale", () => {
    const { table } = renderTable({ rows: createTasks(12345) });

    act(() => table.toggleAllRowsSelected(true));

    expect(
      screen.getByText(/rows selected/, { selector: "div" }).textContent,
    ).toBe(
      `${(12345).toLocaleString()} rows selected (${(12335).toLocaleString()} not shown).`,
    );
  });

  it("sorts client rows from the sort menu", () => {
    const rows = ["Charlie", "Alpha", "Bravo"].map((title, index) => ({
      id: String(index),
      title,
      status: "todo",
    }));
    const { container } = renderTable({ rows });

    fireEvent.click(screen.getByRole("button", { name: /sort/i }));
    fireEvent.click(screen.getByRole("button", { name: "Add sort" }));

    expect(getColumnTexts(container, 1)).toEqual(["Alpha", "Bravo", "Charlie"]);
  });

  it("sorts text with numbers in natural order", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const rows = ["Task 10", "Task 2", "Task 1"].map((title, index) => ({
      id: String(index),
      title,
      status: "todo",
    }));
    const { container } = renderTable({ rows, search: "?sort=title.asc" });

    expect(getColumnTexts(container, 1)).toEqual([
      "Task 1",
      "Task 2",
      "Task 10",
    ]);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

function getColumnTexts(container: HTMLElement, index: number) {
  return Array.from(
    container.querySelectorAll("tbody tr"),
    (row) => row.children[index]?.textContent,
  );
}

const columns = columnHelper.columns([
  getDataTableSelectColumn<Task>(),
  columnHelper.accessor("title", {
    id: "title",
    header: ({ column }) => <DataTableColumnHeader column={column} />,
    meta: { label: "A very long task title column label" },
  }),
  columnHelper.accessor("status", {
    id: "status",
    meta: { label: "Status" },
    enableColumnFilter: true,
  }),
]);

const config = createDataTableConfig({
  columns: { title: {}, status: { variant: "select" } },
  enableGlobalFilter: true,
});

function renderTable({ rows, search = "" }: { rows: Task[]; search?: string }) {
  const tableRef: {
    current?: ReturnType<typeof useDataTable<Task>>["table"];
  } = {};

  function Harness() {
    const { table } = useDataTable<Task>({
      state: useDataTableUrlState(config, { mode: "client" }),
      data: rows,
      columns,
      getRowId: (row) => row.id,
    });
    tableRef.current = table;

    return (
      <DataTable
        aria-label="Tasks"
        table={table}
        actionBar={<div>Selection actions</div>}
      >
        <DataTableSortMenu table={table} />
      </DataTable>
    );
  }

  const { container } = render(
    <NuqsTestingAdapter hasMemory searchParams={search}>
      <Harness />
    </NuqsTestingAdapter>,
  );

  const table = tableRef.current;
  if (!table) throw new Error("Table did not render");

  return { table, container };
}

function createTasks(count: number): Task[] {
  return Array.from({ length: count }, (_, index) => ({
    id: String(index),
    title: `Task ${String(index).padStart(2, "0")}`,
    status: index % 2 === 0 ? "todo" : "done",
  }));
}
