import { createColumnHelper } from "@tanstack/react-table";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as fc from "fast-check";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";

import type { DataTableFeatures } from "@/lib/data-table-features";

import { createDataTableConfig } from "@/lib/data-table-config";
import { DataTable as AriaDataTable } from "@/registry/bases/aria/components/data-table/data-table";
import { DataTableToolbar as AriaDataTableToolbar } from "@/registry/bases/aria/components/data-table/data-table-toolbar";
import { useDataTable as useAriaDataTable } from "@/registry/bases/aria/hooks/use-data-table";
import { DataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableToolbar } from "@/registry/bases/radix/components/data-table/data-table-toolbar";
import { useDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";

vi.mock("@/registry/bases/radix/ui/direction", () => ({
  useDirection: () => "ltr",
}));
vi.mock("@/registry/bases/aria/ui/direction", () => ({
  useDirection: () => "ltr",
}));

interface Task {
  id: string;
  hours: number;
  status: string;
}

const config = createDataTableConfig({
  columns: { hours: { variant: "number" }, status: { variant: "select" } },
  enableGlobalFilter: true,
});

const rows: Task[] = [
  { id: "1", hours: 2, status: "todo" },
  { id: "2", hours: 8, status: "done" },
];

describe("DataTableSliderFilter (radix)", () => {
  it("moves by 1 up to a range of 100, then by a power of ten", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1000, max: 1000 }),
        fc.integer({ min: 1, max: 1_000_000 }),
        (min, size) => {
          const max = min + size;
          const step =
            size <= 100 ? 1 : 10 ** Math.floor(Math.log10(size / 100));
          try {
            const { table } = renderRadixToolbar({
              columns: getColumns({ min, max }),
            });
            fireEvent.click(screen.getByRole("button", { name: /^Hours/ }));
            const [thumb] = screen.getAllByRole("slider");
            if (!thumb) throw new Error("Slider did not render");

            fireEvent.keyDown(thumb, { key: "ArrowRight" });

            expect(table.getColumn("hours")?.getFilterValue()).toEqual([
              min + step,
              max,
            ]);
          } finally {
            cleanup();
          }
        },
      ),
      { numRuns: 25 },
    );
  });

  it("disables the trigger when no rows give it a range", () => {
    renderRadixToolbar({ columns: getColumns(), data: [] });

    expect(
      screen.getByRole("button", { name: /^Hours/ }).hasAttribute("disabled"),
    ).toBe(true);
  });

  it("reads a range from the URL as numbers", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1000, max: 99_999 }),
        fc.integer({ min: 1000, max: 99_999 }),
        (first, second) => {
          const [start, end] =
            first <= second ? [first, second] : [second, first];
          try {
            renderRadixToolbar({
              columns: getColumns({ min: 0, max: 100_000 }),
              search: `?hours=${start},${end}`,
            });
            const trigger = screen.getByRole("button", { name: /^Hours/ });
            fireEvent.click(trigger);
            const inputs =
              document.querySelectorAll<HTMLInputElement>("input[type=number]");

            expect(trigger.textContent).toContain(
              `${start.toLocaleString()} - ${end.toLocaleString()}`,
            );
            expect(Array.from(inputs, (input) => input.value)).toEqual([
              String(start),
              String(end),
            ]);
          } finally {
            cleanup();
          }
        },
      ),
      { numRuns: 15 },
    );
  });
});

describe("DataTableSliderFilter (aria)", () => {
  it("lets the slider reach both column bounds for any range", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1000, max: 1000 }),
        fc.integer({ min: 1, max: 100_000 }),
        (min, size) => {
          const max = min + size;
          try {
            renderAriaToolbar(getColumns({ min, max }));
            fireEvent.click(screen.getByRole("button", { name: /^Hours/ }));

            expect(
              screen
                .getAllByRole("slider")
                .map((thumb) => (thumb as HTMLInputElement).value),
            ).toEqual([String(min), String(max)]);
          } finally {
            cleanup();
          }
        },
      ),
      { numRuns: 25 },
    );
  });
});

describe("DataTableFacetedFilter (radix)", () => {
  it("formats option counts for the locale", () => {
    renderRadixToolbar({ columns: getColumns() });

    fireEvent.click(screen.getByRole("button", { name: /^Status/ }));

    expect(screen.getByText((12345).toLocaleString())).toBeTruthy();
  });
  it("shows new option counts when the server sends them", () => {
    function Harness({ todoCount }: { todoCount: number }) {
      const { table } = useDataTable<Task>({
        state: useDataTableUrlState(config),
        data: rows,
        columns: getColumns({ min: 0, max: 24, todoCount }),
        rowCount: rows.length,
        getRowId: (row) => row.id,
      });

      return (
        <DataTable aria-label="Tasks" table={table}>
          <DataTableToolbar table={table} />
        </DataTable>
      );
    }

    const view = render(
      <NuqsTestingAdapter hasMemory>
        <Harness todoCount={3} />
      </NuqsTestingAdapter>,
    );
    view.rerender(
      <NuqsTestingAdapter hasMemory>
        <Harness todoCount={4} />
      </NuqsTestingAdapter>,
    );
    fireEvent.click(screen.getByRole("button", { name: /^Status/ }));

    expect(screen.getByRole("option", { name: /^Todo/ }).textContent).toBe(
      "Todo, 4",
    );
  });
});

function renderAriaToolbar(columns: ReturnType<typeof getColumns>) {
  function Harness() {
    const { table } = useAriaDataTable<Task>({
      state: useDataTableUrlState(config, { mode: "client" }),
      data: rows,
      columns,
      getRowId: (row) => row.id,
    });

    return (
      <AriaDataTable aria-label="Tasks" table={table}>
        <AriaDataTableToolbar table={table} />
      </AriaDataTable>
    );
  }

  render(
    <NuqsTestingAdapter hasMemory>
      <Harness />
    </NuqsTestingAdapter>,
  );
}

function renderRadixToolbar({
  columns,
  data = rows,
  search = "",
}: {
  columns: ReturnType<typeof getColumns>;
  data?: Task[];
  search?: string;
}) {
  const tableRef: {
    current?: ReturnType<typeof useDataTable<Task>>["table"];
  } = {};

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
        <DataTableToolbar table={table} />
      </DataTable>
    );
  }

  render(
    <NuqsTestingAdapter hasMemory searchParams={search}>
      <Harness />
    </NuqsTestingAdapter>,
  );

  const table = tableRef.current;
  if (!table) throw new Error("Table did not render");

  return { table };
}

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

function getColumns({
  min,
  max,
  todoCount = 12345,
}: { min?: number; max?: number; todoCount?: number } = {}) {
  return columnHelper.columns([
    columnHelper.accessor("hours", {
      id: "hours",
      meta: { label: "Hours", variant: "number", min, max },
      enableColumnFilter: true,
    }),
    columnHelper.accessor("status", {
      id: "status",
      meta: {
        label: "Status",
        variant: "select",
        options: [
          { label: "Todo", value: "todo", count: todoCount },
          { label: "Done", value: "done", count: 7 },
        ],
      },
      enableColumnFilter: true,
    }),
  ]);
}
