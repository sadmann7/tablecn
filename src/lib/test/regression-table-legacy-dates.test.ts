import { PgDialect } from "drizzle-orm/pg-core";
import * as fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";

import { filterColumns } from "@/app/lib/filter-columns";
import { tasks } from "@/db/schema";
import { parseColumnFilter } from "@/lib/data-table-parsers";
import { getDateFilterLabel } from "@/lib/data-table-utils";
import { formatDate } from "@/lib/format";

const dialect = new PgDialect();

const timeZones = [
  "America/Los_Angeles",
  "America/St_Johns",
  "Pacific/Pago_Pago",
  "Asia/Kolkata",
  "Pacific/Kiritimati",
];

const calendarDay = fc.record({
  year: fc.integer({ min: 1990, max: 2040 }),
  month: fc.integer({ min: 1, max: 12 }),
  day: fc.integer({ min: 1, max: 28 }),
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("date filters across time zones", () => {
  it("keeps a calendar day from the URL on that day in the label and the query", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...timeZones),
        calendarDay,
        calendarDay,
        (timeZone, first, second) => {
          vi.stubEnv("TZ", timeZone);
          const [from, to] = [toLocalDate(first), toLocalDate(second)].sort(
            (a, b) => a.getTime() - b.getTime(),
          );
          if (!from || !to) throw new Error("Missing date");

          const filter = parseColumnFilter(
            "createdAt",
            "date",
            `${toCalendarDay(from)},${toCalendarDay(to)}`,
          );

          const label =
            from.getTime() === to.getTime()
              ? formatDate(from, { month: "short" })
              : `${formatDate(from, { month: "short" })} - ${formatDate(to, { month: "short" })}`;
          expect(getDateFilterLabel(filter)).toBe(label);

          const statement = filterColumns({
            table: tasks,
            filters: [{ ...filter, filterId: "createdAt-0" }],
            joinOperator: "and",
          });
          if (!statement) throw new Error("Missing condition");
          expect(dialect.sqlToQuery(statement).params).toEqual([
            from.toISOString(),
            new Date(
              to.getFullYear(),
              to.getMonth(),
              to.getDate(),
              23,
              59,
              59,
              999,
            ).toISOString(),
          ]);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("getDateFilterLabel", () => {
  it("shows no label instead of an invalid date for an empty or broken value", () => {
    const brokenValue = fc.constantFrom(
      "",
      " ",
      "undefined",
      "null",
      "NaN",
      "2024-13-40",
      "2024-02-30",
    );
    fc.assert(
      fc.property(
        fc.oneof(brokenValue, fc.array(brokenValue, { maxLength: 2 })),
        fc.constantFrom("isBetween", "eq", "lt", "gte"),
        (value, operator) => {
          expect(
            getDateFilterLabel({
              id: "createdAt",
              value,
              operator,
              variant: "date",
              filterId: "createdAt-0",
            }),
          ).toBeUndefined();
        },
      ),
    );
  });
});

function toLocalDate({
  year,
  month,
  day,
}: {
  year: number;
  month: number;
  day: number;
}) {
  return new Date(year, month - 1, day);
}

function toCalendarDay(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
