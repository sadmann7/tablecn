import type { ColumnDef } from "@tanstack/react-table";

import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";
import type { FilterOperator, FilterValue } from "@/lib/data-grid-types";

import { getFilterFn } from "@/lib/data-grid-filters";
import {
  formatDateForDisplay,
  getDateCellValue,
  parseLocalDate,
} from "@/lib/data-grid-utils";
import { DataGridFilterMenu as BaseDataGridFilterMenu } from "@/registry/bases/base/components/data-grid/data-grid-filter-menu";
import { useDataGrid as useBaseDataGrid } from "@/registry/bases/base/hooks/use-data-grid";
import { DataGridFilterMenu as RadixDataGridFilterMenu } from "@/registry/bases/radix/components/data-grid/data-grid-filter-menu";
import { useDataGrid as useRadixDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";
import { DataGridFilterMenu as UiSdkDataGridFilterMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-filter-menu";
import { useDataGrid as useUiSdkDataGrid } from "@/registry/bases/ui-sdk/hooks/use-data-grid";

interface Skater {
  id: string;
  started: string | Date | null;
  notes: string;
}

const initialTimeZone = process.env.TZ;
const timeZones = [
  "UTC",
  "America/New_York",
  "Pacific/Pago_Pago",
  "Asia/Dhaka",
  "Pacific/Kiritimati",
];
const filterFn = getFilterFn<Skater>();
const columns: ColumnDef<DataGridFeatures, Skater>[] = [
  {
    id: "started",
    accessorKey: "started",
    filterFn,
    meta: { label: "Started", variant: "date" },
  },
  { id: "notes", accessorKey: "notes", filterFn, meta: { label: "Notes" } },
];

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  if (initialTimeZone === undefined) delete process.env.TZ;
  else process.env.TZ = initialTimeZone;
});

describe.each(timeZones)("date filters in %s", (timeZone) => {
  beforeEach(() => {
    process.env.TZ = timeZone;
  });

  const matchingDays: [FilterOperator, number[]][] = [
    ["equals", [15]],
    ["notEquals", [14, 16, 17, 18]],
    ["before", [14]],
    ["after", [16, 17, 18]],
    ["onOrBefore", [14, 15]],
    ["onOrAfter", [15, 16, 17, 18]],
    ["isBetween", [15, 16, 17]],
  ];
  const days = [14, 15, 16, 17, 18];

  describe.each([
    ["date-only text", (day: number) => `2024-01-${day}`],
    ["UTC midnight text", (day: number) => `2024-01-${day}T00:00:00.000Z`],
    ["UTC late evening text", (day: number) => `2024-01-${day}T23:59:59.999Z`],
    ["text with an offset", (day: number) => `2024-01-${day}T23:30:00+09:00`],
    ["text without a zone", (day: number) => `2024-01-${day}T00:15:00`],
    ["a Date at midnight", (day: number) => new Date(2024, 0, day)],
    [
      "a Date just before midnight",
      (day: number) => new Date(2024, 0, day, 23, 59, 59, 999),
    ],
  ])("%s", (_name, getValue) => {
    it.each([
      ["days", "2024-01-15", "2024-01-17"],
      ["saved timestamps", undefined, undefined],
    ])("matches %s", (_format, from, to) => {
      const value = from ?? new Date(2024, 0, 15).toISOString();
      const endValue = to ?? new Date(2024, 0, 17).toISOString();

      for (const [operator, expected] of matchingDays) {
        const filter = { operator, value, endValue };
        expect(
          days.filter((day) => matches(getValue(day), filter)),
          operator,
        ).toEqual(expected);
      }
    });

    it("agrees with the day the cell shows", () => {
      const cellValue = getValue(15);

      expect(
        formatDateForDisplay(cellValue, {
          locale: "en-US",
          timeZone: process.env.TZ,
        }),
      ).toBe("1/15/2024");
      expect(
        matches(cellValue, { operator: "equals", value: "2024-01-15" }),
      ).toBe(true);
    });
  });
});

describe.each([
  ["America/New_York", 2, 10],
  ["America/New_York", 10, 3],
  // Clocks skip midnight itself on these days.
  ["America/Havana", 2, 10],
  ["Africa/Cairo", 3, 26],
])(
  "date filters across a clock change in %s, month index %i",
  (timeZone, month, day) => {
    it("keeps every hour of the day on that day", () => {
      process.env.TZ = timeZone;
      const value = getDateCellValue(new Date(2024, month, day));

      for (let hour = 0; hour < 24; hour++) {
        const cellValue = new Date(2024, month, day, hour, 30);
        expect(matches(cellValue, { operator: "equals", value })).toBe(true);
        expect(matches(cellValue, { operator: "before", value })).toBe(false);
        expect(matches(cellValue, { operator: "after", value })).toBe(false);
        expect(
          matches(cellValue, { operator: "isBetween", value, endValue: value }),
        ).toBe(true);
      }
      expect(
        matches(new Date(2024, month, day - 1, 23, 59), {
          operator: "before",
          value,
        }),
      ).toBe(true);
      expect(
        matches(new Date(2024, month, day + 1), { operator: "after", value }),
      ).toBe(true);
    });
  },
);

describe("date filters without a date to compare", () => {
  it.each([
    "before",
    "after",
    "onOrBefore",
    "onOrAfter",
    "isBetween",
    "equals",
  ] as const)("leaves empty and unreadable cells out of %s", (operator) => {
    const filter = { operator, value: "2024-01-15", endValue: "2024-01-17" };

    for (const cellValue of [
      null,
      undefined,
      "",
      "soon",
      new Date(Number.NaN),
    ]) {
      expect(matches(cellValue, filter)).toBe(false);
    }
  });

  it("shows every row until the filter has its dates", () => {
    expect(matches("2024-01-15", { operator: "before", value: "" })).toBe(true);
    expect(matches("2024-01-15", { operator: "before", value: "soon" })).toBe(
      true,
    );
    expect(
      matches("2024-01-15", { operator: "isBetween", value: "2024-01-16" }),
    ).toBe(true);
  });

  it("compares dates in a text column as text", () => {
    const filter = { operator: "equals", value: "2024-01-15" } as const;

    expect(matches("2024-01-15", filter, "notes")).toBe(true);
    expect(matches("2024-01-15T00:00:00Z", filter, "notes")).toBe(false);
  });
});

describe.each([
  ["radix", RadixDataGridFilterMenu, useRadixDataGrid],
  ["base", BaseDataGridFilterMenu, useBaseDataGrid],
  ["ui-sdk", UiSdkDataGridFilterMenu, useUiSdkDataGrid],
])("data grid dates (%s)", (_base, DataGridFilterMenu, useDataGrid) => {
  const clipboard = { text: "" };

  beforeEach(() => {
    clipboard.text = "";
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: (text: string) => {
          clipboard.text = text;
          return Promise.resolve();
        },
        readText: () => Promise.resolve(clipboard.text),
      },
      configurable: true,
    });
  });

  describe.each(["America/New_York", "Asia/Dhaka"])("in %s", (timeZone) => {
    beforeEach(() => {
      process.env.TZ = timeZone;
    });

    it.each([
      ["equals", [15], ["15"]],
      ["isBetween", [15, 17], ["15", "16", "17"]],
    ] as const)(
      "filters by the day picked for %s",
      async (operator, picked, expected) => {
        vi.useFakeTimers({ toFake: ["Date"], now: new Date(2024, 0, 10) });
        const { result } = renderHook(() =>
          useDataGrid({
            data: [14, 15, 16, 17, 18].map((day) => ({
              id: String(day),
              started: `2024-01-${day}`,
              notes: "",
            })),
            columns,
            getRowId: (row) => row.id,
            initialState: {
              columnFilters: [
                { id: "started", value: { operator, value: "" } },
              ],
            },
          }),
        );
        const { table } = result.current;
        render(<DataGridFilterMenu table={table} />);
        fireEvent.click(screen.getByRole("button", { name: /filter/i }));
        fireEvent.click(await screen.findByRole("button", { name: /pick a/i }));
        for (const day of picked) {
          const element = await screen.findByText(String(day), {
            selector: "[role=grid] *",
          });
          fireEvent.click(element.closest("button") ?? element);
        }

        expect(table.getFilteredRowModel().rows.map((row) => row.id)).toEqual(
          expected,
        );
      },
    );

    it.each([
      ["equals", undefined],
      ["isBetween", "2024-01-17"],
    ] as const)(
      "opens the %s calendar on the picked month",
      async (operator, endValue) => {
        vi.useFakeTimers({ toFake: ["Date"], now: new Date(2024, 5, 10) });
        const { result } = renderHook(() =>
          useDataGrid({
            data: [{ id: "15", started: "2024-01-15", notes: "" }],
            columns,
            getRowId: (row) => row.id,
            initialState: {
              columnFilters: [
                {
                  id: "started",
                  value: { operator, value: "2024-01-15", endValue },
                },
              ],
            },
          }),
        );
        render(<DataGridFilterMenu table={result.current.table} />);
        fireEvent.click(screen.getByRole("button", { name: /filter/i }));
        fireEvent.click(await screen.findByRole("button", { name: /2024/ }));

        const month = await screen.findByRole<HTMLSelectElement>("combobox", {
          name: /month/i,
        });

        expect(month.selectedIndex).toBe(0);
      },
    );

    it("pastes the day that was copied, from another app or the grid", async () => {
      const grid = renderGrid([null, null]);

      clipboard.text = "2024-01-15";
      await grid.paste("0", "started");
      expect(grid.getDay("0")).toBe("1/15/2024");
      await grid.paste("0", "notes");
      expect(grid.getRow("0")?.notes).toBe(
        new Date(2024, 0, 15).toLocaleDateString(),
      );

      await grid.copy("0", "started");
      await grid.paste("1", "started");
      expect(grid.getDay("1")).toBe("1/15/2024");
    });

    it.each([
      ["date-only text", () => "2024-01-15"],
      ["a UTC midnight timestamp", () => "2024-01-15T00:00:00.000Z"],
      ["a late timestamp", () => "2024-01-15T23:30:00.000Z"],
      ["a Date near midnight", () => new Date(2024, 0, 15, 23, 30)],
      ["a Date at midnight", () => new Date(2024, 0, 15)],
    ])(
      "copies, fills and undoes %s without changing it",
      async (_name, getValue) => {
        const value = getValue();
        const grid = renderGrid([value, null, "2024-03-01", null]);
        await grid.copy("0", "started");
        act(() =>
          grid.getTable().selectCellRange({
            anchorRowId: "1",
            anchorColumnId: "started",
            focusRowId: "3",
            focusColumnId: "started",
          }),
        );
        await act(() => grid.getTable().pasteCells());

        expect(["1", "2", "3"].map((id) => grid.getRow(id)?.started)).toEqual([
          value,
          value,
          value,
        ]);

        act(() => void grid.getTable().undo());
        expect(["1", "2", "3"].map((id) => grid.getRow(id)?.started)).toEqual([
          null,
          "2024-03-01",
          null,
        ]);
        act(() => void grid.getTable().redo());
        expect(["1", "2", "3"].map((id) => grid.getRow(id)?.started)).toEqual([
          value,
          value,
          value,
        ]);

        await grid.copy("0", "started");
        await grid.paste("1", "notes");
        expect(grid.getRow("1")?.notes).toBe(
          new Date(2024, 0, 15).toLocaleDateString(),
        );
      },
    );
  });

  it.each([
    ["America/New_York", "2024-01-15T23:30:00.000-05:00"],
    ["Asia/Dhaka", "2024-01-15T23:30:00.000+06:00"],
  ])("copies a Date with its local day in %s", async (timeZone, text) => {
    process.env.TZ = timeZone;
    const value = new Date(2024, 0, 15, 23, 30);
    const grid = renderGrid([value]);

    await grid.copy("0", "started");

    expect(clipboard.text).toBe(text);
    expect(new Date(clipboard.text)).toEqual(value);
  });

  it.each(["America/New_York", "Asia/Dhaka"])(
    "pastes the kind of value the column holds in %s",
    async (timeZone) => {
      process.env.TZ = timeZone;
      const texts = ["2024-01-15", "1/15/2024", "2024-01-15T00:00:00.000Z"];
      for (const text of texts) {
        const dates = renderGrid([new Date(2024, 5, 1), null]);
        clipboard.text = text;
        await dates.paste("1", "started");
        expect(dates.getRow("1")?.started).toBeInstanceOf(Date);
        expect(dates.getDay("1")).toBe("1/15/2024");

        const strings = renderGrid(["2024-06-01", null]);
        await strings.paste("1", "started");
        expect(strings.getRow("1")?.started).toBe(
          text.includes("T") ? text : "2024-01-15",
        );
      }
    },
  );

  it("keeps pasting Dates into a column where one was edited as text", async () => {
    process.env.TZ = "America/New_York";
    const value = new Date(2024, 0, 15, 9);
    const grid = renderGrid(["2024-01-20", value, new Date(2024, 5, 1)]);
    await grid.copy("1", "started");
    await grid.paste("2", "started");

    expect(grid.getRow("2")?.started).toEqual(value);
  });

  it("copies the day of a date from before standard time", async () => {
    process.env.TZ = "Europe/Paris";
    const grid = renderGrid([new Date(1900, 5, 15), null]);
    await grid.copy("0", "started");
    await grid.paste("1", "started");

    expect(getDateCellValue(grid.getRow("1")?.started)).toBe("1900-06-15");
  });

  it("skips dates that don't exist", async () => {
    const grid = renderGrid(["2024-01-15"]);
    clipboard.text = "2024-02-30T00:00:00Z";
    await grid.paste("0", "started");

    expect(grid.getRow("0")?.started).toBe("2024-01-15");
  });

  function renderGrid(started: Skater["started"][]) {
    let data: Skater[] = started.map((value, index) => ({
      id: String(index),
      started: value,
      notes: "",
    }));
    const { result, rerender } = renderHook<
      ReturnType<typeof useDataGrid<Skater>>,
      undefined
    >(() =>
      useDataGrid({
        data,
        columns,
        getRowId: (row) => row.id,
        enablePaste: true,
        onDataChange: (next) => {
          data = next;
        },
      }),
    );
    const getTable = () => result.current.table;
    const getRow = (id: string) => data.find((row) => row.id === id);

    function select(rowId: string, columnId: string) {
      act(() => {
        getTable().setFocusedCell(rowId, columnId);
        getTable().selectCellRange({
          anchorRowId: rowId,
          anchorColumnId: columnId,
          focusRowId: rowId,
          focusColumnId: columnId,
        });
      });
    }

    return {
      getTable,
      getRow,
      getDay: (id: string) => {
        const value = getRow(id)?.started;
        expect(parseLocalDate(value)).not.toBeNull();
        return formatDateForDisplay(value, {
          locale: "en-US",
          timeZone: process.env.TZ,
        });
      },
      copy: async (rowId: string, columnId: string) => {
        select(rowId, columnId);
        await act(() => getTable().copySelectedCells());
      },
      paste: async (rowId: string, columnId: string) => {
        select(rowId, columnId);
        await act(() => getTable().pasteCells());
        rerender();
      },
    };
  }
});

function matches(
  cellValue: unknown,
  filter: FilterValue,
  columnId = "started",
) {
  const column = columns.find((item) => item.id === columnId);
  const row = {
    original: { [columnId]: cellValue },
    index: 0,
    table: {
      getColumn: () => ({
        columnDef: column,
        accessorFn: (original: Record<string, unknown>) => original[columnId],
      }),
    },
  } as unknown as Parameters<typeof filterFn>[0];
  return filterFn(row, columnId, filter, () => {});
}
