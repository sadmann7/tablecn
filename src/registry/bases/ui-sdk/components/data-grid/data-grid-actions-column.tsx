"use client";

import type {
  CellContext,
  ColumnDef,
  Row,
  RowData,
} from "@tanstack/react-table";

import * as React from "react";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { Button } from "@/registry/bases/ui-sdk/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/registry/bases/ui-sdk/ui/dropdown-menu";
import { IconPlaceholder } from "@/registry/icons/icon-placeholder";

type DataGridActionsContext<TData extends RowData> = Pick<
  CellContext<DataGridFeatures, TData>,
  "row" | "table"
>;

interface GetDataGridActionsColumnOptions<TData extends RowData> extends Omit<
  Partial<ColumnDef<DataGridFeatures, TData>>,
  "id" | "header" | "cell"
> {
  actions: (context: DataGridActionsContext<TData>) => React.ReactNode;
  getAriaLabel?: (row: Row<DataGridFeatures, TData>) => string;
}

export function getDataGridActionsColumn<TData extends RowData>({
  actions,
  getAriaLabel = (row) => `Open actions for row ${row.getDisplayIndex() + 1}`,
  size = 56,
  minSize = size,
  enableHiding = false,
  enableResizing = false,
  enableSorting = false,
  ...props
}: GetDataGridActionsColumnOptions<TData>): ColumnDef<DataGridFeatures, TData> {
  return {
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row, table }) => (
      <DataGridActionsCell
        table={table}
        row={row}
        actions={actions}
        getAriaLabel={getAriaLabel}
      />
    ),
    size,
    minSize,
    enableHiding,
    enableResizing,
    enableSorting,
    ...props,
  };
}

interface DataGridActionsCellProps<
  TData extends RowData,
> extends DataGridActionsContext<TData> {
  actions: (context: DataGridActionsContext<TData>) => React.ReactNode;
  getAriaLabel: (row: Row<DataGridFeatures, TData>) => string;
}

function DataGridActionsCell<TData extends RowData>({
  table,
  row,
  actions,
  getAriaLabel,
}: DataGridActionsCellProps<TData>) {
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const [open, setOpen] = React.useState(false);
  const [popoverContainer, setPopoverContainer] = React.useState<Element>();

  const onOpenChange = React.useCallback((nextOpen: boolean) => {
    if (nextOpen) {
      setPopoverContainer(
        triggerRef.current?.closest('[data-slot="data-grid-wrapper"]') ??
          undefined,
      );
    }
    setOpen(nextOpen);
  }, []);

  return (
    <div className="-mx-3 flex justify-center">
      <DropdownMenu modal={false} open={open} onOpenChange={onOpenChange}>
        <DropdownMenuTrigger
          render={
            <Button
              ref={triggerRef}
              aria-label={getAriaLabel(row)}
              variant="ghost"
              size="icon-sm"
              tabIndex={-1}
              className="size-6 translate-y-[-0.5px] text-muted-foreground transition-none data-open:bg-accent"
            />
          }
        >
          <IconPlaceholder
            lucide="Ellipsis"
            tabler="IconDots"
            hugeicons="MoreHorizontalIcon"
            phosphor="DotsThreeIcon"
            remixicon="RiMoreLine"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          data-grid-popover
          container={popoverContainer}
          align="end"
        >
          {actions({ row, table })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
