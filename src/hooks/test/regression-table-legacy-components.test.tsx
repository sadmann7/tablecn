import type { Table } from "@tanstack/react-table";

import { createColumnHelper, useTable } from "@tanstack/react-table";
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import * as fc from "fast-check";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";

import type { ColumnFilterItem } from "@/lib/data-table-types";

import { createDataTableConfig } from "@/lib/data-table-config";
import {
  type DataTableFeatures,
  dataTableFeatures,
} from "@/lib/data-table-features";
import { formatDate } from "@/lib/format";
import { DataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableColumnHeader } from "@/registry/bases/radix/components/data-table/data-table-column-header";
import { DataTableFilterMenu } from "@/registry/bases/radix/components/data-table/data-table-filter-menu";
import { DataTableToolbar } from "@/registry/bases/radix/components/data-table/data-table-toolbar";
import { useDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";
import {
  Command,
  CommandItem,
  CommandList,
} from "@/registry/bases/radix/ui/command";

vi.mock("@/registry/bases/radix/ui/direction", () => ({
  useDirection: () => "ltr",
}));

interface Task {
  id: string;
  title: string;
  status: string;
  createdAt: Date;
}

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

const columns = columnHelper.columns([
  columnHelper.accessor("title", {
    id: "title",
    meta: { label: "Title", variant: "text" },
    enableColumnFilter: true,
  }),
  columnHelper.accessor("status", {
    id: "status",
    meta: {
      label: "Status",
      variant: "select",
      options: [
        { label: "To do", value: "todo" },
        { label: "In progress", value: "in-progress" },
        { label: "Done", value: "done" },
      ],
    },
    enableColumnFilter: true,
  }),
  columnHelper.accessor("createdAt", {
    id: "createdAt",
    meta: { label: "Created", variant: "date" },
    enableColumnFilter: true,
  }),
]);

const config = createDataTableConfig({
  columns: {
    title: { variant: "text" },
    status: { variant: "select" },
    createdAt: { variant: "date" },
  },
  enableGlobalFilter: true,
});

const data: Task[] = [
  {
    id: "1",
    title: "Write docs",
    status: "todo",
    createdAt: new Date(2024, 4, 8),
  },
];

describe("DataTableColumnHeader sorting and hiding", () => {
  it.each([
    [true, true],
    [true, false],
    [false, true],
  ])(
    "offers sorting only when enableSorting is %s and hiding only when enableHiding is %s",
    (enableSorting, enableHiding) => {
      const { result } = renderHook(() =>
        useTable({
          features: dataTableFeatures,
          columns: columnHelper.columns([
            columnHelper.accessor("title", {
              meta: { label: "Title" },
              enableSorting,
              enableHiding,
            }),
          ]),
          data,
        }),
      );
      const column = result.current.getColumn("title");
      if (!column) throw new Error("Missing column");

      render(<DataTableColumnHeader column={column} />);
      fireEvent.keyDown(screen.getByRole("button", { name: "Title" }), {
        key: "Enter",
      });

      expect(screen.queryByText("Asc") !== null).toBe(enableSorting);
      expect(screen.queryByText("Desc") !== null).toBe(enableSorting);
      expect(screen.queryByText("Hide") !== null).toBe(enableHiding);
    },
  );

  it("shows a plain label when the column can neither sort nor hide", () => {
    const { result } = renderHook(() =>
      useTable({
        features: dataTableFeatures,
        columns: columnHelper.columns([
          columnHelper.accessor("title", {
            meta: { label: "Title" },
            enableSorting: false,
            enableHiding: false,
          }),
        ]),
        data,
      }),
    );
    const column = result.current.getColumn("title");
    if (!column) throw new Error("Missing column");

    render(<DataTableColumnHeader column={column} />);

    expect(screen.getByText("Title")).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("DataTableFilterMenu values", () => {
  it("shows the option labels of the chosen select values", () => {
    renderFilterMenu([
      {
        id: "status",
        value: ["in-progress", "done"],
        operator: "inArray",
        variant: "select",
        filterId: "status-0",
      },
    ]);
    openMenu();

    const text = screen.getByLabelText("Status filter values").textContent;
    expect(text).toContain("In progress");
    expect(text).toContain("Done");
    expect(text).not.toContain("in-progress");
  });

  it.each<{ value: ColumnFilterItem["value"]; label: RegExp }>([
    { value: "", label: /Pick a date/ },
    { value: ["", ""], label: /Pick a date/ },
    { value: ["2024-05-08", ""], label: /May 8, 2024/ },
  ])(
    "renders a between date filter with the value $value",
    ({ value, label }) => {
      renderFilterMenu([
        {
          id: "createdAt",
          value,
          operator: "isBetween",
          variant: "date",
          filterId: "createdAt-0",
        },
      ]);
      openMenu();

      const text = screen.getByLabelText("Created date filter").textContent;
      expect(text).not.toContain("Invalid");
      expect(text).toMatch(label);
    },
  );
});

describe("DataTableToolbar date range", () => {
  it("shows the date range from the URL on load", () => {
    const day = fc.date({
      min: new Date(2000, 0, 1),
      max: new Date(2040, 11, 31),
      noInvalidDate: true,
    });
    fc.assert(
      fc.property(day, day, (first, second) => {
        const [from, to] =
          first.getTime() <= second.getTime()
            ? [first, second]
            : [second, first];
        renderToolbar(`?createdAt=${toCalendarDay(from)},${toCalendarDay(to)}`);

        try {
          const text =
            screen.getByRole("button", { name: /^Created/ }).textContent ?? "";
          expect(text).toContain(formatDate(from));
          if (from.toDateString() !== to.toDateString()) {
            expect(text).toContain(formatDate(to));
          }
        } finally {
          cleanup();
        }
      }),
      { numRuns: 15 },
    );
  });
});

describe("CommandItem", () => {
  it("keeps an enabled item clickable", () => {
    render(
      <Command>
        <CommandList>
          <CommandItem>Todo</CommandItem>
        </CommandList>
      </Command>,
    );

    const item = screen.getByRole("option", { name: "Todo" });
    expect(item.getAttribute("data-disabled")).toBe("false");
    expect(
      item.className
        .split(/\s+/)
        .filter(
          (token) =>
            token.endsWith(":pointer-events-none") &&
            /^data-(disabled|\[disabled\]):/.test(token),
        ),
    ).toEqual([]);
  });
});

function toCalendarDay(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function renderToolbar(searchParams: string) {
  function Harness() {
    const { table } = useDataTable<Task>({
      state: useDataTableUrlState(config, { mode: "client" }),
      data,
      columns,
      getRowId: (row) => row.id,
    });

    return (
      <DataTable aria-label="Tasks" table={table}>
        <DataTableToolbar table={table} />
      </DataTable>
    );
  }

  render(
    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
      <Harness />
    </NuqsTestingAdapter>,
  );
}

function renderFilterMenu(filters: ColumnFilterItem[]) {
  const tableRef: { current?: Table<DataTableFeatures, Task> } = {};

  function Harness() {
    const { table } = useDataTable<Task>({
      state: useDataTableUrlState(config, { mode: "client" }),
      data,
      columns,
      getRowId: (row) => row.id,
    });
    tableRef.current = table;

    return (
      <DataTable aria-label="Tasks" table={table}>
        <DataTableFilterMenu table={table} />
      </DataTable>
    );
  }

  render(
    <NuqsTestingAdapter hasMemory>
      <Harness />
    </NuqsTestingAdapter>,
  );
  act(() => tableRef.current?.setColumnFilters(filters));
}

function openMenu() {
  fireEvent.click(screen.getByRole("button", { name: /^filter/i }));
}
