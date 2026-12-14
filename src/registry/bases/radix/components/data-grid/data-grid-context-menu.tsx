"use client";

import {
  type ReactTable,
  type RowData,
  Subscribe,
} from "@tanstack/react-table";
import * as React from "react";
import { toast } from "sonner";

import type { DataGridFeatures } from "@/lib/data-grid-features";
import type {
  ContextMenuBuiltInItem,
  ContextMenuCustomItems,
  ContextMenuState,
} from "@/lib/data-grid-types";

import { getIsDataColumn } from "@/lib/data-grid-utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/registry/bases/radix/ui/dropdown-menu";
import { IconPlaceholder } from "@/registry/icons/icon-placeholder";

export interface DataGridContextMenuProps<TData extends RowData = RowData> {
  table: ReactTable<DataGridFeatures, TData, unknown>;
  dataGridRef: React.RefObject<HTMLDivElement | null>;
  contextMenuItems?: (rowIds: string[]) => ContextMenuCustomItems | undefined;
  contextMenuHiddenItems?: ContextMenuBuiltInItem[];
}

export function DataGridContextMenu<TData extends RowData>(
  props: DataGridContextMenuProps<TData>,
) {
  return (
    <Subscribe source={props.table.atoms.contextMenu}>
      {(contextMenu) =>
        contextMenu.open ? (
          <ContextMenu {...props} contextMenu={contextMenu} />
        ) : null
      }
    </Subscribe>
  );
}

interface ContextMenuProps<
  TData extends RowData,
> extends DataGridContextMenuProps<TData> {
  contextMenu: ContextMenuState;
}

const ContextMenu = React.memo(ContextMenuImpl, (prev, next) => {
  if (prev.contextMenu.open !== next.contextMenu.open) return false;
  if (!next.contextMenu.open) return true;
  return (
    prev.contextMenu.x === next.contextMenu.x &&
    prev.contextMenu.y === next.contextMenu.y &&
    prev.contextMenuItems === next.contextMenuItems &&
    prev.contextMenuHiddenItems === next.contextMenuHiddenItems
  );
}) as typeof ContextMenuImpl;

function ContextMenuImpl<TData extends RowData>({
  table,
  dataGridRef,
  contextMenuItems,
  contextMenuHiddenItems = [],
  contextMenu,
}: ContextMenuProps<TData>) {
  // The table keeps its identity, so the compiler would cache the selection reads.
  "use no memo";
  const canEditCells = table.getCanEditSelectedCells();
  const focusedColumn = table.getFocusedCell()?.column;
  const canPasteHere = !!focusedColumn && getIsDataColumn(focusedColumn);

  const showCopy = !contextMenuHiddenItems.includes("copy");
  const showCut =
    !contextMenuHiddenItems.includes("cut") &&
    table.options.enableCut !== false;
  const showPaste =
    !contextMenuHiddenItems.includes("paste") && table.getCanPaste();
  const showClear = !contextMenuHiddenItems.includes("clear");
  const showDeleteRows =
    !contextMenuHiddenItems.includes("deleteRows") && table.getCanDeleteRows();

  const rowIds = contextMenuItems ? table.getCellSelectionRowIds() : [];
  const customItems =
    rowIds.length > 0 ? contextMenuItems?.(rowIds) : undefined;

  const triggerStyle = React.useMemo<React.CSSProperties>(
    () => ({
      position: "fixed",
      left: `${contextMenu.x}px`,
      top: `${contextMenu.y}px`,
      width: "1px",
      height: "1px",
      padding: 0,
      margin: 0,
      border: "none",
      background: "transparent",
      pointerEvents: "none",
      opacity: 0,
    }),
    [contextMenu.x, contextMenu.y],
  );

  const onCloseAutoFocus = React.useCallback(
    (event: Event) => {
      event.preventDefault();
      const focusedCell = table.getFocusedCell();
      if (focusedCell && table.options.onCellFocus) {
        table.options.onCellFocus({
          rowId: focusedCell.row.id,
          columnId: focusedCell.column.id,
        });
        return;
      }
      dataGridRef.current?.focus();
    },
    [table, dataGridRef],
  );

  const onOpenChange = React.useCallback(
    (open: boolean) => {
      if (!open) table.closeContextMenu();
    },
    [table],
  );

  const onCopy = React.useCallback(() => {
    void table.copySelectedCells();
  }, [table]);

  const onCut = React.useCallback(() => {
    void table.cutSelectedCells();
  }, [table]);

  const onPaste = React.useCallback(() => {
    void table.pasteCells();
  }, [table]);

  const onClear = React.useCallback(() => {
    const clearedCount = table.clearCells(table.getSelectedCells());
    if (clearedCount === 0) return;

    toast.success(
      `${clearedCount} cell${clearedCount !== 1 ? "s" : ""} cleared`,
    );
  }, [table]);

  const onDelete = React.useCallback(() => {
    const rowIds = new Set(table.getSelectedCells().map((cell) => cell.rowId));
    if (rowIds.size === 0) return;

    table.deleteRows(Array.from(rowIds));

    toast.success(`${rowIds.size} row${rowIds.size !== 1 ? "s" : ""} deleted`);
  }, [table]);

  const groups = [
    { key: "start", items: customItems?.start },
    {
      key: "cells",
      items: (showCopy || showCut || showPaste || showClear) && (
        <>
          {showCopy && (
            <DropdownMenuItem onSelect={onCopy}>
              <IconPlaceholder
                lucide="CopyIcon"
                tabler="IconCopy"
                hugeicons="Copy01Icon"
                phosphor="CopyIcon"
                remixicon="RiFileCopyLine"
              />
              Copy
            </DropdownMenuItem>
          )}
          {showCut && (
            <DropdownMenuItem onSelect={onCut} disabled={!canEditCells}>
              <IconPlaceholder
                lucide="ScissorsIcon"
                tabler="IconCut"
                hugeicons="ScissorIcon"
                phosphor="ScissorsIcon"
                remixicon="RiScissorsLine"
              />
              Cut
            </DropdownMenuItem>
          )}
          {showPaste && (
            <DropdownMenuItem onSelect={onPaste} disabled={!canPasteHere}>
              <IconPlaceholder
                lucide="ClipboardPasteIcon"
                tabler="IconClipboard"
                hugeicons="ClipboardPasteIcon"
                phosphor="ClipboardIcon"
                remixicon="RiClipboardLine"
              />
              Paste
            </DropdownMenuItem>
          )}
          {showClear && (
            <DropdownMenuItem onSelect={onClear} disabled={!canEditCells}>
              <IconPlaceholder
                lucide="EraserIcon"
                tabler="IconEraser"
                hugeicons="DeleteIcon"
                phosphor="EraserIcon"
                remixicon="RiEraserLine"
              />
              Clear
            </DropdownMenuItem>
          )}
        </>
      ),
    },
    {
      key: "rows",
      items: showDeleteRows && (
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          <IconPlaceholder
            lucide="Trash2Icon"
            tabler="IconTrash"
            hugeicons="Delete02Icon"
            phosphor="TrashIcon"
            remixicon="RiDeleteBinLine"
          />
          Delete rows
        </DropdownMenuItem>
      ),
    },
    { key: "end", items: customItems?.end },
  ].filter((group) => group.items);

  const isEmpty = groups.length === 0;

  React.useEffect(() => {
    if (contextMenu.open && isEmpty) table.closeContextMenu();
  }, [table, contextMenu.open, isEmpty]);

  if (isEmpty) return null;

  return (
    <DropdownMenu open={contextMenu.open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger style={triggerStyle} />
      <DropdownMenuContent
        data-grid-popover=""
        align="start"
        className="w-auto max-w-80 min-w-48"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        {groups.map((group, index) => (
          <React.Fragment key={group.key}>
            {index > 0 && <DropdownMenuSeparator />}
            <DropdownMenuGroup>
              {index === 0 && customItems?.label && (
                <DropdownMenuLabel className="truncate">
                  {customItems.label}
                </DropdownMenuLabel>
              )}
              {group.items}
            </DropdownMenuGroup>
          </React.Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
