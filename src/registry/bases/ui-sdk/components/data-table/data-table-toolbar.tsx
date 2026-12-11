"use client";

import {
  type Column,
  type ReactTable,
  type RowData,
  Subscribe,
} from "@tanstack/react-table";
import { cn } from "cn";
import * as React from "react";

import type { DataTableFeatures } from "@/lib/data-table-features";

import {
  getColumnNumberOptions,
  getColumnSelectOptions,
  getFilterVariant,
  getIsNumberRangeColumn,
} from "@/lib/data-table-utils";
import { DataTableDateFilter } from "@/registry/bases/ui-sdk/components/data-table/data-table-date-filter";
import { DataTableFacetedFilter } from "@/registry/bases/ui-sdk/components/data-table/data-table-faceted-filter";
import { DataTableSliderFilter } from "@/registry/bases/ui-sdk/components/data-table/data-table-slider-filter";
import { DataTableViewOptions } from "@/registry/bases/ui-sdk/components/data-table/data-table-view-options";
import { Button } from "@/registry/bases/ui-sdk/ui/button";
import { Input } from "@/registry/bases/ui-sdk/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/registry/bases/ui-sdk/ui/input-group";
import { IconPlaceholder } from "@/registry/icons/icon-placeholder";

const BOOLEAN_OPTIONS = [
  { label: "True", value: "true" },
  { label: "False", value: "false" },
];

interface DataTableToolbarProps<
  TData extends RowData,
> extends React.ComponentProps<"div"> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
  globalFilterPlaceholder?: string;
}

export function DataTableToolbar<TData extends RowData>({
  table,
  globalFilterPlaceholder,
  children,
  className,
  ...props
}: DataTableToolbarProps<TData>) {
  const columns = React.useMemo(
    () => table.getAllLeafColumns().filter((column) => column.getCanFilter()),
    [table],
  );

  const toolbarRef = React.useRef<HTMLDivElement>(null);

  function onReset() {
    table.resetColumnFilters(true);
    table.resetJoinOperator();
    table.resetGlobalFilter(true);
    toolbarRef.current
      ?.closest('[data-slot="data-table"]')
      ?.querySelector<HTMLElement>('[data-slot="data-table-frame"]')
      ?.focus();
  }

  return (
    <div
      ref={toolbarRef}
      data-slot="data-table-toolbar"
      className={cn(
        "flex w-full flex-wrap items-start justify-between gap-2 p-1",
        className,
      )}
      {...props}
    >
      <div className="flex min-w-[min(100%,24rem)] flex-1 flex-wrap items-center gap-2">
        {globalFilterPlaceholder &&
        table.options.enableGlobalFilter !== false ? (
          <Subscribe
            source={table.atoms.globalFilter}
            selector={(globalFilter) => readFilterInputValue(globalFilter)}
          >
            {(globalFilter) => (
              <Input
                aria-label={globalFilterPlaceholder}
                placeholder={globalFilterPlaceholder}
                value={globalFilter}
                onChange={(event) => table.setGlobalFilter(event.target.value)}
                className="w-40 text-ellipsis lg:w-56"
              />
            )}
          </Subscribe>
        ) : null}
        {columns.map((column) => (
          <DataTableToolbarFilter key={column.id} column={column} />
        ))}
        <table.Subscribe
          selector={(state) =>
            state.columnFilters.length > 0 || Boolean(state.globalFilter)
          }
        >
          {(isFiltered) =>
            isFiltered && (
              <Button
                aria-label="Reset filters"
                variant="outline"
                onClick={onReset}
              >
                <IconPlaceholder
                  lucide="X"
                  tabler="IconX"
                  hugeicons="Cancel01Icon"
                  phosphor="XIcon"
                  remixicon="RiCloseLine"
                />
                Reset
              </Button>
            )
          }
        </table.Subscribe>
      </div>
      <div className="ms-auto flex items-center gap-2">
        {children}
        <DataTableViewOptions table={table} align="end" />
      </div>
    </div>
  );
}

interface DataTableToolbarFilterProps<TData extends RowData> {
  column: Column<DataTableFeatures, TData>;
}

function DataTableToolbarFilter<TData extends RowData>({
  column,
}: DataTableToolbarFilterProps<TData>) {
  const columnMeta = column.columnDef.meta;
  if (!columnMeta?.variant) return null;

  const title = columnMeta.label ?? column.id;
  const placeholder = columnMeta.placeholder ?? columnMeta.label;
  const filterVariant = getFilterVariant(columnMeta);

  switch (filterVariant) {
    case "text":
      return (
        <DataTableFilterInput
          column={column}
          placeholder={placeholder}
          className="w-40 text-ellipsis lg:w-56"
        />
      );

    case "number": {
      if (getIsNumberRangeColumn(column)) {
        return <DataTableSliderFilter column={column} title={title} />;
      }

      return (
        <DataTableFilterInput
          column={column}
          type="number"
          inputMode="numeric"
          placeholder={placeholder}
          unit={getColumnNumberOptions(columnMeta)?.unit}
          className="w-30"
        />
      );
    }

    case "date":
      return <DataTableDateFilter column={column} title={title} multiple />;

    case "select":
      return (
        <DataTableFacetedFilter
          column={column}
          title={title}
          options={getColumnSelectOptions(columnMeta)}
          multiple={columnMeta.multiple ?? true}
        />
      );

    case "boolean":
      return (
        <DataTableFacetedFilter
          column={column}
          title={title}
          options={BOOLEAN_OPTIONS}
        />
      );

    default:
      return null;
  }
}

interface DataTableFilterInputProps<TData extends RowData> extends Omit<
  React.ComponentProps<"input">,
  "defaultValue"
> {
  column: Column<DataTableFeatures, TData>;
  unit?: string;
}

function DataTableFilterInput<TData extends RowData>({
  column,
  type = "text",
  unit,
  className,
  ...props
}: DataTableFilterInputProps<TData>) {
  return (
    <Subscribe
      source={column.table.atoms.columnFilters}
      selector={() => column.getFilterValue()}
    >
      {(filterValue) => {
        const inputProps = {
          type,
          ...props,
          value: readFilterInputValue(filterValue),
          onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
            column.setFilterValue(event.target.value || undefined),
        };

        if (!unit) return <Input {...inputProps} className={className} />;

        return (
          <InputGroup className={className}>
            <InputGroupInput {...inputProps} />
            <InputGroupAddon align="inline-end">
              <InputGroupText>{unit}</InputGroupText>
            </InputGroupAddon>
          </InputGroup>
        );
      }}
    </Subscribe>
  );
}

function readFilterInputValue(value: unknown) {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value.join(",");
  }

  return "";
}
