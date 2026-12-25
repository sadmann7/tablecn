"use client";

import { ownerDocument } from "@base-ui/utils/owner";
import { activeElement } from "@base-ui/utils/shadowDom";
import {
  type Column,
  type Header,
  type ReactTable,
  type RowData,
  type SortDirection,
  Subscribe,
  type Table,
} from "@tanstack/react-table";
import { cn } from "cn";
import * as React from "react";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { getBadgeListWidth } from "@/hooks/use-badge-overflow";
import {
  getColumnFitSize,
  getColumnLabel,
  getColumnVariantLabel,
  getIsEventOnScrollbar,
  getIsFileCellData,
  pinColumn,
} from "@/lib/data-grid-utils";
import { hideColumn } from "@/lib/hide-column";
import { useDataGridPopoverContainer } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-cell-variants";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/registry/bases/ui-sdk/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/registry/bases/ui-sdk/ui/tooltip";
import { IconPlaceholder } from "@/registry/icons/icon-placeholder";

interface DataGridColumnHeaderProps<
  TData extends RowData,
  TValue,
> extends React.ComponentProps<typeof DropdownMenuTrigger> {
  table: ReactTable<DataGridFeatures, TData, unknown>;
  header: Header<DataGridFeatures, TData, TValue>;
}

export function DataGridColumnHeader<TData extends RowData, TValue>(
  props: DataGridColumnHeaderProps<TData, TValue>,
) {
  return (
    <Subscribe
      source={props.table.atoms.columnResizing}
      selector={(columnResizing) => columnResizing.isResizingColumn}
    >
      {(resizingColumnId) => (
        <DataGridColumnHeaderContent
          {...props}
          resizingColumnId={resizingColumnId}
        />
      )}
    </Subscribe>
  );
}

function DataGridColumnHeaderContent<TData extends RowData, TValue>({
  table,
  header,
  resizingColumnId,
  onClick,
  onPointerDown,
  onMouseDown,
  className,
  ...props
}: DataGridColumnHeaderProps<TData, TValue> & {
  resizingColumnId: string | false;
}) {
  const column = header.column;
  const labelRef = React.useRef<HTMLSpanElement>(null);
  const isAnyColumnResizing = resizingColumnId !== false;
  const popoverContainer = useDataGridPopoverContainer();
  const label = getColumnLabel(column);
  const canDrag = column.getCanOrder() && !column.columns.length;

  const meta = column.columnDef.meta;
  const columnVariant = getColumnVariantLabel(meta);
  const ColumnIcon = meta?.icon ?? columnVariant?.icon;

  const onTriggerPointerDown = React.useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      onPointerDown?.(event);
      if (event.defaultPrevented) return;

      if (getIsEventOnScrollbar(event)) return;
      if (event.button === 0 && !canDrag) table.selectColumnCells(column.id);
    },
    [table, column.id, onPointerDown, canDrag],
  );

  const onTriggerMouseDown = React.useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      onMouseDown?.(event);
      if (event.defaultPrevented) return;

      if (getIsEventOnScrollbar(event)) event.preventDefault();
    },
    [onMouseDown],
  );

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          data-column-drag={canDrag ? column.id : undefined}
          tabIndex={-1}
          className={cn(
            "flex size-full items-center justify-between gap-2 p-2 text-sm outline-none hover:bg-accent/40 focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset data-open:bg-accent/40 [&_svg]:size-4",
            canDrag && "select-none",
            isAnyColumnResizing && "pointer-events-none",
            className,
          )}
          onClick={(event) => {
            onClick?.(event);
            if (
              event.defaultPrevented ||
              !canDrag ||
              getIsEventOnScrollbar(event)
            )
              return;
            if (table.getEditingCell()) {
              event.currentTarget.focus({ preventScroll: true });
              table.stopEditing();
            }
            if (event.detail > 0) table.selectColumnCells(column.id);
          }}
          onPointerDown={onTriggerPointerDown}
          onMouseDown={onTriggerMouseDown}
          {...props}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            {ColumnIcon &&
              (columnVariant ? (
                <Tooltip delay={100}>
                  <TooltipTrigger
                    render={
                      <ColumnIcon className="size-3.5 shrink-0 text-muted-foreground" />
                    }
                  />
                  <TooltipContent side="top">
                    <p>{columnVariant.label}</p>
                  </TooltipContent>
                </Tooltip>
              ) : (
                <ColumnIcon className="size-3.5 shrink-0 text-muted-foreground" />
              ))}
            <span ref={labelRef} className="truncate">
              {label}
            </span>
          </div>
          <IconPlaceholder
            lucide="ChevronDownIcon"
            tabler="IconChevronDown"
            hugeicons="ArrowDown01Icon"
            phosphor="CaretDownIcon"
            remixicon="RiArrowDownSLine"
            className="shrink-0 text-muted-foreground"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          container={popoverContainer}
          align="start"
          sideOffset={1}
          className="w-60"
        >
          <DataGridColumnMenuItems column={column} labelRef={labelRef} />
        </DropdownMenuContent>
      </DropdownMenu>
      {header.column.getCanResize() && (
        <DataGridColumnResizer
          table={table}
          header={header}
          label={label}
          isResizing={resizingColumnId === column.id}
          isNextColumnPinned={getIsNextColumnPinned(header)}
        />
      )}
    </>
  );
}

interface DataGridColumnMenuItemsProps<TData extends RowData, TValue> {
  column: Column<DataGridFeatures, TData, TValue>;
  labelRef: React.RefObject<HTMLElement | null>;
}

function DataGridColumnMenuItems<TData extends RowData, TValue>({
  column,
  labelRef,
}: DataGridColumnMenuItemsProps<TData, TValue>) {
  const { table } = column;
  const canSort = column.getCanSort();
  const canPin = column.getCanPin();
  const canOrder = column.getCanOrder();
  const sortDirection = column.getIsSorted();
  const pinnedPosition = column.getIsPinned();

  const isRtl = table.options.dir === "rtl";
  const leftStep = isRtl ? 1 : -1;
  const leftPosition = isRtl ? "end" : "start";
  const rightPosition = isRtl ? "start" : "end";

  function onSortingChange(direction: SortDirection) {
    table.setSorting((prev) => {
      const sort = { id: column.id, desc: direction === "desc" };
      if (!column.getCanMultiSort()) return [sort];
      return [sort, ...prev.filter((item) => item.id !== column.id)].slice(
        0,
        table.options.maxMultiSortColCount,
      );
    });
  }

  return (
    <>
      {canSort && (
        <DropdownMenuGroup>
          <DropdownMenuCheckboxItem
            className="relative ltr:pr-8 ltr:pl-2 rtl:pr-2 rtl:pl-8 [&_svg]:text-muted-foreground [&>span:first-child]:ltr:right-2 [&>span:first-child]:ltr:left-auto [&>span:first-child]:rtl:right-auto [&>span:first-child]:rtl:left-2"
            checked={sortDirection === "asc"}
            closeOnSelect
            onCheckedChange={() => onSortingChange("asc")}
          >
            <IconPlaceholder
              lucide="ChevronUpIcon"
              tabler="IconChevronUp"
              hugeicons="ArrowUp01Icon"
              phosphor="CaretUpIcon"
              remixicon="RiArrowUpSLine"
            />
            Sort ascending
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            className="relative ltr:pr-8 ltr:pl-2 rtl:pr-2 rtl:pl-8 [&_svg]:text-muted-foreground [&>span:first-child]:ltr:right-2 [&>span:first-child]:ltr:left-auto [&>span:first-child]:rtl:right-auto [&>span:first-child]:rtl:left-2"
            checked={sortDirection === "desc"}
            closeOnSelect
            onCheckedChange={() => onSortingChange("desc")}
          >
            <IconPlaceholder
              lucide="ChevronDownIcon"
              tabler="IconChevronDown"
              hugeicons="ArrowDown01Icon"
              phosphor="CaretDownIcon"
              remixicon="RiArrowDownSLine"
            />
            Sort descending
          </DropdownMenuCheckboxItem>
          {sortDirection && (
            <DropdownMenuItem
              className="[&_svg]:text-muted-foreground"
              onSelect={() => column.clearSorting()}
            >
              <IconPlaceholder
                lucide="XIcon"
                tabler="IconX"
                hugeicons="Cancel01Icon"
                phosphor="XIcon"
                remixicon="RiCloseLine"
              />
              Remove sort
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
      )}
      {canPin && (
        <>
          {canSort && <DropdownMenuSeparator />}
          <DropdownMenuGroup>
            {(
              [
                ["left", leftPosition],
                ["right", rightPosition],
              ] as const
            ).map(([side, position]) => {
              const isPinned = pinnedPosition === position;

              return (
                <DropdownMenuItem
                  key={side}
                  className="[&_svg]:text-muted-foreground"
                  onSelect={() =>
                    pinColumn(column, isPinned ? false : position)
                  }
                >
                  {isPinned ? (
                    <IconPlaceholder
                      lucide="PinOffIcon"
                      tabler="IconPinnedOff"
                      hugeicons="BookmarkIcon"
                      phosphor="PushPinSlashIcon"
                      remixicon="RiUnpinLine"
                    />
                  ) : (
                    <IconPlaceholder
                      lucide="PinIcon"
                      tabler="IconPin"
                      hugeicons="BookmarkIcon"
                      phosphor="PushPinIcon"
                      remixicon="RiPushpinLine"
                    />
                  )}
                  {isPinned ? `Unpin from ${side}` : `Pin to ${side}`}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        </>
      )}
      {canOrder && (
        <>
          {(canSort || canPin) && <DropdownMenuSeparator />}
          <DropdownMenuGroup>
            <DropdownMenuItem
              className="[&_svg]:text-muted-foreground"
              disabled={!column.getCanMove(leftStep)}
              onSelect={() => column.move(leftStep)}
            >
              <IconPlaceholder
                lucide="ArrowLeftIcon"
                tabler="IconArrowLeft"
                hugeicons="ArrowLeft02Icon"
                phosphor="ArrowLeftIcon"
                remixicon="RiArrowLeftLine"
              />
              Move left
            </DropdownMenuItem>
            <DropdownMenuItem
              className="[&_svg]:text-muted-foreground"
              disabled={!column.getCanMove(-leftStep)}
              onSelect={() => column.move(-leftStep)}
            >
              <IconPlaceholder
                lucide="ArrowRightIcon"
                tabler="IconArrowRight"
                hugeicons="ArrowRight02Icon"
                phosphor="ArrowRightIcon"
                remixicon="RiArrowRightLine"
              />
              Move right
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </>
      )}
      {column.getCanHide() && (
        <>
          {(canSort || canPin || canOrder) && <DropdownMenuSeparator />}
          <DropdownMenuItem
            className="[&_svg]:text-muted-foreground"
            onSelect={() => hideColumn(column, labelRef.current)}
          >
            <IconPlaceholder
              lucide="EyeOffIcon"
              tabler="IconEyeClosed"
              hugeicons="ViewOffIcon"
              phosphor="EyeSlashIcon"
              remixicon="RiEyeOffLine"
            />
            Hide column
          </DropdownMenuItem>
        </>
      )}
    </>
  );
}

interface DataGridColumnResizerProps<
  TData extends RowData,
  TValue,
> extends DataGridColumnHeaderProps<TData, TValue> {
  label: string;
  isResizing: boolean;
  isNextColumnPinned: boolean;
}

const DataGridColumnResizer = React.memo(
  DataGridColumnResizerImpl,
  (prev, next) =>
    prev.header === next.header &&
    prev.isResizing === next.isResizing &&
    prev.isNextColumnPinned === next.isNextColumnPinned &&
    prev.label === next.label,
) as typeof DataGridColumnResizerImpl;

function DataGridColumnResizerImpl<TData extends RowData, TValue>({
  table,
  header,
  label,
  isResizing,
  isNextColumnPinned,
}: DataGridColumnResizerProps<TData, TValue>) {
  const defaultColumnDef = table.getDefaultColumnDef();
  let minSize = 0;
  let maxSize = 0;
  for (const leafHeader of header.getLeafHeaders()) {
    if (leafHeader.subHeaders.length > 0) continue;
    const { columnDef } = leafHeader.column;
    minSize += columnDef.minSize ?? defaultColumnDef.minSize ?? 0;
    maxSize +=
      columnDef.maxSize ?? defaultColumnDef.maxSize ?? Number.POSITIVE_INFINITY;
  }

  const onPointerDown = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [],
  );

  const onResizeStart = React.useCallback(
    (
      event:
        | React.MouseEvent<HTMLDivElement>
        | React.TouchEvent<HTMLDivElement>,
    ) => {
      if (event.type === "mousedown") event.preventDefault();
      if (table.getEditingCell()) {
        const element = activeElement(ownerDocument(event.currentTarget));
        if (element instanceof HTMLElement) element.blur();
        table.stopEditing();
      }
      header.getResizeHandler()(event);
    },
    [header, table],
  );

  const onDoubleClick = React.useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const column = header.column;
      const gridElement =
        event.currentTarget.closest<HTMLElement>('[role="grid"]');
      const fitSize = gridElement
        ? getColumnFitSize({
            gridElement,
            columnId: column.id,
            minSize,
            maxSize,
            wrapperContentSize: getBadgeColumnContentSize(column, table),
          })
        : null;

      if (fitSize === null) {
        column.resetSize();
        return;
      }

      table.setColumnSizing((prev) => ({ ...prev, [column.id]: fitSize }));
    },
    [header.column, table, minSize, maxSize],
  );

  return (
    <Subscribe
      source={table.atoms.columnSizing}
      selector={() => header.getSize()}
    >
      {(size) => (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={`Resize ${label} column`}
          aria-valuenow={size}
          aria-valuemin={minSize}
          aria-valuemax={Number.isFinite(maxSize) ? maxSize : undefined}
          tabIndex={-1}
          className={cn(
            "absolute top-0 h-full w-0.5 cursor-ew-resize touch-none bg-border transition-opacity select-none after:absolute after:inset-y-0 after:content-[''] hover:bg-muted-foreground focus:bg-muted-foreground focus:outline-none",
            isNextColumnPinned
              ? "inset-e-0 after:-inset-s-4 after:inset-e-0"
              : "-inset-e-px after:-inset-x-2",
            isResizing
              ? "z-30 bg-muted-foreground"
              : "z-10 opacity-0 hover:opacity-100",
          )}
          onPointerDown={onPointerDown}
          onMouseDown={onResizeStart}
          onTouchStart={onResizeStart}
          onDoubleClick={onDoubleClick}
        />
      )}
    </Subscribe>
  );
}

function getBadgeColumnContentSize<TData extends RowData, TValue>(
  column: Column<DataGridFeatures, TData, TValue>,
  table: Table<DataGridFeatures, TData>,
): number {
  const meta = column.columnDef.meta;
  if (meta?.variant !== "multi-select" && meta?.variant !== "file") {
    return 0;
  }

  const labelByValue = new Map(
    meta.variant === "multi-select"
      ? meta.options.map((option) => [option.value, option.label])
      : [],
  );

  let contentSize = 0;
  for (const row of table.getRowModel().rows) {
    const value = row.getValue(column.id);
    if (!Array.isArray(value)) continue;

    const rowContentSize =
      meta.variant === "multi-select"
        ? getBadgeListWidth({
            items: value
              .filter((item): item is string => typeof item === "string")
              .map((item) => labelByValue.get(item) ?? item)
              .filter(Boolean),
            getLabel: (label) => label,
          })
        : getBadgeListWidth({
            items: value.filter(getIsFileCellData),
            getLabel: (file) => file.name,
            cacheKeyPrefix: "file",
            iconSize: 12,
            maxWidth: 100,
          });
    contentSize = Math.max(contentSize, rowContentSize);
  }

  return contentSize;
}

function getIsNextColumnPinned<TData extends RowData, TValue>(
  header: Header<DataGridFeatures, TData, TValue>,
) {
  return !!header.headerGroup?.headers[header.index + 1]?.column.getIsPinned();
}
