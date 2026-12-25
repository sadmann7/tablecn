"use client";

import type { Column, RowData } from "@tanstack/react-table";

import { contains } from "@base-ui/utils/shadowDom";
import { useTimeout } from "@base-ui/utils/useTimeout";
import { cn } from "cn";
import * as React from "react";

import type { DataTableFeatures } from "@/lib/data-table-features";
import type { ColumnFilterItem } from "@/lib/data-table-types";

import { getColumnLabel } from "@/lib/column-label";
import {
  getColumnNumberOptions,
  getRangeFilterBounds,
  getValidRangeFilterBounds,
} from "@/lib/data-table-utils";
import { Input } from "@/registry/bases/ui-sdk/ui/input";

const INVALID_RING_DELAY_MS = 500;

interface DataTableRangeFilterProps<
  TData extends RowData,
> extends React.ComponentProps<"div"> {
  filter: ColumnFilterItem;
  column: Column<DataTableFeatures, TData>;
  inputId: string;
  onFilterUpdate: (
    filterId: string,
    updates: Partial<Omit<ColumnFilterItem, "filterId">>,
  ) => void;
}

export function DataTableRangeFilter<TData extends RowData>({
  filter,
  column,
  inputId,
  onFilterUpdate,
  onBlur,
  className,
  ...props
}: DataTableRangeFilterProps<TData>) {
  const meta = column.columnDef.meta;
  const bounds = getColumnNumberOptions(meta);

  const [startValue, endValue] = getRangeFilterValues(filter.value).map(
    getInputValue,
  );
  const [drafts, setDrafts] = React.useState<[string | null, string | null]>([
    null,
    null,
  ]);
  const [startInput, endInput] = getInputValues(drafts);
  const [showInvalid, setShowInvalid] = React.useState(false);
  const invalidTimeout = useTimeout();

  function onInvalidChange(isInvalid: boolean) {
    invalidTimeout.clear();
    if (!isInvalid) {
      setShowInvalid(false);
      return;
    }
    if (showInvalid) return;
    invalidTimeout.start(INVALID_RING_DELAY_MS, () => setShowInvalid(true));
  }

  function getInputValues(
    nextDrafts: [string | null, string | null],
  ): [string, string] {
    return [nextDrafts[0] ?? startValue ?? "", nextDrafts[1] ?? endValue ?? ""];
  }

  function onBoundsUpdate([start, end]: [
    number | undefined,
    number | undefined,
  ]) {
    onFilterUpdate(filter.filterId, {
      value: [start?.toString() ?? "", end?.toString() ?? ""],
    });
  }

  function onDraftChange(index: 0 | 1, value: string) {
    const nextDrafts: [string | null, string | null] =
      index === 0 ? [value, drafts[1]] : [drafts[0], value];
    setDrafts(nextDrafts);

    const nextBounds = getValidRangeFilterBounds(getInputValues(nextDrafts));
    if (nextBounds) onBoundsUpdate(nextBounds);
    onInvalidChange(!nextBounds);
  }

  function onDraftCommit() {
    if (drafts[0] === null && drafts[1] === null) return;

    onBoundsUpdate(getRangeFilterBounds([startInput, endInput]));
    setDrafts([null, null]);
    onInvalidChange(false);
  }

  function onContainerBlur(event: React.FocusEvent<HTMLDivElement>) {
    onBlur?.(event);
    if (
      event.relatedTarget instanceof Element &&
      contains(event.currentTarget, event.relatedTarget)
    )
      return;
    onDraftCommit();
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") onDraftCommit();
  }

  return (
    <div
      data-slot="data-table-range-filter"
      className={cn("flex w-full items-center gap-2", className)}
      {...props}
      onBlur={onContainerBlur}
    >
      <Input
        id={`${inputId}-min`}
        type="number"
        aria-label={`${getColumnLabel(column)} minimum value`}
        aria-invalid={(showInvalid && drafts[0] !== null) || undefined}
        data-slot="data-table-range-filter-min"
        inputMode="numeric"
        placeholder={bounds?.min?.toString() ?? "Min"}
        className="w-full min-w-20"
        value={startInput}
        onChange={(event) => onDraftChange(0, event.target.value)}
        onKeyDown={onInputKeyDown}
      />
      <span
        data-slot="data-table-range-filter-separator"
        className="shrink-0 text-sm text-muted-foreground"
      >
        to
      </span>
      <Input
        id={`${inputId}-max`}
        type="number"
        aria-label={`${getColumnLabel(column)} maximum value`}
        aria-invalid={(showInvalid && drafts[1] !== null) || undefined}
        data-slot="data-table-range-filter-max"
        inputMode="numeric"
        placeholder={bounds?.max?.toString() ?? "Max"}
        className="w-full min-w-20"
        value={endInput}
        onChange={(event) => onDraftChange(1, event.target.value)}
        onKeyDown={onInputKeyDown}
      />
    </div>
  );
}

function getRangeFilterValues(value: string | string[]): [string, string] {
  if (Array.isArray(value)) return [value[0] ?? "", value[1] ?? ""];
  return [value, ""];
}

function getInputValue(value: string) {
  return value === "" || Number.isNaN(Number(value)) ? "" : value;
}
