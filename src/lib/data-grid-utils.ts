import type {
  Cell,
  CellSelectionBounds,
  CellSelectionState,
  Column,
  ColumnPinningPosition,
  RowData,
  Table,
} from "@tanstack/react-table";
import type * as React from "react";

import { clamp } from "@base-ui/utils/clamp";
import { ownerDocument } from "@base-ui/utils/owner";
import { contains } from "@base-ui/utils/shadowDom";
import {
  BaselineIcon,
  CalendarIcon,
  CheckSquareIcon,
  File,
  FileArchive,
  FileAudio,
  FileIcon,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  HashIcon,
  LinkIcon,
  ListChecksIcon,
  ListIcon,
  Presentation,
  TextInitialIcon,
  ToggleRightIcon,
} from "lucide-react";

import type { DataGridFeatures } from "@/lib/data-grid-features";
import type {
  CellPosition,
  ColumnValueReader,
  ColumnVariantOptions,
  ColumnWindow,
  DataGridColumnMeta,
  FileCellData,
  RowHeightValue,
} from "@/lib/data-grid-types";

const DOMAIN_REGEX = /^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i;
const DAY_TEXT_REGEX = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|T)/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}.*)?$/;
const UNSAFE_PROTOCOL_REGEX = /^(javascript|data|vbscript|file):/i;
const NUMBER_TEXT_REGEX =
  /^([-+\u2212])?\s*(\p{Sc})?\s*([-+\u2212])?\s*([\d.,'\u2019\s]*\d)\s*(%)?\s*(\p{Sc})?$/u;
const EXPONENT_TEXT_REGEX = /^([-+\u2212])?(\d*)\.?(\d*)e[-+]?\d+$/i;
const GROUPED_INTEGER_REGEX = /^(?:\d+|\d{1,3}([ .,])\d{3}(?:\1\d{3})*)$/;
const AMBIGUOUS_NUMBER_REGEX = /^[1-9]\d{0,2}[.,]\d{3}$/;

type DecimalMark = "." | ",";

const COMMA_THOUSANDS_CURRENCIES = new Set(["$", "£", "¥", "₹", "₩"]);
const MAX_EXACT_DIGITS = 15;
const MAX_PRECISION_DIGITS = 100;

const TRUTHY_BOOLEANS = new Set(["true", "1", "yes", "checked"]);
const VALID_BOOLEANS = new Set([
  "true",
  "false",
  "1",
  "0",
  "yes",
  "no",
  "checked",
  "unchecked",
]);

const CELL_KEY_SEPARATOR = "\u001f";
const SCROLLBAR_HITBOX_SIZE = 16;

const ROW_HEIGHTS: Record<RowHeightValue, number> = {
  short: 36,
  medium: 56,
  tall: 76,
  "extra-tall": 96,
};
const LINE_COUNTS: Record<RowHeightValue, number> = {
  short: 1,
  medium: 2,
  tall: 3,
  "extra-tall": 4,
};

export function stringifyUnknown(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (value instanceof Date) return value.toISOString();
  try {
    return JSON.stringify(value) ?? "";
  } catch {
    return "";
  }
}

export function getIsFileCellData(item: unknown): item is FileCellData {
  return (
    !!item &&
    typeof item === "object" &&
    "id" in item &&
    "name" in item &&
    "size" in item &&
    "type" in item
  );
}

export function getTextCellValue(value: unknown): string {
  return stringifyUnknown(value);
}

export function getNumberCellValue(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || value.trim() === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export interface CellFormat {
  locale?: Intl.LocalesArgument;
  timeZone?: string;
}

const DEFAULT_NUMBER_FORMAT_OPTIONS: Intl.NumberFormatOptions = {};
const numberFormatCache = new Map<
  string,
  WeakMap<Intl.NumberFormatOptions, Intl.NumberFormat>
>();

export function formatNumberForDisplay(
  value: number,
  options: Intl.NumberFormatOptions = DEFAULT_NUMBER_FORMAT_OPTIONS,
  locale?: Intl.LocalesArgument,
): string {
  const localeKey = String(locale ?? "");
  let formatters = numberFormatCache.get(localeKey);
  if (!formatters) {
    formatters = new WeakMap();
    numberFormatCache.set(localeKey, formatters);
  }
  let formatter = formatters.get(options);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, options);
    formatters.set(options, formatter);
  }
  return formatter.format(value);
}

export function getBooleanCellValue(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    return TRUTHY_BOOLEANS.has(value.toLowerCase());
  }
  return value === 1;
}

export function getDateCellValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return formatDateToString(value);
  }
  return "";
}

export function getOptionCellValue(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export function getOptionsCellValue(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

export function getFilesCellValue(value: unknown): FileCellData[] {
  return Array.isArray(value) ? value.filter(getIsFileCellData) : [];
}

export function getEmptyCellValue(
  meta: DataGridColumnMeta | undefined,
): unknown {
  if (meta?.emptyValue !== undefined) return meta.emptyValue;
  if (meta?.editor && !meta.variant) return null;
  const variant = meta?.variant;
  if (variant === "multi-select" || variant === "file") return [];
  if (variant === "number" || variant === "date" || variant === "select") {
    return null;
  }
  if (variant === "boolean") return false;
  return "";
}

export function getIsSameCellValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (getIsBlankValue(a) || getIsBlankValue(b)) {
    return getIsBlankValue(a) && getIsBlankValue(b);
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return (
      a.length === b.length &&
      a.every((item, index) => getIsSameCellValue(item, b[index]))
    );
  }
  if (typeof a === "boolean") return b === Number(a) || b === String(a);
  if (typeof b === "boolean") return getIsSameCellValue(b, a);
  if (typeof a === "number" || typeof b === "number") {
    const number = getNumberCellValue(a);
    return number !== null && number === getNumberCellValue(b);
  }
  const timeA = getDateTime(a);
  const timeB = getDateTime(b);
  if (timeA !== null && timeB !== null) {
    return timeA === timeB || getIsOnDay(timeA, b) || getIsOnDay(timeB, a);
  }
  if (getIsFileCellData(a) && getIsFileCellData(b)) return a.id === b.id;
  if (!getIsPlainObject(a) || !getIsPlainObject(b)) return false;
  return Object.keys({ ...a, ...b }).every((key) =>
    getIsSameCellValue(a[key], b[key]),
  );
}

export function serializeCellValue(
  value: unknown,
  meta: DataGridColumnMeta | undefined,
): string {
  if (meta?.formatValue) return meta.formatValue(value);
  const variant = meta?.variant;
  if (variant === "file" || variant === "multi-select") {
    return value ? JSON.stringify(value) : "";
  }
  return stringifyUnknown(value);
}

interface ParsePastedCellValueOptions {
  isGridNumber?: boolean;
  decimalMark?: DecimalMark | null;
  localeDecimalMark?: DecimalMark | null;
  isDateObject?: boolean;
}

export function parsePastedCellValue(
  text: string,
  meta: DataGridColumnMeta | undefined,
  {
    isGridNumber = false,
    decimalMark = null,
    localeDecimalMark,
    isDateObject = false,
  }: ParsePastedCellValueOptions = {},
): { value: unknown } | null {
  if (meta?.parseValue) {
    const value = meta.parseValue(text);
    return value === undefined ? null : { value };
  }
  if (meta?.editor && !meta.variant) return null;

  switch (meta?.variant) {
    case "number": {
      if (!text.trim()) return { value: null };
      const num = isGridNumber
        ? Number(text)
        : parseNumberText(text, {
            pasted: decimalMark,
            locale: localeDecimalMark,
          });
      return num === null ? null : { value: num };
    }
    case "boolean": {
      if (!text) return { value: false };
      const lower = text.toLowerCase();
      return VALID_BOOLEANS.has(lower)
        ? { value: TRUTHY_BOOLEANS.has(lower) }
        : null;
    }
    case "date": {
      if (!text) return { value: null };
      const date = getPastedDate(text);
      if (!date || isDateObject) return date && { value: date };
      if (text.includes("T") && parseLocalDate(text)) return { value: text };
      return {
        value:
          date.getHours() === 0 && date.getMinutes() === 0
            ? formatDateToString(date)
            : formatDateTimeToString(date),
      };
    }
    case "select": {
      if (!text) return { value: null };
      const matched = matchSelectOption(text, meta.options);
      return matched ? { value: matched } : null;
    }
    case "multi-select": {
      const values = parseMultiSelectValues(text);
      const validated = values.flatMap((item) => {
        const matched = matchSelectOption(item, meta.options);
        return matched ? [matched] : [];
      });
      return values.length > 0 && validated.length === 0
        ? null
        : { value: validated };
    }
    case "file": {
      if (!text) return { value: [] };
      try {
        const parsed: unknown = JSON.parse(text);
        if (!Array.isArray(parsed)) return null;
        const validFiles = parsed.filter(getIsFileCellData);
        return parsed.length > 0 && validFiles.length === 0
          ? null
          : { value: validFiles };
      } catch {
        return null;
      }
    }
    case "url": {
      if (!text) return { value: "" };
      if (text[0] === "[" || text[0] === "{") return null;
      try {
        new URL(text);
        return { value: text };
      } catch {
        return DOMAIN_REGEX.test(text) ? { value: text } : null;
      }
    }
    default:
      return { value: text ? parseTextValue(text) : "" };
  }
}

export function parseTsv(
  text: string,
  fallbackColumnCount: number,
): string[][] {
  if (text.startsWith('"') || text.includes('\t"')) {
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentField = "";
    let inQuotes = false;
    let i = 0;
    const pushRow = () => {
      currentRow.push(currentField);
      if (currentRow.length > 1 || currentRow.some((f) => f.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
    };

    while (i < text.length) {
      const char = text[i];
      const nextChar = text[i + 1];

      if (inQuotes) {
        if (char === '"' && nextChar === '"') {
          currentField += '"';
          i += 2;
        } else if (char === '"') {
          inQuotes = false;
          i++;
        } else {
          currentField += char;
          i++;
        }
      } else {
        if (char === '"' && currentField === "") {
          inQuotes = true;
          i++;
        } else if (char === "\t") {
          currentRow.push(currentField);
          currentField = "";
          i++;
        } else if (char === "\n") {
          pushRow();
          i++;
        } else if (char === "\r" && nextChar === "\n") {
          pushRow();
          i += 2;
        } else {
          currentField += char;
          i++;
        }
      }
    }

    pushRow();
    return rows;
  }

  const lines = text.split("\n").map((l) => l.replace(/\r$/, ""));
  let maxTabCount = 0;
  for (const line of lines) {
    const n = countTabs(line);
    if (n > maxTabCount) maxTabCount = n;
  }
  const columnCount = maxTabCount > 0 ? maxTabCount + 1 : fallbackColumnCount;
  if (columnCount <= 0) return [];

  const expectedTabCount = columnCount - 1;
  const rows: string[][] = [];
  let buf = "";
  let bufTabCount = 0;

  for (const line of lines) {
    const tc = countTabs(line);

    if (tc === expectedTabCount) {
      if (buf && bufTabCount === expectedTabCount) rows.push(buf.split("\t"));
      buf = "";
      bufTabCount = 0;
      rows.push(line.split("\t"));
    } else {
      buf = buf ? `${buf}\n${line}` : line;
      bufTabCount += tc;
      if (bufTabCount === expectedTabCount) {
        rows.push(buf.split("\t"));
        buf = "";
        bufTabCount = 0;
      }
    }
  }

  if (buf && bufTabCount === expectedTabCount) rows.push(buf.split("\t"));

  return rows.length > 0
    ? rows
    : lines.filter((l) => l.length > 0).map((l) => l.split("\t"));
}

export function getCellKey(rowId: string, columnId: string) {
  return `${rowId}${CELL_KEY_SEPARATOR}${columnId}`;
}

export function parseCellKey(cellKey: string): CellPosition {
  const separatorIndex = cellKey.indexOf(CELL_KEY_SEPARATOR);
  if (separatorIndex === -1) return { rowId: "", columnId: "" };
  return {
    rowId: cellKey.slice(0, separatorIndex),
    columnId: cellKey.slice(separatorIndex + CELL_KEY_SEPARATOR.length),
  };
}

export function getRowCellSelectionKey(
  bounds: CellSelectionBounds[],
  rowIndex: number,
) {
  let key = "";
  for (const bound of bounds) {
    if (rowIndex < bound.minRowIndex || rowIndex > bound.maxRowIndex) continue;
    key += `${bound.minColumnIndex}:${bound.maxColumnIndex},`;
  }
  return key;
}

// `cell.row` can be a row from before the last data update.
export function getIsCellSelectedAt<TData extends RowData>(
  cell: Cell<DataGridFeatures, TData>,
  rowIndex: number,
) {
  const { table } = cell;
  const columnIndex = table.getCellSelectionColumnIndexes()[cell.column.id];
  if (columnIndex === undefined || !cell.getCanSelect()) return false;
  return table
    .getCellSelectionBounds()
    .some(
      (bound) =>
        rowIndex >= bound.minRowIndex &&
        rowIndex <= bound.maxRowIndex &&
        columnIndex >= bound.minColumnIndex &&
        columnIndex <= bound.maxColumnIndex,
    );
}

export function getFocusedCellPosition(
  ranges: CellSelectionState,
): CellPosition | null {
  const range = getActiveCellRange(ranges);
  return range
    ? { rowId: range.anchorRowId, columnId: range.anchorColumnId }
    : null;
}

export function getSelectionEdgePosition(
  ranges: CellSelectionState,
): CellPosition | null {
  const range = getActiveCellRange(ranges);
  return range
    ? { rowId: range.focusRowId, columnId: range.focusColumnId }
    : null;
}

export function getHasCellRangeSelection(ranges: CellSelectionState) {
  const range = getActiveCellRange(ranges);
  if (!range) return false;

  return (
    ranges.length > 1 ||
    range.anchorRowId !== range.focusRowId ||
    range.anchorColumnId !== range.focusColumnId
  );
}

export function renderDefaultCell(context: { renderValue: () => unknown }) {
  return getTextCellValue(context.renderValue());
}

export function getHasCustomCellContent<TData extends RowData>(
  column: Column<DataGridFeatures, TData>,
) {
  const { cell, meta } = column.columnDef;

  return (
    (!meta?.variant || !!meta.editor) &&
    cell !== undefined &&
    cell !== renderDefaultCell
  );
}

export function getHasCustomCell<TData extends RowData>(
  column: Column<DataGridFeatures, TData>,
) {
  return !column.columnDef.meta?.editor && getHasCustomCellContent(column);
}

export function getIsDataColumn<TData extends RowData>(
  column: Column<DataGridFeatures, TData> | undefined,
) {
  return column?.columnDef.enableCellSelection !== false;
}

export function getDisplayColumns<TData extends RowData>(
  table: Table<DataGridFeatures, TData>,
) {
  const columnIndexes = table.getCellSelectionColumnIndexes();
  return [...table.getVisibleLeafColumns()].sort(
    (a, b) =>
      (columnIndexes[a.id] ?? Infinity) - (columnIndexes[b.id] ?? Infinity),
  );
}

export function getColumnValueReader<TData extends RowData>(
  column:
    | { accessorFn?: (original: TData, index: number) => unknown }
    | undefined,
): ColumnValueReader<TData> {
  const accessorFn = column?.accessorFn;

  return (row) => accessorFn?.(row.original, row.index);
}

export function getColumnLabel<TData extends RowData, TValue = unknown>(
  column: Column<DataGridFeatures, TData, TValue>,
): string {
  const { header, meta } = column.columnDef;
  if (meta?.label) return meta.label;

  return typeof header === "string" ? header : column.id;
}

export function getColumnVariantOptions<
  TData extends RowData,
  TVariant extends keyof ColumnVariantOptions,
>(
  column: Column<DataGridFeatures, TData>,
  variant: TVariant,
): ColumnVariantOptions[TVariant] | null {
  const meta = column.columnDef.meta;
  return meta?.variant === variant
    ? (meta as ColumnVariantOptions[TVariant])
    : null;
}

export function getColumnVariantLabel(meta?: DataGridColumnMeta): {
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  label: string;
} | null {
  switch (meta?.variant) {
    case "text":
      return { label: "Short text", icon: BaselineIcon };
    case "long-text":
      return { label: "Long text", icon: TextInitialIcon };
    case "number":
      return { label: "Number", icon: HashIcon };
    case "url":
      return { label: "URL", icon: LinkIcon };
    case "boolean":
      return meta.control === "switch"
        ? { label: "Switch", icon: ToggleRightIcon }
        : { label: "Checkbox", icon: CheckSquareIcon };
    case "select":
      return { label: "Select", icon: ListIcon };
    case "multi-select":
      return { label: "Multi-select", icon: ListChecksIcon };
    case "date":
      return { label: "Date", icon: CalendarIcon };
    case "file":
      return { label: "File", icon: FileIcon };
    default:
      return null;
  }
}

export function swapItems<T>(items: T[], first: T, second: T) {
  return items.map((item) => {
    if (item === first) return second;
    if (item === second) return first;
    return item;
  });
}

export function getColumnBorderVisibility<TData extends RowData>({
  column,
  nextColumn,
}: {
  column: Column<DataGridFeatures, TData>;
  nextColumn?: Column<DataGridFeatures, TData>;
}) {
  const isPinned = column.getIsPinned();
  const isFirstRightPinnedColumn =
    isPinned === "end" && column.getIsFirstColumn("end");
  const isLastRightPinnedColumn =
    isPinned === "end" && column.getIsLastColumn("end");

  const nextIsPinned = nextColumn?.getIsPinned();
  const isBeforeRightPinned =
    nextIsPinned === "end" && nextColumn?.getIsFirstColumn("end");

  const showEndBorder = !isBeforeRightPinned && !isLastRightPinnedColumn;
  const showStartBorder = isFirstRightPinnedColumn;

  return {
    showEndBorder,
    showStartBorder,
  };
}

type WindowedColumnEntry<T> =
  | { type: "column"; item: T; colIndex: number }
  | { type: "spacer"; key: string; size: number };

export function getWindowedColumns<T>(
  items: T[],
  columnWindow: ColumnWindow | null,
): WindowedColumnEntry<T>[] {
  if (!columnWindow) {
    return items.map((item, colIndex) => ({ type: "column", item, colIndex }));
  }

  const { startCount, centerCount, centerStart, centerEnd } = columnWindow;
  const entries: WindowedColumnEntry<T>[] = [];

  for (let colIndex = 0; colIndex < startCount; colIndex++) {
    const item = items[colIndex];
    if (item !== undefined) entries.push({ type: "column", item, colIndex });
  }

  let offset = centerStart;
  let spacerCount = 0;
  for (const windowItem of columnWindow.items) {
    const colIndex = startCount + windowItem.index;
    const item = items[colIndex];
    if (item === undefined) continue;
    if (windowItem.start > offset) {
      entries.push({
        type: "spacer",
        key: spacerCount++ === 0 ? "spacer-start" : `spacer-${spacerCount}`,
        size: windowItem.start - offset,
      });
    }
    entries.push({ type: "column", item, colIndex });
    offset = windowItem.end;
  }
  if (centerEnd > offset) {
    entries.push({
      type: "spacer",
      key: "spacer-end",
      size: centerEnd - offset,
    });
  }

  for (
    let colIndex = startCount + centerCount;
    colIndex < items.length;
    colIndex++
  ) {
    const item = items[colIndex];
    if (item !== undefined) entries.push({ type: "column", item, colIndex });
  }

  return entries;
}

export function pinColumn<TData extends RowData, TValue>(
  column: Column<DataGridFeatures, TData, TValue>,
  position: ColumnPinningPosition,
) {
  if (position !== "end") return column.pin(position);

  const ids = column.getLeafColumns().map((leaf) => leaf.id);
  column.table.setColumnPinning((prev) => ({
    start: prev.start.filter((id) => !ids.includes(id)),
    end: [...ids, ...prev.end.filter((id) => !ids.includes(id))],
  }));
}

export function getColumnPinningStyle<TData extends RowData>(
  column: Column<DataGridFeatures, TData>,
): React.CSSProperties {
  const isPinned = column.getIsPinned();

  return {
    insetInlineStart:
      isPinned === "start" ? `${column.getStart("start")}px` : undefined,
    insetInlineEnd:
      isPinned === "end" ? `${column.getAfter("end")}px` : undefined,
    position: isPinned ? "sticky" : "relative",
    background: "var(--background)",
    width: column.getSize(),
    zIndex: isPinned ? 20 : undefined,
  };
}

export const CELL_TINTS = {
  tinted: "bg-(--cell-tint,var(--background))",
  invalid:
    "[--cell-tint:color-mix(in_srgb,var(--color-destructive)_8%,var(--background))]",
  selected:
    "[--cell-tint:color-mix(in_srgb,var(--color-primary)_10%,var(--background))]",
  activeSearchMatch: "[--cell-tint:var(--color-orange-200)]",
  searchMatch: "[--cell-tint:var(--color-yellow-100)]",
  darkActiveSearchMatch:
    "dark:[--cell-tint:color-mix(in_srgb,var(--color-orange-900)_50%,var(--background))]",
  darkSearchMatch:
    "dark:[--cell-tint:color-mix(in_srgb,var(--color-yellow-900)_30%,var(--background))]",
} as const;

export function getCellLayoutStyle({
  width,
  pinned,
  pinnedOffset,
}: {
  width: number;
  pinned: ColumnPinningPosition;
  pinnedOffset: number;
}): React.CSSProperties {
  return {
    insetInlineStart: pinned === "start" ? `${pinnedOffset}px` : undefined,
    insetInlineEnd: pinned === "end" ? `${pinnedOffset}px` : undefined,
    position: pinned ? "sticky" : "relative",
    width,
    zIndex: pinned ? 20 : undefined,
  };
}

export function getHeaderSizeVar(headerId: string) {
  return getSizeVar("header", headerId);
}

export function getColumnFitSize({
  gridElement,
  columnId,
  minSize,
  maxSize,
  wrapperContentSize = 0,
}: {
  gridElement: HTMLElement;
  columnId: string;
  minSize: number;
  maxSize: number;
  wrapperContentSize?: number;
}): number | null {
  const cellElements = gridElement.querySelectorAll<HTMLElement>(
    `:is([data-slot="data-grid-header-cell"], [data-slot="data-grid-cell"])[data-column-id="${CSS.escape(columnId)}"]`,
  );
  if (cellElements.length === 0) return null;

  let cellChromeSize = 0;
  for (const cellElement of cellElements) {
    if (cellElement.dataset.slot !== "data-grid-cell") continue;
    cellChromeSize =
      cellElement.getBoundingClientRect().width - cellElement.clientWidth;
    break;
  }

  const measurer = document.createElement("div");
  measurer.setAttribute("aria-hidden", "true");
  Object.assign(measurer.style, {
    position: "absolute",
    top: "0",
    insetInlineStart: "0",
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    visibility: "hidden",
    pointerEvents: "none",
    contain: "layout style",
  });

  for (const cellElement of cellElements) {
    const clone = cellElement.cloneNode(true) as HTMLElement;
    clone.removeAttribute("id");
    Object.assign(clone.style, {
      position: "static",
      width: "max-content",
      minWidth: "0",
      maxWidth: "none",
    });
    for (const element of clone.querySelectorAll<HTMLElement>("*")) {
      element.style.whiteSpace = "nowrap";
      element.style.flexWrap = "nowrap";
      element.style.webkitLineClamp = "unset";
    }
    measurer.append(clone);
  }

  gridElement.append(measurer);
  let contentSize =
    wrapperContentSize > 0 ? wrapperContentSize + cellChromeSize : 0;
  for (const clone of measurer.children) {
    contentSize = Math.max(contentSize, clone.getBoundingClientRect().width);
  }
  measurer.remove();

  return clamp(Math.ceil(contentSize), minSize, maxSize);
}

export function getRowDisplayIndex<TData extends RowData>(
  table: Table<DataGridFeatures, TData>,
  rowId: string,
) {
  return table.getRowModel().rowsById[rowId]?.getDisplayIndex() ?? -1;
}

export function getTabTargetCell({
  rowIndex,
  columnId,
  columnIds,
  rowCount,
  isBackward,
  getIsColumnTabbable = () => true,
}: {
  rowIndex: number;
  columnId: string;
  columnIds: string[];
  rowCount: number;
  isBackward: boolean;
  getIsColumnTabbable?: (columnId: string) => boolean;
}): { rowIndex: number; columnId: string } | null {
  const colIndex = columnIds.indexOf(columnId);
  if (colIndex === -1 || !columnIds.some(getIsColumnTabbable)) return null;

  const step = isBackward ? -1 : 1;
  let nextRowIndex = rowIndex;
  let nextColIndex = colIndex;

  while (true) {
    nextColIndex += step;
    if (nextColIndex >= columnIds.length) {
      nextColIndex = 0;
      nextRowIndex++;
    } else if (nextColIndex < 0) {
      nextColIndex = columnIds.length - 1;
      nextRowIndex--;
    }

    if (nextRowIndex < 0 || nextRowIndex >= rowCount) return null;

    const nextColumnId = columnIds[nextColIndex];
    if (nextColumnId && getIsColumnTabbable(nextColumnId)) {
      return { rowIndex: nextRowIndex, columnId: nextColumnId };
    }
  }
}

export function getPastedDecimalMark(texts: string[]): DecimalMark | null {
  let found: DecimalMark | null = null;
  for (const text of texts) {
    const rest = text
      .trim()
      .replace(/^\((.*)\)$/, "$1")
      .trim();
    const digits = NUMBER_TEXT_REGEX.exec(rest)?.[4];
    const mark = digits
      ? getDecimalMarkEvidence(normalizeGroups(digits))
      : null;
    if (!mark || parseNumberText(text, { locale: null }) === null) continue;
    if (found && found !== mark) return null;
    found = mark;
  }
  return found;
}

export function getLocaleDecimalMark(): DecimalMark | null {
  const decimal = new Intl.NumberFormat()
    .formatToParts(1.5)
    .find((part) => part.type === "decimal")?.value;
  return decimal === "." || decimal === "," ? decimal : null;
}

function getIsBlankValue(value: unknown) {
  return (
    value === null ||
    value === undefined ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

function getDateTime(value: unknown) {
  if (typeof value === "string" && !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value)) {
    return null;
  }
  if (typeof value !== "string" && !(value instanceof Date)) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

// Midnight in UTC stands for a calendar day, not the local day before it.
function getIsOnDay(time: number, day: unknown) {
  if (time % 86_400_000 === 0) return false;
  return formatDateToString(new Date(time)) === day;
}

function getIsPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function parseNumberText(
  text: string,
  decimalMarks: {
    pasted?: DecimalMark | null;
    locale?: DecimalMark | null;
  },
): number | null {
  let rest = text.trim();
  const isParenthesized = rest.startsWith("(") && rest.endsWith(")");
  if (isParenthesized) rest = rest.slice(1, -1).trim();

  const exponentMatch = EXPONENT_TEXT_REGEX.exec(rest);
  if (exponentMatch) {
    const [, sign, integer = "", fraction = ""] = exponentMatch;
    if (!integer && !fraction) return null;
    if (isParenthesized && sign) return null;
    return finishNumber(
      Number(rest.replace("\u2212", "-")),
      integer + fraction,
      isParenthesized,
    );
  }

  const match = NUMBER_TEXT_REGEX.exec(rest);
  if (!match) return null;
  const [, leadingSign, leadingCurrency, innerSign, digits = "", percent] =
    match;
  const trailingCurrency = match[6];
  const sign = leadingSign ?? innerSign;
  if (leadingSign && innerSign) return null;
  if (leadingCurrency && trailingCurrency) return null;
  if (isParenthesized && sign) return null;

  const grouped = normalizeGroups(digits);
  const decimalMark =
    getDecimalMark(grouped) ??
    resolveDecimalMark(
      grouped,
      decimalMarks.pasted ??
        (COMMA_THOUSANDS_CURRENCIES.has(leadingCurrency ?? "") &&
        grouped.includes(",")
          ? "."
          : null) ??
        (decimalMarks.locale === undefined
          ? getLocaleDecimalMark()
          : decimalMarks.locale),
    );
  if (decimalMark === null) return null;
  const [integer = "", fraction = "", extra] = decimalMark
    ? grouped.split(decimalMark)
    : [grouped];
  if (extra !== undefined || !/^\d*$/.test(fraction)) return null;
  if (integer && !GROUPED_INTEGER_REGEX.test(integer)) return null;

  const integerDigits = integer.replace(/\D/g, "");
  const value = Number(
    `${integerDigits || "0"}.${fraction || "0"}${percent ? "e-2" : ""}`,
  );
  const isNegative = isParenthesized || sign === "-" || sign === "\u2212";
  return finishNumber(value, integerDigits + fraction, isNegative);
}

function finishNumber(
  value: number,
  digits: string,
  isNegative: boolean,
): number | null {
  if (!Number.isFinite(value)) return null;
  const significant = digits.replace(/^0+/, "").replace(/0+$/, "");
  if (significant.length > MAX_PRECISION_DIGITS) return null;
  if (significant.length > MAX_EXACT_DIGITS) {
    const [mantissa = ""] = value.toPrecision(significant.length).split("e");
    const exact = mantissa
      .replace(/\D/g, "")
      .replace(/^0+/, "")
      .replace(/0+$/, "");
    if (exact !== significant) return null;
  }
  if (value === 0) return significant ? null : 0;
  return isNegative ? -Math.abs(value) : value;
}

function getDecimalMark(digits: string): DecimalMark | "" | null {
  if (!digits.includes(".") && !digits.includes(",")) return "";
  const mark = getDecimalMarkEvidence(digits);
  if (!mark) return null;
  return digits.includes(mark) ? mark : "";
}

function resolveDecimalMark(
  digits: string,
  decimalMark: DecimalMark | null,
): DecimalMark | "" | null {
  if (!decimalMark) return null;
  return digits.includes(decimalMark) ? decimalMark : "";
}

function getDecimalMarkEvidence(digits: string): DecimalMark | null {
  const lastDot = digits.lastIndexOf(".");
  const lastComma = digits.lastIndexOf(",");
  if (lastDot === -1 && lastComma === -1) return null;
  if (lastDot !== -1 && lastComma !== -1) {
    return lastDot > lastComma ? "." : ",";
  }
  const mark = lastDot === -1 ? "," : ".";
  if (digits.indexOf(mark) !== digits.lastIndexOf(mark)) {
    return mark === "." ? "," : ".";
  }
  return AMBIGUOUS_NUMBER_REGEX.test(digits) ? null : mark;
}

function normalizeGroups(digits: string) {
  return digits.replace(/[\s'\u2019]/g, " ");
}

function matchSelectOption(
  value: string,
  options: { value: string; label: string }[],
): string | undefined {
  return options.find(
    (o) =>
      o.value === value ||
      o.value.toLowerCase() === value.toLowerCase() ||
      o.label.toLowerCase() === value.toLowerCase(),
  )?.value;
}

function parseMultiSelectValues(text: string): string[] {
  try {
    const parsed: unknown = JSON.parse(text);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === "string");
    }
  } catch {
    // Falls back to comma-separated values.
  }
  return text ? text.split(",").map((item) => item.trim()) : [];
}

// A timestamp's local day can differ from the day written in it.
function getPastedDate(text: string) {
  const day = parseDateText(text);
  if (!day || !text.includes("T")) return day;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return null;
  return formatDateToString(date) === formatDateToString(day) ? date : day;
}

function parseTextValue(text: string): unknown {
  if (ISO_DATE_REGEX.test(text)) {
    const date = parseLocalDate(text);
    if (date) return date.toLocaleDateString();
  }

  const firstChar = text[0];
  if (
    firstChar !== "[" &&
    firstChar !== "{" &&
    firstChar !== "t" &&
    firstChar !== "f"
  ) {
    return text;
  }

  try {
    const parsed: unknown = JSON.parse(text);
    if (Array.isArray(parsed)) {
      if (parsed.length > 0 && parsed.every(getIsFileCellData)) {
        return parsed.map((file) => file.name).join(", ");
      }
      if (parsed.every((item) => typeof item === "string")) {
        return parsed.join(", ");
      }
    } else if (typeof parsed === "boolean") {
      return parsed ? "Checked" : "Unchecked";
    }
  } catch {
    const lower = text.toLowerCase();
    if (lower === "true" || lower === "false") {
      return lower === "true" ? "Checked" : "Unchecked";
    }
  }
  return text;
}

function countTabs(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) if (s[i] === "\t") n++;
  return n;
}

function getActiveCellRange(ranges: CellSelectionState) {
  return ranges[ranges.length - 1] ?? null;
}

let rootFontScale: number | null = null;

export function getRootFontScale(): number {
  if (rootFontScale !== null) return rootFontScale;
  if (typeof document === "undefined") return 1;
  const fontSize = Number.parseFloat(
    getComputedStyle(document.documentElement).fontSize,
  );
  rootFontScale = fontSize > 0 ? fontSize / 16 : 1;
  window.addEventListener(
    "resize",
    () => {
      rootFontScale = null;
    },
    { once: true },
  );
  return rootFontScale;
}

export function getRowHeightValue(
  rowHeight: RowHeightValue,
  fontScale = getRootFontScale(),
): number {
  return Math.round(ROW_HEIGHTS[rowHeight] * fontScale);
}

export function getLineCount(rowHeight: RowHeightValue): number {
  return LINE_COUNTS[rowHeight];
}

export function scrollCellIntoView<TData extends RowData>(params: {
  container: HTMLDivElement;
  targetCell: HTMLDivElement;
  tableRef: React.RefObject<Table<DataGridFeatures, TData> | null>;
  viewportOffset: number;
  direction?: "left" | "right" | "home" | "end";
  isRtl: boolean;
}): void {
  const { container, targetCell, tableRef, direction, viewportOffset, isRtl } =
    params;

  const containerLeft =
    container.getBoundingClientRect().left + container.clientLeft;
  const containerRight = containerLeft + container.clientWidth;
  const cellRect = targetCell.getBoundingClientRect();

  const hasNegativeScroll = container.scrollLeft < 0;
  const isActuallyRtl = isRtl || hasNegativeScroll;

  const currentTable = tableRef.current;
  const columnId = targetCell.dataset.columnId;
  if (columnId && currentTable?.getColumn(columnId)?.getIsPinned()) return;

  const leftPinnedColumns = currentTable?.getStartVisibleLeafColumns() ?? [];
  const rightPinnedColumns = currentTable?.getEndVisibleLeafColumns() ?? [];

  const leftPinnedWidth = leftPinnedColumns.reduce(
    (sum, c) => sum + c.getSize(),
    0,
  );
  const rightPinnedWidth = rightPinnedColumns.reduce(
    (sum, c) => sum + c.getSize(),
    0,
  );

  const viewportLeft = isActuallyRtl
    ? containerLeft + rightPinnedWidth + viewportOffset
    : containerLeft + leftPinnedWidth + viewportOffset;
  const viewportRight = isActuallyRtl
    ? containerRight - leftPinnedWidth - viewportOffset
    : containerRight - rightPinnedWidth - viewportOffset;

  const isFullyVisible =
    cellRect.left >= viewportLeft && cellRect.right <= viewportRight;

  if (isFullyVisible) return;

  const isClippedLeft = cellRect.left < viewportLeft;
  const isClippedRight = cellRect.right > viewportRight;

  let scrollDelta = 0;

  if (!direction) {
    if (cellRect.width > viewportRight - viewportLeft) {
      scrollDelta = isActuallyRtl
        ? cellRect.right - viewportRight
        : cellRect.left - viewportLeft;
    } else if (isClippedRight) {
      scrollDelta = cellRect.right - viewportRight;
    } else if (isClippedLeft) {
      scrollDelta = cellRect.left - viewportLeft;
    }
  } else {
    const shouldScrollRight = isActuallyRtl
      ? direction === "right" || direction === "home"
      : direction === "right" || direction === "end";

    if (shouldScrollRight) {
      scrollDelta = cellRect.right - viewportRight;
    } else {
      scrollDelta = cellRect.left - viewportLeft;
    }
  }

  container.scrollLeft += scrollDelta;
}

export function getCellElement(
  container: HTMLElement,
  rowId: string,
  columnId: string,
) {
  return container.querySelector<HTMLDivElement>(
    `[data-slot="data-grid-cell"]:not([data-preview])[data-row-id="${escapeAttributeValue(rowId)}"][data-column-id="${escapeAttributeValue(columnId)}"]`,
  );
}

export function getCellFocusTarget(cellElement: HTMLElement): HTMLElement {
  if (cellElement.dataset.utility === undefined) return cellElement;
  return (
    cellElement.querySelector<HTMLElement>(
      'button, a[href], [role="checkbox"]',
    ) ?? cellElement
  );
}

const DATA_GRID_SELECTOR = '[data-slot="data-grid"]';
const POPOVER_SELECTOR = [
  "[popover]",
  '[role="menu"]',
  '[role="listbox"]',
  '[role="dialog"]',
  '[role="alertdialog"]',
  "[data-grid-cell-editor]",
  "[data-grid-popover]",
  '[data-slot="dropdown-menu-content"]',
  '[data-slot="dropdown-menu-sub-content"]',
  '[data-slot="popover-content"]',
  '[data-slot="select-content"]',
  '[data-slot="faceted-content"]',
].join(",");

export function getIsInPopover(
  target: EventTarget | null,
  boundary: Element | null,
) {
  if (!(target instanceof Element)) return false;

  const popover = target.closest(POPOVER_SELECTOR);
  return popover !== null && !contains(popover, boundary);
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

export function getIsPointOnScrollbar(
  container: HTMLElement | null,
  clientX: number,
  clientY: number,
): boolean {
  if (!container) return false;

  const rect = container.getBoundingClientRect();
  const isRtl = getComputedStyle(container).direction === "rtl";

  if (container.scrollHeight > container.clientHeight) {
    const edgeDistance = isRtl ? clientX - rect.left : rect.right - clientX;
    if (edgeDistance >= 0 && edgeDistance <= SCROLLBAR_HITBOX_SIZE) return true;
  }

  if (container.scrollWidth > container.clientWidth) {
    const edgeDistance = rect.bottom - clientY;
    if (edgeDistance >= 0 && edgeDistance <= SCROLLBAR_HITBOX_SIZE) return true;
  }

  return false;
}

export function getIsEventOnScrollbar(
  event: React.MouseEvent<HTMLElement>,
): boolean {
  return getIsPointOnScrollbar(
    event.currentTarget.closest<HTMLElement>('[data-slot="data-grid"]'),
    event.clientX,
    event.clientY,
  );
}

export function insertTextAtSelection(
  element: HTMLTextAreaElement | HTMLInputElement,
  text: string,
) {
  const start = element.selectionStart ?? element.value.length;
  const end = element.selectionEnd ?? start;
  element.focus();
  element.setSelectionRange(start, end);

  const valueBeforeInsert = element.value;

  const inserted = execInsertText(text);
  if (inserted && element.value !== valueBeforeInsert) return;

  element.setRangeText(text, start, end, "end");
  dispatchInsertTextInput(element, text);
}

export function replaceEditableText(element: HTMLElement, text: string) {
  element.focus();
  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(element);
  selection?.removeAllRanges();
  selection?.addRange(range);

  const textBeforeInsert = element.textContent;
  const inserted = execInsertText(text);
  if (inserted && element.textContent !== textBeforeInsert) return;

  element.textContent = text;
  moveCaretToEnd(element);
  dispatchInsertTextInput(element, text);
}

export function moveCaretToEnd(element: HTMLElement) {
  moveCaretToEdge(element, "end");
}

export function moveCaretToEdge(
  element: HTMLElement,
  edge: "start" | "end",
  extend = false,
) {
  const doc = ownerDocument(element);
  const selection = doc.getSelection();
  if (!selection) return;

  const isStart = edge === "start";
  if (
    extend &&
    selection.anchorNode &&
    element.contains(selection.anchorNode) &&
    typeof selection.extend === "function"
  ) {
    selection.extend(element, isStart ? 0 : element.childNodes.length);
  } else {
    const range = doc.createRange();
    range.selectNodeContents(element);
    range.collapse(isStart);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  element.scrollLeft = isStart
    ? 0
    : getComputedStyle(element).direction === "rtl"
      ? -element.scrollWidth
      : element.scrollWidth;
}

export function getUrlHref(urlString: string): string {
  const trimmed = urlString.trim();
  if (!trimmed || UNSAFE_PROTOCOL_REGEX.test(trimmed)) return "";

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }

  return `http://${trimmed}`;
}

export function parseLocalDate(dateStr: unknown): Date | null {
  if (!dateStr) return null;
  if (dateStr instanceof Date) return dateStr;
  if (typeof dateStr !== "string") return null;
  const match = DAY_TEXT_REGEX.exec(dateStr);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function parseDateText(text: string): Date | null {
  if (DAY_TEXT_REGEX.test(text)) return parseLocalDate(text);
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateToString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// A UTC timestamp could name a different day than the cell shows.
export function formatDateTimeToString(date: Date): string {
  if (Number.isNaN(date.getTime())) return "";
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
  const milliseconds = String(date.getMilliseconds()).padStart(3, "0");
  const offset = -date.getTimezoneOffset();
  const minutes = Math.abs(offset);
  const offsetText = [Math.floor(minutes / 60), minutes % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
  return `${formatDateToString(date)}T${time}.${milliseconds}${offset < 0 ? "-" : "+"}${offsetText}`;
}

export function formatDateForDisplay(
  value: unknown,
  { locale, timeZone }: CellFormat = {},
): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    return getDateFormat(locale, timeZone).format(value);
  }
  const date = parseLocalDate(value);
  if (!date) return typeof value === "string" ? value : "";
  const day = new Date(0);
  day.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
  return getDateFormat(locale, "UTC").format(day);
}

export function formatFileSize(bytes: number): string {
  if (bytes <= 0 || !Number.isFinite(bytes)) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.min(
    sizes.length - 1,
    Math.floor(Math.log(bytes) / Math.log(k)),
  );
  return `${Number.parseFloat((bytes / k ** i).toFixed(1))} ${sizes[i]}`;
}

export function getFileIcon(
  type: string,
): React.ComponentType<React.SVGProps<SVGSVGElement>> {
  if (type.startsWith("image/")) return FileImage;
  if (type.startsWith("video/")) return FileVideo;
  if (type.startsWith("audio/")) return FileAudio;
  if (type.includes("pdf")) return FileText;
  if (type.includes("zip") || type.includes("rar")) return FileArchive;
  if (
    type.includes("word") ||
    type.includes("document") ||
    type.includes("doc")
  ) {
    return FileText;
  }
  if (
    type.includes("sheet") ||
    type.includes("excel") ||
    type.includes("xls")
  ) {
    return FileSpreadsheet;
  }
  if (
    type.includes("presentation") ||
    type.includes("powerpoint") ||
    type.includes("ppt")
  ) {
    return Presentation;
  }
  return File;
}

export function execInsertText(text: string) {
  return (
    typeof document.execCommand === "function" &&
    document.execCommand("insertText", false, text)
  );
}

type WeekDay = 0 | 1 | 2 | 3 | 4 | 5 | 6;

interface CalendarLocale {
  lang: string;
  weekStartsOn: WeekDay | undefined;
  formatters: {
    formatCaption: (month: Date) => string;
    formatDay: (date: Date) => string;
    formatMonthDropdown: (month: Date) => string;
    formatWeekdayName: (weekday: Date) => string;
    formatYearDropdown: (year: Date) => string;
  };
  formatDate: (date: Date) => string;
}

const calendarLocaleCache = new Map<string, CalendarLocale>();

export function getCalendarLocale(locale?: Intl.LocalesArgument) {
  const key = String(locale ?? "");
  let calendarLocale = calendarLocaleCache.get(key);
  if (!calendarLocale) {
    calendarLocale = createCalendarLocale(locale);
    calendarLocaleCache.set(key, calendarLocale);
  }
  return calendarLocale;
}

function createCalendarLocale(locale: Intl.LocalesArgument): CalendarLocale {
  const lang = new Intl.DateTimeFormat(locale).resolvedOptions().locale;
  const digits = new Intl.NumberFormat(lang, { useGrouping: false });
  // The day picker is always Gregorian, whatever calendar the locale uses.
  const month = new Intl.DateTimeFormat(lang, {
    calendar: "gregory",
    month: "short",
  });
  const caption = new Intl.DateTimeFormat(lang, {
    calendar: "gregory",
    month: "long",
    year: "numeric",
  });
  const fullDate = new Intl.DateTimeFormat(lang, {
    calendar: "gregory",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const weekdays = getWeekdayNames(lang);

  return {
    lang,
    weekStartsOn: getWeekStart(lang),
    formatters: {
      formatCaption: (date) => caption.format(date),
      formatDay: (date) => digits.format(date.getDate()),
      formatMonthDropdown: (date) => month.format(date),
      formatWeekdayName: (date) => weekdays[date.getDay()] ?? "",
      formatYearDropdown: (date) => digits.format(date.getFullYear()),
    },
    formatDate: (date) =>
      Number.isNaN(date.getTime()) ? "" : fullDate.format(date),
  };
}

function getWeekdayNames(lang: string) {
  const narrow = formatWeek(lang, "narrow");
  if (isUnique(narrow)) return narrow;
  const names = formatWeek(lang, "short");
  const graphemes =
    typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter(lang, { granularity: "grapheme" })
      : undefined;
  const twoLetter = names.map((name) =>
    (graphemes
      ? Array.from(graphemes.segment(name), ({ segment }) => segment)
      : Array.from(name)
    )
      .slice(0, 2)
      .join(""),
  );
  return isUnique(twoLetter) ? twoLetter : names;
}

function formatWeek(lang: string, weekday: "narrow" | "short") {
  const format = new Intl.DateTimeFormat(lang, { weekday });
  // 2023-01-01 is a Sunday.
  return Array.from({ length: 7 }, (_, day) =>
    format.format(new Date(2023, 0, 1 + day)),
  );
}

function isUnique(names: string[]) {
  return new Set(names).size === names.length;
}

function getWeekStart(lang: string): WeekDay | undefined {
  const intlLocale = new Intl.Locale(lang) as Intl.Locale & {
    getWeekInfo?: () => { firstDay: number };
    weekInfo?: { firstDay: number };
  };
  const firstDay = (intlLocale.getWeekInfo?.() ?? intlLocale.weekInfo)
    ?.firstDay;
  return firstDay ? ((firstDay % 7) as WeekDay) : undefined;
}

const dateFormatCache = new Map<string, Intl.DateTimeFormat>();

function getDateFormat(
  locale: Intl.LocalesArgument,
  timeZone: string | undefined,
) {
  const key = `${String(locale ?? "")}|${timeZone ?? ""}`;
  let formatter = dateFormatCache.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, { timeZone });
    dateFormatCache.set(key, formatter);
  }
  return formatter;
}

function escapeAttributeValue(value: string) {
  return value.replace(/["\\]/g, "\\$&");
}

function dispatchInsertTextInput(element: HTMLElement, text: string) {
  element.dispatchEvent(
    new InputEvent("input", {
      bubbles: true,
      data: text,
      inputType: "insertText",
    }),
  );
}

const gridRefsByStore = new WeakMap<
  object,
  React.RefObject<HTMLElement | null>
>();

export function registerDataGridRef<TData extends RowData>(
  table: Table<DataGridFeatures, TData>,
  ref: React.RefObject<HTMLElement | null>,
) {
  gridRefsByStore.set(table.store, ref);
}

const GRID_CONTROL_ATTRIBUTE = "data-grid-control";
const storesByGridControl = new WeakMap<Element, object>();

export function registerDataGridControl<TData extends RowData>(
  table: Table<DataGridFeatures, TData> | undefined,
  element: Element | null,
) {
  if (!table || !element) return;
  element.setAttribute(GRID_CONTROL_ATTRIBUTE, "");
  storesByGridControl.set(element, table.store);
}

export function getIsGridShortcutTarget<TData extends RowData>(
  table: Table<DataGridFeatures, TData>,
  target: EventTarget | null,
) {
  const gridRef = gridRefsByStore.get(table.store);
  if (gridRef?.current && !getIsShown(gridRef.current)) return false;
  const owner = getShortcutOwner(
    target instanceof Element ? target : document.body,
  );
  if (!owner) return true;
  if (!(owner instanceof Element)) return owner === table.store;
  return !gridRef || owner === gridRef.current;
}

// Safari before 17.4 has no `checkVisibility`.
function getIsShown(element: Element) {
  return element.checkVisibility?.() ?? true;
}

function getShortcutOwner(target: Element) {
  const ownGrid = target.closest(DATA_GRID_SELECTOR);
  if (ownGrid) return ownGrid;

  const followedPopovers = new Set<Element>();
  let origin = target;
  let element: Element | null = target;
  while (element) {
    const grids = Array.from(
      element.querySelectorAll(DATA_GRID_SELECTOR),
    ).filter(getIsShown);
    if (grids.length > 0) {
      const nextGrid = grids.find((grid) => getIsBefore(origin, grid));
      return nextGrid ?? grids[0];
    }
    const store = getGridControlStore(element);
    if (store) return store;
    const opener: Element | null = followedPopovers.has(element)
      ? null
      : getPopoverOpener(element);
    if (opener) {
      followedPopovers.add(element);
      origin = opener;
    }
    element = opener ?? element.parentElement;
  }
  return null;
}

function getGridControlStore(element: Element) {
  const selector = `[${GRID_CONTROL_ATTRIBUTE}]`;
  const controls = element.matches(selector)
    ? [element]
    : element.querySelectorAll(selector);
  const stores = new Set<object>();
  for (const control of controls) {
    const store = storesByGridControl.get(control);
    if (store) stores.add(store);
  }
  const [store] = stores;
  return stores.size === 1 ? store : null;
}

function getIsBefore(element: Element, other: Element) {
  return Boolean(
    element.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
}

// Popovers render at the end of the page, away from the grid whose menu opened them.
function getPopoverOpener(popover: Element) {
  if (!popover.id || !popover.matches(POPOVER_SELECTOR)) return null;
  const opener = document.querySelector(
    `[aria-controls="${CSS.escape(popover.id)}"]`,
  );
  return popover.contains(opener) ? null : opener;
}

const objectUrlsByStore = new WeakMap<object, Set<string>>();

export function createFileObjectUrl<TData extends RowData>(
  table: Table<DataGridFeatures, TData>,
  file: File,
) {
  const url = URL.createObjectURL(file);
  let urls = objectUrlsByStore.get(table.store);
  if (!urls) {
    urls = new Set();
    objectUrlsByStore.set(table.store, urls);
  }
  urls.add(url);
  return url;
}

export function revokeFileObjectUrls<TData extends RowData>(
  table: Table<DataGridFeatures, TData>,
  data: readonly RowData[] = [],
) {
  const urls = objectUrlsByStore.get(table.store);
  if (!urls) return;
  objectUrlsByStore.delete(table.store);

  const keptUrls = new Set<string>();
  for (const row of data) {
    if (typeof row !== "object" || row === null) continue;
    for (const value of Object.values(row)) {
      if (!Array.isArray(value)) continue;
      for (const file of value) {
        const url = (file as { url?: unknown } | null)?.url;
        if (typeof url === "string" && urls.has(url)) keptUrls.add(url);
      }
    }
  }
  for (const url of urls) {
    if (!keptUrls.has(url)) URL.revokeObjectURL(url);
  }
}

const WHEEL_GESTURE_GAP = 150;

export function lockScrollAxis(element: HTMLElement) {
  let wheelTime = -Infinity;
  let movedX = 0;
  let movedY = 0;
  let left = element.scrollLeft;
  let top = element.scrollTop;

  function onWheel(event: WheelEvent) {
    if (event.timeStamp - wheelTime > WHEEL_GESTURE_GAP) {
      movedX = 0;
      movedY = 0;
    }
    wheelTime = event.timeStamp;
    movedX = movedX * 0.8 + Math.abs(event.deltaX);
    movedY = movedY * 0.8 + Math.abs(event.deltaY);
  }

  function onScroll(event: Event) {
    if (event.timeStamp - wheelTime <= WHEEL_GESTURE_GAP) {
      if (movedX > 0 && movedX >= 2 * movedY) element.scrollTop = top;
      else if (movedY > 0 && movedY >= 2 * movedX) element.scrollLeft = left;
    }
    left = element.scrollLeft;
    top = element.scrollTop;
  }

  function onRelease() {
    wheelTime = -Infinity;
  }

  element.addEventListener("wheel", onWheel, { passive: true });
  element.addEventListener("scroll", onScroll);
  element.addEventListener("pointerdown", onRelease);
  element.addEventListener("keydown", onRelease);
  return () => {
    element.removeEventListener("wheel", onWheel);
    element.removeEventListener("scroll", onScroll);
    element.removeEventListener("pointerdown", onRelease);
    element.removeEventListener("keydown", onRelease);
  };
}

function getSizeVar(prefix: string, id: string) {
  return `calc(var(--${prefix}-${id.replace(/[^\w-]/g, "\\$&")}-size) * 1px)`;
}

const MIN_CELL_EDITOR_ROOM = 288;

export interface CellEditorPlacement {
  side: "top" | "bottom";
  alignOffset: number;
  maxWidth?: number;
  isBehindPinned: boolean;
}

export const DEFAULT_CELL_EDITOR_PLACEMENT: CellEditorPlacement = {
  side: "bottom",
  alignOffset: 0,
  isBehindPinned: false,
};

export function isSameCellEditorPlacement(
  a: CellEditorPlacement,
  b: CellEditorPlacement,
) {
  return (
    a.side === b.side &&
    a.alignOffset === b.alignOffset &&
    a.maxWidth === b.maxWidth
  );
}

interface CellEditorOrigin {
  scrollLeft: number;
  gridWidth: number;
}

export function getCellEditorOrigin(
  grid: HTMLElement | null,
  previous: CellEditorOrigin | undefined,
) {
  if (!grid || previous?.gridWidth === grid.clientWidth) return previous;
  return { scrollLeft: grid.scrollLeft, gridWidth: grid.clientWidth };
}

export function getCellEditorPlacement({
  anchor,
  editor,
  overlap,
  origin,
}: {
  anchor: HTMLElement;
  editor: HTMLElement;
  overlap: boolean;
  origin?: CellEditorOrigin;
}): CellEditorPlacement {
  const grid = anchor.closest<HTMLElement>('[role="grid"]');
  if (!grid) return DEFAULT_CELL_EDITOR_PLACEMENT;

  const cell = anchor.getBoundingClientRect();
  const gridRect = grid.getBoundingClientRect();
  const header = grid.querySelector('[data-slot="data-grid-header"]');
  const footer = grid.querySelector('[data-slot="data-grid-footer"]');
  const top =
    gridRect.top +
    grid.clientTop +
    (header?.getBoundingClientRect().height ?? 0);
  const bottom =
    gridRect.top +
    grid.clientTop +
    grid.clientHeight -
    (footer?.getBoundingClientRect().height ?? 0);
  let left = gridRect.left + grid.clientLeft;
  let right = left + grid.clientWidth;

  const isRtl = getComputedStyle(grid).direction === "rtl";
  const center = getCenterBounds(anchor, { left, right }, isRtl);
  // The editor may already be capped to this room, so its cell's width counts too.
  const isBehindPinned =
    center !== null &&
    center.right - center.left >=
      Math.min(Math.max(editor.offsetWidth, cell.width), MIN_CELL_EDITOR_ROOM);
  if (isBehindPinned) ({ left, right } = center);

  const roomBelow = bottom - (overlap ? cell.top : cell.bottom);
  const roomAbove = (overlap ? cell.bottom : cell.top) - top;
  const side =
    editor.offsetHeight <= roomBelow || roomBelow >= roomAbove
      ? "bottom"
      : "top";

  const scrolledBy =
    isBehindPinned ||
    origin === undefined ||
    anchor.dataset.pinned !== undefined
      ? 0
      : grid.scrollLeft - origin.scrollLeft;
  const cellInset = isRtl
    ? right - cell.right - scrolledBy
    : cell.left - left + scrolledBy;
  const maxInset = Math.max(right - left - editor.offsetWidth, 0);
  let shift = cellInset - clamp(cellInset, 0, maxInset);
  if (isBehindPinned) {
    shift = clamp(shift, 0, Math.max(editor.offsetWidth - cell.width, 0));
  }

  return {
    side,
    alignOffset: shift === 0 ? 0 : -Math.round(shift),
    maxWidth: right - left,
    isBehindPinned,
  };
}

function getCenterBounds(
  cell: HTMLElement,
  { left, right }: { left: number; right: number },
  isRtl: boolean,
) {
  if (cell.dataset.pinned !== undefined) return null;
  const pinnedCells = cell.parentElement?.querySelectorAll<HTMLElement>(
    ':scope > [data-slot="data-grid-cell"][data-pinned]',
  );
  if (!pinnedCells?.length) return null;
  for (const pinnedCell of pinnedCells) {
    const rect = pinnedCell.getBoundingClientRect();
    if ((pinnedCell.dataset.pinned === "start") !== isRtl) {
      left = Math.max(left, rect.right);
    } else {
      right = Math.min(right, rect.left);
    }
  }
  return { left, right };
}
