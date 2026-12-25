import type { Row } from "@tanstack/react-table";

import { describe, expect, it } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";
import type { FilterValue } from "@/lib/data-grid-types";

import {
  getFilterFn,
  getFilterValueForOperator,
} from "@/lib/data-grid-filters";

describe("getFilterFn", () => {
  it("should match text operators case-insensitively", () => {
    expect(matches("Engineering", { operator: "contains", value: "GIN" })).toBe(
      true,
    );
    expect(
      matches("Engineering", { operator: "notContains", value: "gin" }),
    ).toBe(false);
    expect(matches("Sales", { operator: "equals", value: "sales" })).toBe(true);
    expect(matches("Sales", { operator: "notEquals", value: "sales" })).toBe(
      false,
    );
    expect(matches("Sales", { operator: "startsWith", value: "sa" })).toBe(
      true,
    );
    expect(matches("Sales", { operator: "endsWith", value: "LES" })).toBe(true);
  });

  it("should compare numbers", () => {
    expect(matches(41, { operator: "greaterThan", value: 40 })).toBe(true);
    expect(matches(40, { operator: "greaterThanOrEqual", value: 40 })).toBe(
      true,
    );
    expect(matches(40, { operator: "lessThan", value: 40 })).toBe(false);
    expect(matches(40, { operator: "lessThanOrEqual", value: 40 })).toBe(true);
    expect(matches(40, { operator: "equals", value: 40 })).toBe(true);
    expect(
      matches(80, { operator: "isBetween", value: 60, endValue: 120 }),
    ).toBe(true);
    expect(
      matches(130, { operator: "isBetween", value: 60, endValue: 120 }),
    ).toBe(false);
  });

  it("leaves empty cells out of number comparisons", () => {
    const filters: FilterValue[] = [
      { operator: "greaterThan", value: 5 },
      { operator: "greaterThanOrEqual", value: 5 },
      { operator: "lessThan", value: 5 },
      { operator: "lessThanOrEqual", value: 5 },
      { operator: "isBetween", value: 1, endValue: 100 },
    ];

    for (const filter of filters) {
      for (const cellValue of [null, undefined, "", Number.NaN]) {
        expect(matches(cellValue, filter), filter.operator).toBe(false);
      }
    }
    expect(matches(0, { operator: "lessThan", value: 5 })).toBe(true);
    expect(matches(0, { operator: "isBetween", value: -1, endValue: 1 })).toBe(
      true,
    );
  });

  it("shows every row until a number range has both ends", () => {
    expect(matches(null, { operator: "isBetween", value: 1 })).toBe(true);
    expect(matches(0, { operator: "isBetween", value: 1 })).toBe(true);
    expect(
      matches(null, {
        operator: "isBetween",
        value: undefined,
        endValue: 100,
      }),
    ).toBe(true);
  });

  it("should compare dates only for date operators", () => {
    expect(
      matches("2021-03-04", { operator: "after", value: "2021-01-01" }),
    ).toBe(true);
    expect(
      matches("2021-03-04", { operator: "onOrBefore", value: "2021-03-04" }),
    ).toBe(true);
    expect(
      matches("2021-03-04", {
        operator: "isBetween",
        value: "2021-01-01",
        endValue: "2021-12-31",
      }),
    ).toBe(true);
    expect(
      matches(new Date("2021-03-04T10:00:00"), {
        operator: "equals",
        value: "2021-03-04T18:00:00",
      }),
    ).toBe(true);
    expect(matches("not a date", { operator: "before", value: "2021" })).toBe(
      false,
    );
  });

  it("should match select and multi-select options", () => {
    expect(matches("Remote", { operator: "is", value: "Remote" })).toBe(true);
    expect(matches("Remote", { operator: "isNot", value: "Remote" })).toBe(
      false,
    );
    expect(matches(["React", "SQL"], { operator: "is", value: "SQL" })).toBe(
      true,
    );
    expect(
      matches(["Python"], { operator: "isAnyOf", value: ["React", "SQL"] }),
    ).toBe(false);
    expect(
      matches("HR", { operator: "isNoneOf", value: ["Sales", "HR"] }),
    ).toBe(false);
  });

  it("should handle empty values and booleans", () => {
    expect(matches([], { operator: "isEmpty" })).toBe(true);
    expect(matches("x", { operator: "isNotEmpty" })).toBe(true);
    expect(matches(true, { operator: "isTrue" })).toBe(true);
    expect(matches(undefined, { operator: "isFalse" })).toBe(true);
    expect(matches("anything", { operator: "contains", value: "" })).toBe(true);
  });

  it("should use the latest values when a filter object is replaced", () => {
    expect(matches("Sales", { operator: "contains", value: "sal" })).toBe(true);
    expect(matches("Sales", { operator: "contains", value: "hr" })).toBe(false);
  });
});

const filterFn = getFilterFn<Record<string, unknown>>();

function matches(cellValue: unknown, filter: FilterValue) {
  const row = {
    original: { column: cellValue },
    index: 0,
    table: {
      getColumn: () => ({
        columnDef: {},
        accessorFn: (original: Record<string, unknown>) => original.column,
      }),
    },
  } as unknown as Row<DataGridFeatures, Record<string, unknown>>;
  return filterFn(row, "column", filter, () => {});
}

describe("getFilterValueForOperator", () => {
  it("wraps a single value when switching to a multi-value operator", () => {
    expect(getFilterValueForOperator("active", "isAnyOf")).toEqual(["active"]);
    expect(getFilterValueForOperator("active", "isNoneOf")).toEqual(["active"]);
    expect(getFilterValueForOperator("", "isAnyOf")).toBeUndefined();
    expect(getFilterValueForOperator(undefined, "isAnyOf")).toBeUndefined();
  });

  it("keeps the first value when switching to a single-value operator", () => {
    expect(getFilterValueForOperator(["active"], "is")).toBe("active");
    expect(getFilterValueForOperator(["active", "pro"], "isNot")).toBe(
      "active",
    );
    expect(getFilterValueForOperator([], "is")).toBeUndefined();
  });

  it("leaves values alone between operators of the same shape", () => {
    expect(getFilterValueForOperator("active", "isNot")).toBe("active");
    expect(getFilterValueForOperator(["a", "b"], "isNoneOf")).toEqual([
      "a",
      "b",
    ]);
    expect(getFilterValueForOperator("active", "isEmpty")).toBe("active");
    expect(getFilterValueForOperator(5, "greaterThan")).toBe(5);
  });
});
