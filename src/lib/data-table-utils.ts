import type {
  Column,
  ColumnDef,
  ColumnFilter,
  RowData,
  SortingState,
  Table,
} from "@tanstack/react-table";

import { clamp } from "@base-ui/utils/clamp";

import type { DataTableFeatures } from "@/lib/data-table-features";
import type {
  ColumnFilterItem,
  ColumnNumberOptions,
  ColumnSelectOption,
  DataTableColumnMeta,
  DataTableFacets,
  FilterOperator,
  FilterOperatorOption,
  FilterVariant,
} from "@/lib/data-table-types";

import { formatDate } from "@/lib/format";

export const FILTER_VARIANTS = [
  "text",
  "number",
  "date",
  "boolean",
  "select",
] as const;

export const FILTER_OPERATORS = {
  iLike: "ilike",
  notILike: "not.ilike",
  eq: "eq",
  ne: "neq",
  inArray: "in",
  notInArray: "not.in",
  isEmpty: "is.empty",
  isNotEmpty: "not.is.empty",
  lt: "lt",
  lte: "lte",
  gt: "gt",
  gte: "gte",
  isBetween: "between",
} as const;

export const JOIN_OPERATORS = ["and", "or"] as const;

export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 30, 40, 50] as const;

export const SORT_ORDERS = [
  { label: "Asc", value: "asc" },
  { label: "Desc", value: "desc" },
] as const;

const TEXT_OPERATORS = [
  { label: "Contains", value: "iLike" },
  { label: "Does not contain", value: "notILike" },
  { label: "Is", value: "eq" },
  { label: "Is not", value: "ne" },
  { label: "Is empty", value: "isEmpty" },
  { label: "Is not empty", value: "isNotEmpty" },
] satisfies FilterOperatorOption[];

const NUMERIC_OPERATORS = [
  { label: "Is", value: "eq" },
  { label: "Is not", value: "ne" },
  { label: "Is less than", value: "lt" },
  { label: "Is less than or equal to", value: "lte" },
  { label: "Is greater than", value: "gt" },
  { label: "Is greater than or equal to", value: "gte" },
  { label: "Is between", value: "isBetween" },
  { label: "Is empty", value: "isEmpty" },
  { label: "Is not empty", value: "isNotEmpty" },
] satisfies FilterOperatorOption[];

const DATE_OPERATORS = [
  { label: "Is", value: "eq" },
  { label: "Is not", value: "ne" },
  { label: "Is before", value: "lt" },
  { label: "Is after", value: "gt" },
  { label: "Is on or before", value: "lte" },
  { label: "Is on or after", value: "gte" },
  { label: "Is between", value: "isBetween" },
  { label: "Is empty", value: "isEmpty" },
  { label: "Is not empty", value: "isNotEmpty" },
] satisfies FilterOperatorOption[];

const SELECT_OPERATORS = [
  { label: "Has any of", value: "inArray" },
  { label: "Has none of", value: "notInArray" },
  { label: "Is", value: "eq" },
  { label: "Is not", value: "ne" },
  { label: "Is empty", value: "isEmpty" },
  { label: "Is not empty", value: "isNotEmpty" },
] satisfies FilterOperatorOption[];

const BOOLEAN_OPERATORS = [
  { label: "Is", value: "eq" },
  { label: "Is not", value: "ne" },
] satisfies FilterOperatorOption[];

const FILTER_OPERATORS_BY_VARIANT: Record<
  FilterVariant,
  FilterOperatorOption[]
> = {
  text: TEXT_OPERATORS,
  number: NUMERIC_OPERATORS,
  date: DATE_OPERATORS,
  boolean: BOOLEAN_OPERATORS,
  select: SELECT_OPERATORS,
};

const CALENDAR_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const UNBOUNDED_RANGE: [number, number] = [-Infinity, Infinity];

const DATA_TABLE_SELECTOR = '[data-slot="data-table"]';
const POPOVER_SELECTOR = '[role="dialog"], [role="listbox"], [role="menu"]';

export function getColumnId<TData extends RowData>(
  column: ColumnDef<DataTableFeatures, TData>,
) {
  const accessorKey = "accessorKey" in column ? column.accessorKey : undefined;
  return (
    column.id ??
    (accessorKey === undefined
      ? undefined
      : String(accessorKey).replaceAll(".", "_")) ??
    (typeof column.header === "string" ? column.header : undefined)
  );
}

export function getFilterVariant(
  meta: DataTableColumnMeta | undefined,
): FilterVariant {
  const variant = meta?.variant;
  return FILTER_VARIANTS.find((item) => item === variant) ?? "text";
}

export function getColumnNumberOptions(
  meta: DataTableColumnMeta | undefined,
): ColumnNumberOptions | undefined {
  return meta?.variant === "number" ? meta : undefined;
}

export function getIsNumberRangeColumn<TData extends RowData>(
  column: Column<DataTableFeatures, TData>,
) {
  const options = getColumnNumberOptions(column.columnDef.meta);
  if (typeof options?.min === "number" && typeof options.max === "number") {
    return true;
  }
  return !column.table.options.manualFiltering;
}

export function getColumnSelectOptions(
  meta: DataTableColumnMeta | undefined,
): ColumnSelectOption[] {
  return meta?.variant === "select" ? (meta.options ?? []) : [];
}

export function getRowFacets<TData extends RowData>(
  table: Table<DataTableFeatures, TData>,
) {
  const facets: DataTableFacets = {};

  for (const column of table.getAllLeafColumns()) {
    const { meta } = column.columnDef;
    if (getColumnNumberOptions(meta)) {
      const range = getColumnRange(table, column.id);
      if (range) facets[column.id] = range;
    } else if (getColumnSelectOptions(meta).length > 0) {
      const counts = new Map<string, number>();
      for (const [value, count] of column.getFacetedUniqueValues()) {
        const key = stringifyFilterValue(value);
        counts.set(key, (counts.get(key) ?? 0) + count);
      }
      facets[column.id] = Object.fromEntries(counts);
    }
  }

  return facets;
}

export function getDefaultFilter<TData extends RowData>(
  column: Column<DataTableFeatures, TData>,
) {
  const variant = getFilterVariant(column.columnDef.meta);

  return {
    id: column.id,
    variant,
    operator: getDefaultFilterOperator(variant),
    value: "",
  };
}

export function getFilterOperators(filterVariant: FilterVariant) {
  return FILTER_OPERATORS_BY_VARIANT[filterVariant] ?? [];
}

export function getDefaultFilterOperator(filterVariant: FilterVariant) {
  const operators = getFilterOperators(filterVariant);

  return operators[0]?.value ?? (filterVariant === "text" ? "iLike" : "eq");
}

export function getPlainFilterOperator(
  variant: FilterVariant,
  isList: boolean,
): FilterOperator {
  if (variant === "select") return "inArray";
  if (isList && (variant === "number" || variant === "date")) {
    return "isBetween";
  }
  return variant === "text" ? "iLike" : "eq";
}

export function getIsValuelessOperator(operator: FilterOperator) {
  return operator === "isEmpty" || operator === "isNotEmpty";
}

export function coerceFilterValue(
  operator: FilterOperator,
  value: string | string[],
) {
  if (getIsValuelessOperator(operator)) return "";

  if (operator === "inArray" || operator === "notInArray") {
    if (Array.isArray(value)) return value;
    return value ? [value] : [];
  }

  if (operator === "isBetween") {
    return Array.isArray(value) ? value : [value, ""];
  }

  if (Array.isArray(value)) return value.find((item) => item !== "") ?? "";

  return value;
}

export function getSelectFilterValue(filter: ColumnFilterItem) {
  if (filter.operator === "inArray" || filter.operator === "notInArray") {
    return Array.isArray(filter.value) ? filter.value : [];
  }

  return typeof filter.value === "string" ? filter.value : undefined;
}

export function stringifyFilterValue(value: unknown): string {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  // oxlint-disable-next-line typescript/no-unnecessary-type-assertion -- narrows `unknown` for no-base-to-string
  return String(value as string | number | boolean | bigint);
}

export function parseNumber(value: unknown) {
  if (value === "" || value == null) return Number.NaN;
  return typeof value === "number" ? value : Number(value);
}

export function getPlainFilterId(columnId: string) {
  return `${columnId}-filter`;
}

export function getIsPlainFilter(filter: ColumnFilterItem) {
  return (
    filter.operator ===
    getPlainFilterOperator(filter.variant, Array.isArray(filter.value))
  );
}

export function createPlainFilter<TColumnId extends string>(
  id: TColumnId,
  variant: FilterVariant,
  value: unknown,
): ColumnFilterItem<TColumnId> | null {
  if (value === undefined || value === null || value === "") return null;

  if (variant === "boolean" && Array.isArray(value)) {
    if (value.length !== 1) return null;
    return createPlainFilter(id, variant, value[0]);
  }

  const operator = getPlainFilterOperator(variant, Array.isArray(value));
  const filterId = getPlainFilterId(id);
  const stringify = getFilterValueStringifier(variant);

  if (operator === "inArray" || operator === "isBetween") {
    const values = normalizeFilterValues(
      variant,
      operator,
      (Array.isArray(value) ? value : [value]).map(stringify),
    );
    if (values.every((item) => item === "")) return null;
    return { id, variant, operator, value: values, filterId };
  }

  if (Array.isArray(value)) return null;

  return { id, variant, operator, value: stringify(value), filterId };
}

export function normalizeColumnFilter(
  filter: ColumnFilter,
  variant: FilterVariant,
): ColumnFilterItem {
  const filterId = filter.filterId ?? getPlainFilterId(filter.id);

  if (filter.operator) {
    const filterVariant = filter.variant ?? variant;
    const stringify = getFilterValueStringifier(filterVariant);

    return {
      id: filter.id,
      variant: filterVariant,
      operator: filter.operator,
      value: Array.isArray(filter.value)
        ? normalizeFilterValues(
            filterVariant,
            filter.operator,
            filter.value.map(stringify),
          )
        : stringify(filter.value),
      filterId,
    };
  }

  const item = createPlainFilter(filter.id, variant, filter.value);
  if (item) return { ...item, filterId };

  return {
    id: filter.id,
    variant,
    operator: getPlainFilterOperator(variant, false),
    value: variant === "select" ? [] : "",
    filterId,
  };
}

export function getPlainFilterValue(filter: ColumnFilterItem): unknown {
  const { variant, value } = filter;

  if (variant === "select") {
    return Array.isArray(value) ? value : [value];
  }

  if (variant === "number") {
    return Array.isArray(value)
      ? value.map((item) => (item === "" ? undefined : Number(item)))
      : value;
  }

  if (variant === "date") {
    return Array.isArray(value)
      ? value.map((item) => parseFilterDate(item)?.getTime())
      : parseFilterDate(value)?.getTime();
  }

  if (variant === "boolean") return [value];

  return value;
}

// The feature's `setColumnFilters` turns every filter into a
// `ColumnFilterItem` on the way in, so the state only holds items.
export function asFilterItems(filters: ColumnFilter[]) {
  return filters as ColumnFilterItem[];
}

export function getIsActiveFilter(filter: ColumnFilterItem) {
  return (
    getIsValuelessOperator(filter.operator) ||
    (Array.isArray(filter.value)
      ? filter.value.some((value) => value !== "")
      : filter.value !== "")
  );
}

export function getActiveFilters<TFilterItem extends ColumnFilterItem>(
  filters: TFilterItem[],
): TFilterItem[] {
  return filters.filter(getIsActiveFilter);
}

export function getActiveFiltersKey(filters: ColumnFilterItem[]) {
  return JSON.stringify(
    getActiveFilters(filters)
      .map((filter) =>
        JSON.stringify([filter.id, filter.operator, filter.value]),
      )
      .sort(),
  );
}

export function getIsValidFilterValue(filter: ColumnFilterItem) {
  if (getIsValuelessOperator(filter.operator)) return true;

  const values = Array.isArray(filter.value) ? filter.value : [filter.value];

  switch (filter.variant) {
    case "number":
      return values.every(
        (value) => value.trim() === "" || Number.isFinite(Number(value)),
      );
    case "date":
      return values.every(
        (value) => value === "" || parseFilterDate(value) !== undefined,
      );
    case "boolean":
      return values.every((value) => value === "true" || value === "false");
    default:
      return true;
  }
}

export function parseFilterDate(value: unknown): Date | undefined {
  if (value instanceof Date) return getValidDate(value);
  if (typeof value === "number") return getValidDate(new Date(value));
  if (typeof value !== "string" || value.trim() === "") return undefined;

  const text = value.trim();
  const match = CALENDAR_DATE_PATTERN.exec(text);
  if (match) {
    const [, year, month, day] = match.map(Number);
    if (year === undefined || month === undefined || day === undefined) {
      return undefined;
    }
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === day
      ? date
      : undefined;
  }

  const numeric = Number(text);
  return getValidDate(new Date(Number.isNaN(numeric) ? text : numeric));
}

export function formatFilterDate(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function getFilterDates(value: ColumnFilterItem["value"]) {
  return (Array.isArray(value) ? value : [value]).flatMap((item) => {
    const date = parseFilterDate(item);
    return date ? [date] : [];
  });
}

export function getFilterDateValue(date: Date | undefined) {
  return date ? formatFilterDate(date) : "";
}

export function getDateFilterLabel(filter: ColumnFilterItem) {
  const [startDate, endDate] = getFilterDates(filter.value);
  if (!startDate) return undefined;

  const start = formatDate(startDate, { month: "short" });
  if (
    filter.operator !== "isBetween" ||
    !endDate ||
    startDate.toDateString() === endDate.toDateString()
  ) {
    return start;
  }

  return `${start} - ${formatDate(endDate, { month: "short" })}`;
}

export function getRangeFilterBounds(
  values: [string, string],
  [min, max]: [number, number] = UNBOUNDED_RANGE,
): [number | undefined, number | undefined] {
  const [start, end] = values.map((value) => {
    const number = Number(value);
    return value.trim() === "" || Number.isNaN(number)
      ? undefined
      : clamp(number, min, max);
  });

  return start !== undefined && end !== undefined && start > end
    ? [end, start]
    : [start, end];
}

export function getValidRangeFilterBounds(
  values: [string, string],
  [min, max]: [number, number] = UNBOUNDED_RANGE,
): [number | undefined, number | undefined] | null {
  const [start, end] = values.map((value) =>
    value.trim() === "" ? undefined : Number(value),
  );

  for (const bound of [start, end]) {
    if (bound === undefined) continue;
    if (Number.isNaN(bound) || bound < min || bound > max) return null;
  }
  if (start !== undefined && end !== undefined && start > end) return null;

  return [start, end];
}

export function getAriaSort(
  sorting: SortingState,
  columnId: string,
): React.AriaAttributes["aria-sort"] {
  const sort = sorting[0];
  if (sort?.id !== columnId) return undefined;
  return sort.desc ? "descending" : "ascending";
}

export function getVisibleSelectedRows<TData extends RowData>(
  table: Table<DataTableFeatures, TData>,
) {
  return table.getRowModel().rows.filter((row) => row.getIsSelected());
}

export function getResultStatusText<TData extends RowData>(
  table: Table<DataTableFeatures, TData>,
  pageIndex: number,
) {
  const pageCount = table.getPageCount();
  const pageNumber = formatCount(pageIndex + 1);
  const rowCount =
    table.options.rowCount ??
    (!table.options.manualPagination || (pageCount >= 0 && pageCount <= 1)
      ? table.getRowCount()
      : null);
  if (rowCount === 0 || pageCount === 0) return "No results";
  if (pageCount < 0) {
    if (rowCount !== null) {
      return `${pluralize(rowCount, "result")}, page ${pageNumber}`;
    }
    return table.getRowCount() === 0 ? "No results" : `Page ${pageNumber}`;
  }
  const page = `${pageNumber} of ${formatCount(pageCount)}`;
  if (rowCount === null) return `Page ${page}`;
  if (pageCount <= 1) return pluralize(rowCount, "result");
  return `${pluralize(rowCount, "result")}, page ${page}`;
}

export function getDataTableErrorMessage(error: unknown) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return "The rows couldn't be loaded.";
}

export function getColumnPinningStyle<TData extends RowData>(
  column: Column<DataTableFeatures, TData>,
  isPinned = column.getIsPinned(),
): React.CSSProperties {
  return {
    insetInlineStart:
      isPinned === "start"
        ? `var(${getColumnVar(column.id, "offset")})`
        : undefined,
    insetInlineEnd:
      isPinned === "end"
        ? `var(${getColumnVar(column.id, "offset")})`
        : undefined,
    position: isPinned ? "sticky" : "relative",
    width: `var(${getColumnVar(column.id, "size")})`,
    zIndex: isPinned ? 20 : undefined,
  };
}

export function getColumnSizingStyle<TData extends RowData>(
  table: Table<DataTableFeatures, TData>,
): React.CSSProperties {
  const style: Record<string, string> = {
    minWidth: `${table.getTotalSize()}px`,
  };

  for (const header of table.getFlatHeaders()) {
    style[getColumnVar(header.column.id, "size")] = `${header.getSize()}px`;
  }

  for (const { column } of table.getLeafHeaders()) {
    const isPinned = column.getIsPinned();
    if (!isPinned) continue;

    const offset =
      isPinned === "start" ? column.getStart("start") : column.getAfter("end");
    style[getColumnVar(column.id, "offset")] = `${offset}px`;
  }

  return style;
}

export function getIsEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;

  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

export function getIsTableShortcutTarget(
  element: Element | null,
  target: EventTarget | null,
) {
  const root = element?.closest(DATA_TABLE_SELECTOR);
  if (!root) return true;

  const targetRoot = target instanceof Element ? getTargetRoot(target) : null;
  if (targetRoot) return targetRoot === root;

  return document.querySelector(DATA_TABLE_SELECTOR) === root;
}

// Popovers render at the end of the page, outside the table whose menu opened them.
function getTargetRoot(target: Element): Element | null {
  const root = target.closest(DATA_TABLE_SELECTOR);
  if (root) return root;

  const popover = target.closest(POPOVER_SELECTOR);
  const opener =
    popover?.id &&
    document.querySelector(`[aria-controls="${CSS.escape(popover.id)}"]`);
  return opener && !popover.contains(opener) ? getTargetRoot(opener) : null;
}

function getColumnVar(columnId: string, property: "size" | "offset") {
  const name = columnId.replace(
    /[^a-zA-Z0-9-]/g,
    (char) => `_${char.codePointAt(0)?.toString(16)}_`,
  );
  return `--column-${name}-${property}`;
}

function getValidDate(date: Date) {
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function normalizeFilterValues(
  variant: FilterVariant,
  operator: FilterOperator,
  values: string[],
) {
  if (operator !== "isBetween") return values;

  if (variant === "date") {
    const [start = "", end = ""] = values;
    const startTime = parseFilterDate(start)?.getTime();
    const endTime = parseFilterDate(end)?.getTime();
    return startTime !== undefined &&
      endTime !== undefined &&
      startTime > endTime
      ? [end, start]
      : [start, end];
  }

  if (variant !== "number") return values;

  const [start = "", end = ""] = values.map((value) => {
    const trimmed = value.trim();
    return trimmed === "" || Number.isNaN(Number(trimmed)) ? "" : trimmed;
  });

  return start !== "" && end !== "" && Number(start) > Number(end)
    ? [end, start]
    : [start, end];
}

function getFilterValueStringifier(variant: FilterVariant) {
  return variant === "date" ? stringifyFilterDate : stringifyFilterValue;
}

function stringifyFilterDate(value: unknown) {
  const date = parseFilterDate(value);
  return date ? formatFilterDate(date) : "";
}

function pluralize(count: number, noun: string) {
  return `${formatCount(count)} ${noun}${count === 1 ? "" : "s"}`;
}

function formatCount(count: number) {
  return count.toLocaleString("en-US");
}

const dataTableFrames = new WeakMap<object, HTMLElement>();

export function setDataTableFrame(table: object, frame: HTMLElement | null) {
  if (frame) dataTableFrames.set(table, frame);
  else dataTableFrames.delete(table);
}

export function focusDataTableFrame(table: object) {
  dataTableFrames.get(table)?.focus({ preventScroll: true });
}

function getColumnRange<TData extends RowData>(
  table: Table<DataTableFeatures, TData>,
  columnId: string,
): [number, number] | undefined {
  let min = Infinity;
  let max = -Infinity;

  for (const row of table.getPreFilteredRowModel().flatRows) {
    const value = parseNumber(row.getValue(columnId));
    if (Number.isNaN(value)) continue;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }

  return min > max ? undefined : [min, max];
}
