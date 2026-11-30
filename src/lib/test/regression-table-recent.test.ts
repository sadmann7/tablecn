import { createColumnHelper, useTable } from "@tanstack/react-table";
import { act, renderHook } from "@testing-library/react";
import * as fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { FilterOperator } from "@/lib/data-table-types";

import { dataTableFeatures } from "@/lib/data-table-features";
import { matchesFilter } from "@/lib/data-table-filters";
import { exportTableToCSV } from "@/lib/export";

interface Task {
  id: string;
  title: string;
}

const initialTimeZone = process.env.TZ;

afterEach(() => {
  if (initialTimeZone === undefined) delete process.env.TZ;
  else process.env.TZ = initialTimeZone;
});

describe("matchesFilter on dates", () => {
  it("matches every time of a calendar day and nothing outside it in any time zone", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(
          "America/New_York",
          "Australia/Adelaide",
          "Pacific/Auckland",
          "UTC",
        ),
        fc.date({
          min: new Date(2000, 0, 1),
          max: new Date(2040, 0, 1),
          noInvalidDate: true,
        }),
        fc.constantFrom("number", "date", "iso"),
        (timeZone, date, form) => {
          process.env.TZ = timeZone;
          expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(
            timeZone,
          );
          const cell =
            form === "number"
              ? date.getTime()
              : form === "date"
                ? date
                : date.toISOString();
          const day = getCalendarDay(date);
          const previousDay = getCalendarDay(
            new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1),
          );
          const nextDay = getCalendarDay(
            new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1),
          );

          expect(match(cell, "eq", day)).toBe(true);
          expect(match(cell, "ne", day)).toBe(false);
          expect(match(cell, "isBetween", [day, day])).toBe(true);
          expect(match(cell, "lte", day)).toBe(true);
          expect(match(cell, "gte", day)).toBe(true);
          expect(match(cell, "lt", day)).toBe(false);
          expect(match(cell, "gt", day)).toBe(false);
          expect(match(cell, "eq", previousDay)).toBe(false);
          expect(match(cell, "eq", nextDay)).toBe(false);
          expect(match(cell, "gt", previousDay)).toBe(true);
          expect(match(cell, "lt", nextDay)).toBe(true);
          expect(match(cell, "isBetween", [nextDay, ""])).toBe(false);
        },
      ),
    );
  });
});

describe("exportTableToCSV", () => {
  it("exports only the selected rows on the current page", async () => {
    const columnHelper = createColumnHelper<typeof dataTableFeatures, Task>();
    const data = Array.from({ length: 4 }, (_, index) => ({
      id: String(index),
      title: `Task ${index}`,
    }));
    const { result } = renderHook(() =>
      useTable({
        features: dataTableFeatures,
        columns: columnHelper.columns([
          columnHelper.accessor("title", { id: "title" }),
        ]),
        data,
        getRowId: (row) => row.id,
        initialState: { pagination: { pageIndex: 0, pageSize: 2 } },
      }),
    );
    act(() => {
      result.current.getRow("0").toggleSelected(true);
      result.current.getRow("3").toggleSelected(true);
    });
    let blob: Blob | undefined;
    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((value) => {
        blob = value as Blob;
        return "blob:tasks";
      });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    exportTableToCSV(result.current, { onlySelected: true });

    expect(await blob?.text()).toBe('title\n"Task 0"');
    createObjectURL.mockRestore();
    click.mockRestore();
  });
});

function match(
  cell: unknown,
  operator: FilterOperator,
  value: string | string[],
) {
  return matchesFilter(cell, { operator, variant: "date", value });
}

function getCalendarDay(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
