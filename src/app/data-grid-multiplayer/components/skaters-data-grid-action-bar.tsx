"use client";

import {
  type Row,
  type RowData,
  Subscribe,
  type Table,
} from "@tanstack/react-table";
import { CheckCircle2, Copy, Palette, Trash2, X } from "lucide-react";
import * as React from "react";

import type { DataGridFeatures } from "@/lib/data-grid-features";
import type { ColumnSelectOption } from "@/lib/data-grid-types";

import { ActionBarTooltipItem } from "@/components/action-bar-tooltip-item";
import { registerDataGridControl } from "@/lib/data-grid-utils";
import {
  ActionBar,
  ActionBarClose,
  ActionBarGroup,
  ActionBarSelection,
  ActionBarSeparator,
} from "@/registry/bases/radix/ui/action-bar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/registry/bases/radix/ui/dropdown-menu";

type SkaterRows<TData extends RowData> = Row<DataGridFeatures, TData>[];

interface SkatersDataGridActionBarProps<TData extends RowData> {
  table: Table<DataGridFeatures, TData>;
  statusOptions?: ColumnSelectOption[];
  styleOptions?: ColumnSelectOption[];
  onStatusUpdate?: (value: string, rows: SkaterRows<TData>) => void;
  onStyleUpdate?: (value: string, rows: SkaterRows<TData>) => void;
  onDuplicate?: (rows: SkaterRows<TData>) => void;
  onDelete?: (rows: SkaterRows<TData>) => void;
}

export function SkatersDataGridActionBar<TData extends RowData>(
  props: SkatersDataGridActionBarProps<TData>,
) {
  return (
    <Subscribe
      source={props.table.store}
      selector={() => getSelectionCount(props.table)}
    >
      {({ hasRowSelection, selectedCount }) => (
        <SkatersDataGridActionBarImpl
          {...props}
          hasRowSelection={hasRowSelection}
          selectedCount={selectedCount}
        />
      )}
    </Subscribe>
  );
}

interface SkatersDataGridActionBarImplProps<TData extends RowData>
  extends
    SkatersDataGridActionBarProps<TData>,
    ReturnType<typeof getSelectionCount> {}

function SkatersDataGridActionBarImpl<TData extends RowData>({
  table,
  hasRowSelection,
  selectedCount,
  statusOptions,
  styleOptions,
  onStatusUpdate,
  onStyleUpdate,
  onDuplicate,
  onDelete,
}: SkatersDataGridActionBarImplProps<TData>) {
  const onOpenChange = React.useCallback(
    (open: boolean) => {
      if (!open) {
        table.toggleAllRowsSelected(false);
        table.clearSelection();
      }
    },
    [table],
  );

  return (
    <ActionBar
      ref={(element) => registerDataGridControl(table, element)}
      data-grid-popover=""
      open={selectedCount > 0}
      onOpenChange={onOpenChange}
    >
      <ActionBarSelection className="whitespace-nowrap">
        <span className="font-medium">{selectedCount}</span>
        <span>
          {hasRowSelection
            ? selectedCount === 1
              ? "row"
              : "rows"
            : selectedCount === 1
              ? "cell"
              : "cells"}{" "}
          selected
        </span>
        <ActionBarSeparator />
        <ActionBarClose>
          <X />
        </ActionBarClose>
      </ActionBarSelection>
      <ActionBarSeparator />
      <ActionBarGroup>
        {statusOptions && statusOptions.length > 0 && onStatusUpdate && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <ActionBarTooltipItem
                variant="secondary"
                label="Status"
                icon={<CheckCircle2 />}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent data-grid-popover>
              {statusOptions.map((option) => (
                <DropdownMenuItem
                  key={option.value}
                  onClick={() =>
                    onStatusUpdate(option.value, getTargetRows(table))
                  }
                >
                  {option.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {styleOptions && styleOptions.length > 0 && onStyleUpdate && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <ActionBarTooltipItem
                variant="secondary"
                label="Style"
                icon={<Palette />}
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent data-grid-popover>
              {styleOptions.map((option) => (
                <DropdownMenuItem
                  key={option.value}
                  onClick={() =>
                    onStyleUpdate(option.value, getTargetRows(table))
                  }
                >
                  {option.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {onDuplicate && (
          <ActionBarTooltipItem
            variant="secondary"
            label="Duplicate"
            icon={<Copy />}
            onClick={() => onDuplicate(getTargetRows(table))}
          />
        )}
        {onDelete && (
          <ActionBarTooltipItem
            variant="destructive"
            label="Delete"
            icon={<Trash2 />}
            onClick={() => onDelete(getTargetRows(table))}
          />
        )}
      </ActionBarGroup>
    </ActionBar>
  );
}

function getTargetRows<TData extends RowData>(
  table: Table<DataGridFeatures, TData>,
) {
  if (table.getHasRowSelection()) return table.getSelectedRowModel().rows;

  const rowIds = new Set(table.getSelectedCells().map((cell) => cell.rowId));
  return table.getRowModel().rows.filter((row) => rowIds.has(row.id));
}

function getSelectionCount<TData extends RowData>(
  table: Table<DataGridFeatures, TData>,
) {
  const hasRowSelection = table.getHasRowSelection();
  return {
    hasRowSelection,
    selectedCount: hasRowSelection
      ? table.getSelectedRowIds().length
      : table.getSelectedRangeCellCount(),
  };
}
