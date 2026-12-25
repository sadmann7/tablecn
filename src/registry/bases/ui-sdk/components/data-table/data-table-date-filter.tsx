"use client";

import { type Column, type RowData, Subscribe } from "@tanstack/react-table";
import { dateParts, toISODate } from "@ui-sdk/core/date";
import * as React from "react";

import type { DataTableFeatures } from "@/lib/data-table-features";

import { getColumnLabel } from "@/lib/column-label";
import { formatDate } from "@/lib/format";
import { Button } from "@/registry/bases/ui-sdk/ui/button";
import { Calendar } from "@/registry/bases/ui-sdk/ui/calendar";
import { useDirection } from "@/registry/bases/ui-sdk/ui/direction";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/registry/bases/ui-sdk/ui/popover";
import { Separator } from "@/registry/bases/ui-sdk/ui/separator";
import { IconPlaceholder } from "@/registry/icons/icon-placeholder";

interface DateRange {
  from?: Date;
  to?: Date;
}

const CALENDAR_INITIAL_FOCUS = '[data-slot="calendar-day"][tabindex="0"]';

type DateSelection = Date[] | DateRange;

interface DataTableDateFilterProps<TData extends RowData> {
  column: Column<DataTableFeatures, TData>;
  title?: string;
  multiple?: boolean;
}

export function DataTableDateFilter<TData extends RowData>({
  column,
  ...props
}: DataTableDateFilterProps<TData>) {
  return (
    <Subscribe
      source={column.table.atoms.columnFilters}
      selector={() => column.getFilterValue()}
    >
      {(filterValue) => (
        <DataTableDateFilterContent
          column={column}
          columnFilterValue={filterValue}
          {...props}
        />
      )}
    </Subscribe>
  );
}

function DataTableDateFilterContent<TData extends RowData>({
  column,
  title = getColumnLabel(column),
  multiple,
  columnFilterValue,
}: DataTableDateFilterProps<TData> & {
  columnFilterValue: unknown;
}) {
  const dir = useDirection();
  const selectedDates = React.useMemo<DateSelection>(() => {
    if (!columnFilterValue) {
      return multiple ? { from: undefined, to: undefined } : [];
    }

    const timestamps = parseColumnFilterValue(columnFilterValue);
    if (multiple) {
      return {
        from: parseAsDate(timestamps[0]),
        to: parseAsDate(timestamps[1]),
      };
    }

    const date = parseAsDate(timestamps[0]);
    return date ? [date] : [];
  }, [columnFilterValue, multiple]);

  const onSelect = React.useCallback(
    (date: Date | DateRange | undefined) => {
      if (!date) {
        column.setFilterValue(undefined);
        return;
      }

      if (multiple && !("getTime" in date)) {
        const from = date.from ?? date.to;
        const to = date.to ?? date.from;
        if (!from || !to) {
          column.setFilterValue(undefined);
        } else if (from.toDateString() === to.toDateString()) {
          column.setFilterValue(from.getTime());
        } else {
          column.setFilterValue([from.getTime(), to.getTime()]);
        }
      } else if (!multiple && "getTime" in date) {
        column.setFilterValue(date.getTime());
      }
    },
    [column, multiple],
  );

  const onReset = React.useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      column.setFilterValue(undefined);
    },
    [column],
  );

  const hasValue = getIsDateRange(selectedDates)
    ? Boolean(selectedDates.from || selectedDates.to)
    : selectedDates.length > 0;
  const dateText = getIsDateRange(selectedDates)
    ? formatDateRange(selectedDates)
    : formatDate(selectedDates[0]);

  const label = (
    <span className="flex min-w-0 items-center gap-2">
      <bdi className="truncate">{title}</bdi>
      {hasValue && (
        <>
          <Separator
            orientation="vertical"
            className="mx-0.5 data-vertical:h-4 data-vertical:self-center"
          />
          <bdi className="truncate">{dateText}</bdi>
        </>
      )}
    </span>
  );

  return (
    <Popover>
      <PopoverTrigger
        render={<Button variant="outline" className="max-w-full shrink" />}
      >
        {hasValue ? (
          <span
            aria-hidden="true"
            className="rounded-sm opacity-70 transition-opacity hover:opacity-100"
            onClick={onReset}
          >
            <IconPlaceholder
              lucide="XCircle"
              tabler="IconCircleX"
              hugeicons="Cancel01Icon"
              phosphor="XCircleIcon"
              remixicon="RiCloseCircleLine"
            />
          </span>
        ) : (
          <IconPlaceholder
            lucide="CalendarIcon"
            tabler="IconCalendar"
            hugeicons="CalendarIcon"
            phosphor="CalendarIcon"
            remixicon="RiCalendarLine"
          />
        )}
        {label}
      </PopoverTrigger>
      <PopoverContent
        aria-label={`${title} filter`}
        dir={dir}
        className="w-auto p-0"
        align="start"
        initialFocus={CALENDAR_INITIAL_FOCUS}
      >
        {multiple ? (
          <Calendar
            captionLayout="dropdown"
            mode="range"
            value={getCalendarRange(selectedDates)}
            onValueChange={(value) => {
              if (!Array.isArray(value)) {
                onSelect(undefined);
                return;
              }
              onSelect({ from: getDate(value[0]), to: getDate(value[1]) });
            }}
          />
        ) : (
          <Calendar
            captionLayout="dropdown"
            mode="single"
            deselectable
            value={
              getIsDateRange(selectedDates)
                ? null
                : (toISODate(selectedDates[0]) ?? null)
            }
            onValueChange={(value) =>
              onSelect(typeof value === "string" ? getDate(value) : undefined)
            }
          />
        )}
        {hasValue && (
          <div className="border-t p-3">
            <Button
              aria-label={`Clear ${title} filter`}
              variant="outline"
              className="w-full"
              onClick={onReset}
            >
              Clear
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

function parseColumnFilterValue(value: unknown) {
  if (Array.isArray(value)) {
    return value.map((item) =>
      typeof item === "number" || typeof item === "string" ? item : undefined,
    );
  }
  if (typeof value === "string" || typeof value === "number") return [value];
  return [];
}

function parseAsDate(timestamp: number | string | undefined): Date | undefined {
  if (!timestamp) return undefined;
  const numericTimestamp =
    typeof timestamp === "string" ? Number(timestamp) : timestamp;
  const date = new Date(numericTimestamp);
  return !Number.isNaN(date.getTime()) ? date : undefined;
}

function getIsDateRange(value: DateSelection): value is DateRange {
  return !Array.isArray(value);
}

function formatDateRange(range: DateRange) {
  if (range.from && range.to) {
    if (range.from.toDateString() === range.to.toDateString()) {
      return formatDate(range.from);
    }
    return `${formatDate(range.from)} - ${formatDate(range.to)}`;
  }
  return formatDate(range.from ?? range.to);
}

function getCalendarRange(selection: DateSelection): [string, string] | null {
  if (!getIsDateRange(selection)) return null;
  const from = toISODate(selection.from ?? selection.to);
  const to = toISODate(selection.to ?? selection.from);
  return from && to ? [from, to] : null;
}

function getDate(value: string | undefined) {
  const parts = dateParts(value);
  return parts ? new Date(parts.year, parts.month - 1, parts.day) : undefined;
}
