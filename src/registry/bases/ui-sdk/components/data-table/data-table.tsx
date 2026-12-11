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
} from "@/lib/data-table-utils";
import { DataTablePagination } from "@/registry/bases/ui-sdk/components/data-table/data-table-pagination";
import { Button } from "@/registry/bases/ui-sdk/ui/button";
import { useDirection } from "@/registry/bases/ui-sdk/ui/direction";
import { Skeleton } from "@/registry/bases/ui-sdk/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/registry/bases/ui-sdk/ui/table";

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
  ...props
}: DataTableLayoutProps<TData>) {
  return (
    <table.Subscribe selector={selectLayoutState}>
      {() => (
        <Table
          className="table-fixed"
          style={getColumnSizingStyle(table)}
          {...props}
        >
          {children}
        </Table>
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
      {() => (
        <TableHeader
          className={cn(
            stickyHeader &&
              "sticky top-0 z-30 bg-background [&_th]:shadow-[inset_0_-1px_0_var(--border)] [&_tr]:border-b-0",
          )}
        >
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id} className="group/row">
              {headerGroup.headers.map((header) => (
                <DataTableHeadCell
                  key={header.id}
                  header={header}
                  pinned={header.column.getIsPinned()}
                />
              ))}
            </TableRow>
          ))}
        </TableHeader>
      )}
    </table.Subscribe>
  );
}

interface DataTableHeadCellProps<TData extends RowData> {
  header: Header<DataTableFeatures, TData>;
  pinned: ColumnPinningPosition;
}

function DataTableHeadCell<TData extends RowData>({
  header,
  pinned,
}: DataTableHeadCellProps<TData>) {
  return (
    <Subscribe
      source={header.column.table.atoms.sorting}
      selector={(sorting) => getAriaSort(sorting, header.column.id)}
    >
      {(ariaSort) => (
        <TableHead
          aria-sort={ariaSort}
          colSpan={header.colSpan}
          className={getCellClassName(pinned)}
          style={getColumnPinningStyle(header.column, pinned)}
        >
          {header.isPlaceholder ? null : <FlexRender header={header} />}
        </TableHead>
      )}
    </Subscribe>
  );
}

function getCellClassName(pinned: ColumnPinningPosition) {
  return pinned
    ? "overflow-hidden bg-background transition-colors group-hover/row:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))] group-has-aria-expanded/row:bg-[color-mix(in_srgb,var(--muted)_50%,var(--background))] group-data-[state=selected]/row:bg-muted"
    : "overflow-hidden";
}

interface DataTableBodyProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
}

function DataTableBody<TData extends RowData>({
  table,
}: DataTableBodyProps<TData>) {
  const rows = table.getRowModel().rows;
  const leafColumns = table.getAllLeafColumns();
  const status = table.options.status ?? "idle";

  if (status === "loading") {
    return <DataTableSkeletonBody table={table} />;
  }

  if (!rows.length) {
    return (
      <Subscribe source={table.atoms.columnVisibility}>
        {() => (
          <TableBody>
            <TableRow>
              <TableCell
                colSpan={table.getVisibleLeafColumns().length || 1}
                className="h-24 text-center"
              >
                {status === "error" ? "No rows loaded." : "No results."}
              </TableCell>
            </TableRow>
          </TableBody>
        )}
      </Subscribe>
    );
  }

  return (
    <TableBody
      className={cn(
        "transition-opacity",
        (status === "refreshing" || status === "error") && "opacity-60",
      )}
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
          disabled={isRetrying}
          onClick={onRetry}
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

interface DataTableSkeletonBodyProps<TData extends RowData> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
}

function DataTableSkeletonBody<TData extends RowData>({
  table,
}: DataTableSkeletonBodyProps<TData>) {
  return (
    <table.Subscribe selector={selectSkeletonState}>
      {({ pageSize }) => (
        <TableBody aria-hidden="true">
          {Array.from({ length: pageSize }, (_, rowIndex) => (
            <TableRow key={rowIndex}>
              {table.getVisibleLeafColumns().map((column) => (
                <TableCell key={column.id}>
                  <Skeleton className="h-5 w-full" />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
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
        isSelected: state.rowSelection[row.id] === true,
      })}
    >
      {({ isSelected }) => {
        const cells = row.getVisibleCells();
        const rowHeaderId = (
          cells.find((cell) => cell.column.accessorFn) ?? cells[0]
        )?.id;

        return (
          <TableRow
            data-state={isSelected ? "selected" : undefined}
            className="group/row"
          >
            {cells.map((cell) => (
              <DataTableCell
                key={cell.id}
                cell={cell}
                pinned={cell.column.getIsPinned()}
                isRowHeader={cell.id === rowHeaderId}
              />
            ))}
          </TableRow>
        );
      }}
    </Subscribe>
  );
}

interface DataTableCellProps<TData extends RowData> {
  cell: Cell<DataTableFeatures, TData>;
  pinned: ColumnPinningPosition;
  isRowHeader: boolean;
}

const DataTableCell = React.memo(DataTableCellImpl) as typeof DataTableCellImpl;

function DataTableCellImpl<TData extends RowData>({
  cell,
  pinned,
  isRowHeader,
}: DataTableCellProps<TData>) {
  if (isRowHeader) {
    return (
      <th
        data-slot="table-cell"
        scope="row"
        className={cn(
          "p-2 text-start align-middle font-normal whitespace-nowrap [&:has([role=checkbox])]:pe-0",
          getCellClassName(pinned),
        )}
        style={getColumnPinningStyle(cell.column, pinned)}
      >
        <FlexRender cell={cell} />
      </th>
    );
  }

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
