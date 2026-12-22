"use client";

import type { ReactTable, RowData } from "@tanstack/react-table";

import { cn } from "cn";
import * as React from "react";

import type { DataTableFeatures } from "@/lib/data-table-features";

import {
  DEFAULT_PAGE_SIZE_OPTIONS,
  focusDataTableFrame,
  getVisibleSelectedRows,
} from "@/lib/data-table-utils";
import { Button } from "@/registry/bases/aria/ui/button";
import { useDirection } from "@/registry/bases/aria/ui/direction";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/registry/bases/aria/ui/select";
import { IconPlaceholder } from "@/registry/icons/icon-placeholder";

interface DataTablePaginationProps<
  TData extends RowData,
> extends React.ComponentProps<"div"> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
}

export function DataTablePagination<TData extends RowData>({
  table,
  className,
  ...props
}: DataTablePaginationProps<TData>) {
  return (
    <table.Subscribe
      selector={(state) => ({
        pageIndex: state.pagination.pageIndex,
        pageSize: state.pagination.pageSize,
        selectedRowCount: table.getSelectedRowIds().length,
        visibleSelectedRowCount: getVisibleSelectedRows(table).length,
      })}
    >
      {({ pageIndex, pageSize, selectedRowCount, visibleSelectedRowCount }) => (
        <DataTablePaginationContent
          table={table}
          pageIndex={pageIndex}
          pageSize={pageSize}
          selectedRowCount={selectedRowCount}
          visibleSelectedRowCount={visibleSelectedRowCount}
          pageSizeOptions={
            table.options.pageSizeOptions ?? DEFAULT_PAGE_SIZE_OPTIONS
          }
          className={className}
          {...props}
        />
      )}
    </table.Subscribe>
  );
}

interface DataTablePaginationContentProps<
  TData extends RowData,
> extends React.ComponentProps<"div"> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
  pageIndex: number;
  pageSize: number;
  selectedRowCount: number;
  visibleSelectedRowCount: number;
  pageSizeOptions: readonly number[];
}

function DataTablePaginationContent<TData extends RowData>({
  table,
  pageIndex,
  pageSize,
  selectedRowCount,
  visibleSelectedRowCount,
  pageSizeOptions,
  className,
  ...props
}: DataTablePaginationContentProps<TData>) {
  const pageSizeLabelId = React.useId();
  const sizeOptions = pageSizeOptions.includes(pageSize)
    ? pageSizeOptions
    : [...pageSizeOptions, pageSize].sort((a, b) => a - b);
  const knownPageCount = table.getPageCount();
  const pageCount = Math.max(knownPageCount, 1);
  const isLoading = table.options.status === "loading";
  const canPreviousPage = !isLoading && table.getCanPreviousPage();
  const canNextPage =
    !isLoading &&
    table.getCanNextPage() &&
    (knownPageCount >= 0 || table.getRowModel().rows.length > 0);
  const canLastPage = canNextPage && knownPageCount >= 0;
  const dir = useDirection();

  const pagerRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    if (pagerRef.current?.querySelector(":focus:disabled")) {
      focusDataTableFrame(table);
    }
  });

  const hiddenSelectedRowCount = selectedRowCount - visibleSelectedRowCount;
  const selectionStatus = `${selectedRowCount.toLocaleString()} ${
    selectedRowCount === 1 ? "row" : "rows"
  } selected${
    hiddenSelectedRowCount > 0
      ? ` (${hiddenSelectedRowCount.toLocaleString()} not shown)`
      : ""
  }.`;

  return (
    <div
      data-slot="data-table-pagination"
      className={cn(
        "flex w-full flex-col-reverse items-center justify-between gap-4 overflow-auto p-1 sm:flex-row sm:gap-8",
        className,
      )}
      {...props}
    >
      <div
        role="status"
        className="flex-1 text-sm whitespace-nowrap text-muted-foreground"
      >
        {selectionStatus}
      </div>
      <div className="flex flex-col-reverse items-center gap-4 sm:flex-row sm:gap-6 lg:gap-8">
        <div className="flex items-center gap-2">
          <p
            id={pageSizeLabelId}
            className="text-sm font-medium whitespace-nowrap"
          >
            Rows per page
          </p>
          <Select
            isDisabled={isLoading}
            aria-labelledby={pageSizeLabelId}
            value={`${pageSize}`}
            onChange={(value) => {
              if (value == null) return;
              table.setPageSize(Number(value));
            }}
            placeholder={`${pageSize}`}
          >
            <SelectTrigger className="w-18">
              <SelectValue />
            </SelectTrigger>
            <SelectContent placement="top" dir={dir}>
              <SelectGroup>
                {sizeOptions.map((size) => (
                  <SelectItem key={size} id={`${size}`} textValue={`${size}`}>
                    {size}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-center text-sm font-medium">
          Page {pageIndex + 1}
          {knownPageCount >= 0 ? ` of ${pageCount}` : null}
        </div>
        <div ref={pagerRef} className="flex items-center gap-2">
          <Button
            aria-label="Go to first page"
            variant="outline"
            size="icon"
            className="hidden lg:flex"
            onPress={() => table.setPageIndex(0)}
            isDisabled={!canPreviousPage}
          >
            <IconPlaceholder
              lucide="ChevronsLeft"
              tabler="IconChevronsLeft"
              hugeicons="ArrowLeftDoubleIcon"
              phosphor="CaretDoubleLeftIcon"
              remixicon="RiSkipLeftLine"
              className="rtl:rotate-180"
            />
          </Button>
          <Button
            aria-label="Go to previous page"
            variant="outline"
            size="icon"
            onPress={() => table.previousPage()}
            isDisabled={!canPreviousPage}
          >
            <IconPlaceholder
              lucide="ChevronLeft"
              tabler="IconChevronLeft"
              hugeicons="ArrowLeft01Icon"
              phosphor="CaretLeftIcon"
              remixicon="RiArrowLeftSLine"
              className="rtl:rotate-180"
            />
          </Button>
          <Button
            aria-label="Go to next page"
            variant="outline"
            size="icon"
            onPress={() => table.nextPage()}
            isDisabled={!canNextPage}
          >
            <IconPlaceholder
              lucide="ChevronRight"
              tabler="IconChevronRight"
              hugeicons="ArrowRight01Icon"
              phosphor="CaretRightIcon"
              remixicon="RiArrowRightSLine"
              className="rtl:rotate-180"
            />
          </Button>
          <Button
            aria-label="Go to last page"
            variant="outline"
            size="icon"
            className="hidden lg:flex"
            onPress={() => table.setPageIndex(pageCount - 1)}
            isDisabled={!canLastPage}
          >
            <IconPlaceholder
              lucide="ChevronsRight"
              tabler="IconChevronsRight"
              hugeicons="ArrowRightDoubleIcon"
              phosphor="CaretDoubleRightIcon"
              remixicon="RiSkipRightLine"
              className="rtl:rotate-180"
            />
          </Button>
        </div>
      </div>
    </div>
  );
}
