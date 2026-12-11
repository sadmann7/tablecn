"use client";

import { contains } from "@base-ui/utils/shadowDom";
import {
  type Cell,
  type Column,
  type ColumnPinningPosition,
  FlexRender,
  type Header,
  type ReactTable,
  type Row,
  type RowData,
  Subscribe,
  type TableState,
} from "@tanstack/react-table";
import { cn } from "cn";
import * as React from "react";

import type { DataTableFeatures } from "@/lib/data-table-features";

import {
  getAriaSort,
  getColumnPinningStyle,
  getColumnSizingStyle,
  getDataTableErrorMessage,
  getResultStatusText,
  getVisibleSelectedRows,
  stringifyFilterValue,
} from "@/lib/data-table-utils";
import { DataTablePagination } from "@/registry/bases/aria/components/data-table/data-table-pagination";
import { Button } from "@/registry/bases/aria/ui/button";
import { useDirection } from "@/registry/bases/aria/ui/direction";
import { Skeleton } from "@/registry/bases/aria/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/registry/bases/aria/ui/table";

const RESULT_STATUS_DELAY_MS = 500;

interface DataTableProps<
  TData extends RowData,
> extends React.ComponentProps<"div"> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
  actionBar?: React.ReactNode;
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  stickyHeader?: boolean;
}

export function DataTable<TData extends RowData>({
  table,
  actionBar,
  onEscapeKeyDown,
  stickyHeader = false,
  children,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: DataTableProps<TData>) {
  const dir = useDirection();
  const frameRef = React.useRef<HTMLDivElement>(null);
  const status = table.options.status ?? "idle";
  const onRetry = table.options.onRetry;
  const errorMessage =
    status === "error" ? getDataTableErrorMessage(table.options.error) : "";
  const [noticeMessage, setNoticeMessage] = React.useState<string | null>(null);
  if (status === "error" && noticeMessage !== errorMessage) {
    setNoticeMessage(errorMessage);
  } else if (status === "idle" && noticeMessage !== null) {
    setNoticeMessage(null);
  }

  function onRetryClick() {
    onRetry?.();
    frameRef.current?.focus();
  }

  function onTableKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const nativeEvent = event.nativeEvent;
    if (event.key !== "Escape" || nativeEvent.defaultPrevented) return;
    if (
      !(event.target instanceof Element) ||
      !contains(event.currentTarget, event.target)
    ) {
      return;
    }

    const selectedRowIds = getVisibleSelectedRows(table).map((row) => row.id);
    if (selectedRowIds.length === 0) return;

    onEscapeKeyDown?.(nativeEvent);
    if (nativeEvent.defaultPrevented) return;

    event.preventDefault();
    table.setRowSelection((prev) => {
      const next = { ...prev };
      for (const rowId of selectedRowIds) delete next[rowId];
      return next;
    });
  }

  return (
    <div
      data-slot="data-table"
      dir={dir}
      className={cn("flex w-full flex-col gap-2.5 overflow-auto", className)}
      {...props}
    >
      {children}
      {noticeMessage !== null ? (
        <DataTableErrorNotice
          message={noticeMessage}
          isRetrying={status !== "error"}
          onRetry={onRetry ? onRetryClick : undefined}
        />
      ) : null}
      <div
        ref={frameRef}
        data-slot="data-table-frame"
        tabIndex={-1}
        className={cn(
          "relative isolate rounded-md border outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          stickyHeader
            ? "min-h-0 scroll-pt-10 overflow-auto [&:has(thead>tr:nth-child(2))]:scroll-pt-20 [&:has(thead>tr:nth-child(3))]:scroll-pt-30 [&>[data-slot=table-container]]:overflow-visible"
            : "overflow-hidden",
        )}
        onKeyDown={onTableKeyDown}
      >
        {status === "refreshing" ? <DataTableProgress /> : null}
        <DataTableLayout
          table={table}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-busy={status === "loading" || status === "refreshing"}
        >
          <DataTableHeader table={table} stickyHeader={stickyHeader} />
          <DataTableBody table={table} />
        </DataTableLayout>
      </div>
      <DataTableResultStatus table={table} />
      <div role="alert" className="sr-only">
        {errorMessage}
      </div>
      <div className="flex flex-col gap-2.5">
        <DataTablePagination table={table} />
        {actionBar ? (
          <DataTableActionBar table={table} actionBar={actionBar} />
        ) : null}
      </div>
    </div>
  );
}

interface DataTableLayoutProps<TData extends RowData> extends Pick<
  React.ComponentProps<"table">,
  "aria-label" | "aria-labelledby" | "aria-busy"
> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
  children: React.ReactNode;
}

function DataTableLayout<TData extends RowData>({
  table,
  children,
  "aria-busy": ariaBusy,
  ...props
}: DataTableLayoutProps<TData>) {
  return (
    <table.Subscribe selector={selectLayoutState}>
      {() => (
        <Subscribe source={table.atoms.rowSelection}>
          {() => (
            <Table
              className="table-fixed"
              style={getColumnSizingStyle(table)}
              {...props}
              selectionMode={
                "select" in table.getAllLeafColumnsById() ? "multiple" : "none"
              }
              selectedKeys={table
                .getRowModel()
                .rows.filter((row) => row.getIsSelected())
                .map((row) => row.id)}
              disabledKeys={table
                .getRowModel()
                .rows.filter((row) => !row.getCanSelect())
                .map((row) => row.id)}
              disabledBehavior="selection"
              // React Aria's Table drops aria-busy, so the table element sets it.
              render={(tableProps) => (
                <table
                  {...(tableProps as React.ComponentProps<"table">)}
                  aria-busy={ariaBusy}
                />
              )}
              escapeKeyBehavior="none"
              onSelectionChange={(selection) => {
                if (selection === "all") {
                  table.toggleAllPageRowsSelected(true);
                  return;
                }

                const selectedIds = new Set([...selection].map(String));
                // Toggles only the changed rows so TanStack's row selection options apply.
                const changedRows = table
                  .getRowModel()
                  .rows.filter(
                    (row) => selectedIds.has(row.id) !== row.getIsSelected(),
                  );
                for (const row of changedRows) {
                  row.toggleSelected(selectedIds.has(row.id));
                }
              }}
            >
              {children}
            </Table>
          )}
        </Subscribe>
      )}
    </table.Subscribe>
  );
}

interface DataTableHeaderProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
  stickyHeader: boolean;
}

function DataTableHeader<TData extends RowData>({
  table,
  stickyHeader,
}: DataTableHeaderProps<TData>) {
  return (
    <table.Subscribe selector={selectHeaderState}>
      {() => {
        // Rows render leaf cells only, so render only the bottom (leaf) header row.
        const headerGroups = table.getHeaderGroups();
        const headers = headerGroups[headerGroups.length - 1]?.headers ?? [];
        // The first data column names the row, display columns like select do not.
        const rowHeaderId = (
          headers.find((header) => header.column.accessorFn) ?? headers[0]
        )?.id;

        return (
          <TableHeader
            className={cn(
              "group/row transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50",
              stickyHeader &&
                "sticky top-0 z-30 bg-background hover:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))] has-aria-expanded:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))] [&_th]:shadow-[inset_0_-1px_0_var(--border)] [&_tr]:border-b-0",
            )}
          >
            {headers.map((header) => (
              <DataTableHeadCell
                key={header.id}
                header={header}
                pinned={header.column.getIsPinned()}
                isRowHeader={header.id === rowHeaderId}
              />
            ))}
          </TableHeader>
        );
      }}
    </table.Subscribe>
  );
}

interface DataTableHeadCellProps<TData extends RowData> {
  header: Header<DataTableFeatures, TData>;
  pinned: ColumnPinningPosition;
  isRowHeader: boolean;
}

function DataTableHeadCell<TData extends RowData>({
  header,
  pinned,
  isRowHeader,
}: DataTableHeadCellProps<TData>) {
  return (
    <Subscribe
      source={header.column.table.atoms.sorting}
      selector={(sorting) => getAriaSort(sorting, header.column.id)}
    >
      {(ariaSort) => (
        <TableHead
          id={header.id}
          isRowHeader={isRowHeader}
          className={getCellClassName(pinned)}
          style={getColumnPinningStyle(header.column, pinned)}
          // React Aria's Column drops aria-sort unless it owns sorting; it renders a th when not virtualized.
          render={(props) => (
            <th
              {...(props as React.ComponentProps<"th">)}
              aria-sort={ariaSort}
            />
          )}
        >
          {header.isPlaceholder ? null : <FlexRender header={header} />}
        </TableHead>
      )}
    </Subscribe>
  );
}

function getCellClassName(pinned: ColumnPinningPosition) {
  return pinned
    ? "overflow-hidden bg-background transition-colors group-hover/row:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))] group-has-aria-expanded/row:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))] group-data-selected/row:bg-muted"
    : "overflow-hidden";
}

interface DataTableBodyProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
}

function DataTableBody<TData extends RowData>({
  table,
}: DataTableBodyProps<TData>) {
  const status = table.options.status ?? "idle";
  const rows = status === "loading" ? [] : table.getRowModel().rows;
  const leafColumns = table.getAllLeafColumns();

  return (
    <TableBody
      className={cn(
        "transition-opacity",
        (status === "refreshing" || status === "error") && "opacity-60",
      )}
      renderEmptyState={() => {
        if (status === "loading") {
          return <DataTableSkeletonRows table={table} />;
        }
        return status === "error" ? "No rows loaded." : "No results.";
      }}
    >
      {rows.map((row) => (
        <DataTableRow key={row.id} row={row} leafColumns={leafColumns} />
      ))}
    </TableBody>
  );
}

interface DataTableResultStatusProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
}

function DataTableResultStatus<TData extends RowData>({
  table,
}: DataTableResultStatusProps<TData>) {
  return (
    <table.Subscribe
      selector={(state) =>
        getResultStatusText(table, state.pagination.pageIndex)
      }
    >
      {(text) => (
        <DataTableResultStatusText
          text={text}
          isSettled={(table.options.status ?? "idle") === "idle"}
        />
      )}
    </table.Subscribe>
  );
}

interface DataTableResultStatusTextProps {
  text: string;
  isSettled: boolean;
}

interface ResultStatus {
  text: string;
  isSpoken: boolean;
}

function DataTableResultStatusText({
  text,
  isSettled,
}: DataTableResultStatusTextProps) {
  const [status, setStatus] = React.useState<ResultStatus | null>(
    isSettled ? { text, isSpoken: true } : null,
  );

  React.useEffect(() => {
    if (!isSettled) return;
    const timer = setTimeout(
      () =>
        setStatus((previous) => {
          if (previous === null) return { text, isSpoken: false };
          return previous.text === text ? previous : { text, isSpoken: true };
        }),
      RESULT_STATUS_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [text, isSettled]);

  return (
    <div role="status" className="sr-only">
      {status?.isSpoken ? status.text : ""}
    </div>
  );
}

interface DataTableErrorNoticeProps {
  message: string;
  isRetrying: boolean;
  onRetry: (() => void) | undefined;
}

function DataTableErrorNotice({
  message,
  isRetrying,
  onRetry,
}: DataTableErrorNoticeProps) {
  return (
    <div
      data-slot="data-table-error"
      className="flex items-center justify-between gap-2 rounded-md border border-destructive/50 px-3 py-2 text-sm text-destructive"
    >
      <p aria-hidden="true">{message}</p>
      {onRetry ? (
        <Button
          variant="outline"
          size="sm"
          isDisabled={isRetrying}
          onPress={onRetry}
        >
          Retry
        </Button>
      ) : null}
    </div>
  );
}

function DataTableProgress() {
  return (
    <div
      aria-hidden="true"
      data-slot="data-table-progress"
      className="pointer-events-none sticky top-0 left-0 z-40 -mb-0.5 h-0.5 animate-pulse bg-primary"
    />
  );
}

interface DataTableSkeletonRowsProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
}

function DataTableSkeletonRows<TData extends RowData>({
  table,
}: DataTableSkeletonRowsProps<TData>) {
  return (
    <table.Subscribe selector={selectSkeletonState}>
      {({ pageSize }) => (
        <div aria-hidden="true" className="flex flex-col gap-4 py-2">
          {Array.from({ length: pageSize }, (_, rowIndex) => (
            <Skeleton key={rowIndex} className="h-5 w-full" />
          ))}
        </div>
      )}
    </table.Subscribe>
  );
}

interface DataTableActionBarProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
  actionBar: React.ReactNode;
}

function DataTableActionBar<TData extends RowData>({
  table,
  actionBar,
}: DataTableActionBarProps<TData>) {
  return (
    <table.Subscribe selector={() => getVisibleSelectedRows(table).length > 0}>
      {(hasVisibleSelectedRows) => (hasVisibleSelectedRows ? actionBar : null)}
    </table.Subscribe>
  );
}

interface DataTableRowProps<TData extends RowData> {
  row: Row<DataTableFeatures, TData>;
  leafColumns: Column<DataTableFeatures, TData>[];
}

const DataTableRow = React.memo(DataTableRowImpl) as typeof DataTableRowImpl;

function DataTableRowImpl<TData extends RowData>({
  row,
  leafColumns: _leafColumns,
}: DataTableRowProps<TData>) {
  // Re-renders on `leafColumns` changes; React Compiler would otherwise skip the unused prop.
  "use no memo";
  return (
    <Subscribe
      source={row.table.store}
      selector={(state) => ({
        columnOrder: state.columnOrder,
        columnPinning: state.columnPinning,
        columnVisibility: state.columnVisibility,
      })}
    >
      {() => (
        <TableRow
          id={row.id}
          textValue={getRowTextValue(row)}
          className="group/row"
        >
          {row.getVisibleCells().map((cell) => (
            <DataTableCell
              key={cell.id}
              cell={cell}
              pinned={cell.column.getIsPinned()}
            />
          ))}
        </TableRow>
      )}
    </Subscribe>
  );
}

interface DataTableCellProps<TData extends RowData> {
  cell: Cell<DataTableFeatures, TData>;
  pinned: ColumnPinningPosition;
}

const DataTableCell = React.memo(DataTableCellImpl) as typeof DataTableCellImpl;

function DataTableCellImpl<TData extends RowData>({
  cell,
  pinned,
}: DataTableCellProps<TData>) {
  return (
    <TableCell
      className={getCellClassName(pinned)}
      style={getColumnPinningStyle(cell.column, pinned)}
    >
      <FlexRender cell={cell} />
    </TableCell>
  );
}

function selectLayoutState(state: TableState<DataTableFeatures>) {
  return {
    columnOrder: state.columnOrder,
    columnPinning: state.columnPinning,
    columnSizing: state.columnSizing,
    columnVisibility: state.columnVisibility,
  };
}

function selectSkeletonState(state: TableState<DataTableFeatures>) {
  return {
    columnOrder: state.columnOrder,
    columnVisibility: state.columnVisibility,
    pageSize: state.pagination.pageSize,
  };
}

function selectHeaderState(state: TableState<DataTableFeatures>) {
  return {
    columnOrder: state.columnOrder,
    columnPinning: state.columnPinning,
    columnVisibility: state.columnVisibility,
  };
}

// React Aria's row typeahead needs text, and cells render through FlexRender.
function getRowTextValue<TData extends RowData>(
  row: Row<DataTableFeatures, TData>,
) {
  const cells = row.getVisibleCells();
  // Same cell the header marks as row header.
  const rowHeaderCell =
    cells.find((cell) => cell.column.accessorFn) ?? cells[0];
  return stringifyFilterValue(rowHeaderCell?.getValue());
}
