"use client";

import { createColumnHelper, type Row } from "@tanstack/react-table";
import {
  ArrowUpDown,
  CalendarIcon,
  CircleDashed,
  Clock,
  Text,
} from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

import type { DataTableFeatures } from "@/lib/data-table-features";
import type { DataTableRowAction } from "@/lib/data-table-types";
import type { DataMode, Direction, FilterMode } from "@/lib/flag";

import { type Task, tasks } from "@/db/schema";
import { getErrorMessage } from "@/lib/error";
import { formatDate } from "@/lib/format";
import { DataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { getDataTableActionsColumn } from "@/registry/bases/radix/components/data-table/data-table-actions-column";
import { DataTableAdvancedToolbar } from "@/registry/bases/radix/components/data-table/data-table-advanced-toolbar";
import { DataTableColumnHeader } from "@/registry/bases/radix/components/data-table/data-table-column-header";
import { DataTableCommandFilterMenu } from "@/registry/bases/radix/components/data-table/data-table-command-filter-menu";
import { DataTableFilterMenu } from "@/registry/bases/radix/components/data-table/data-table-filter-menu";
import { getDataTableSelectColumn } from "@/registry/bases/radix/components/data-table/data-table-select-column";
import { DataTableSortMenu } from "@/registry/bases/radix/components/data-table/data-table-sort-menu";
import { DataTableToolbar } from "@/registry/bases/radix/components/data-table/data-table-toolbar";
import { useDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";
import { Badge } from "@/registry/bases/radix/ui/badge";
import { DirectionProvider } from "@/registry/bases/radix/ui/direction";
import {
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/registry/bases/radix/ui/dropdown-menu";

import type {
  getEstimatedHoursRange,
  getTaskPriorityCounts,
  getTasks,
  getTaskStatusCounts,
} from "../lib/queries";

import { updateTask } from "../lib/actions";
import { getPriorityIcon, getStatusIcon } from "../lib/utils";
import { tasksTableConfig } from "../lib/validations";
import { DeleteTasksDialog } from "./delete-tasks-dialog";
import { TasksTableActionBar } from "./tasks-table-action-bar";
import { UpdateTaskSheet } from "./update-task-sheet";

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

type FacetCounts = [
  Awaited<ReturnType<typeof getTaskStatusCounts>>,
  Awaited<ReturnType<typeof getTaskPriorityCounts>>,
];

interface TasksResult extends Partial<Awaited<ReturnType<typeof getTasks>>> {
  error?: string;
}

interface TasksTableProps {
  dataMode: DataMode;
  dir: Direction;
  filterMode: FilterMode;
  promises: Promise<
    [TasksResult, Awaited<ReturnType<typeof getEstimatedHoursRange>>]
  >;
  countsPromise: Promise<FacetCounts> | null;
}

export function TasksTable({
  dataMode,
  dir,
  filterMode,
  promises,
  countsPromise,
}: TasksTableProps) {
  const enableAdvancedFilter = filterMode !== "plain";

  const [{ data, rowCount, error }, estimatedHoursRange] = React.use(promises);
  const [counts, setCounts] = React.useState<FacetCounts>([null, null]);
  const [statusCounts, priorityCounts] = counts;

  React.useEffect(() => {
    if (!countsPromise) return;

    let isCurrent = true;
    void countsPromise.then(
      (nextCounts) => {
        if (isCurrent) setCounts(nextCounts);
      },
      () => {
        if (isCurrent) setCounts([null, null]);
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [countsPromise]);

  const [rowAction, setRowAction] =
    React.useState<DataTableRowAction<Task> | null>(null);

  const countsKey = JSON.stringify([
    statusCounts,
    priorityCounts,
    estimatedHoursRange,
  ]);

  const columns = React.useMemo(
    () =>
      columnHelper.columns([
        getDataTableSelectColumn<Task>(),
        columnHelper.accessor("code", {
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ cell }) => <div>{cell.getValue()}</div>,
          meta: { label: "Task" },
          enableHiding: false,
          enableSorting: false,
        }),
        columnHelper.accessor("title", {
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ row, cell }) => {
            const label = tasks.label.enumValues.find(
              (option) => option === row.original.label,
            );

            return (
              <div className="flex items-center gap-2">
                {label && <Badge variant="outline">{label}</Badge>}
                <span className="min-w-0 truncate font-medium">
                  {cell.getValue()}
                </span>
              </div>
            );
          },
          meta: {
            label: "Title",
            placeholder: "Search titles...",
            icon: Text,
          },
          size: 500,
        }),
        columnHelper.accessor("status", {
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ cell }) => {
            const status = tasks.status.enumValues.find(
              (status) => status === cell.getValue(),
            );

            if (!status) return null;

            const Icon = getStatusIcon(status);

            return (
              <Badge variant="outline" className="py-1 [&>svg]:size-3.5">
                <Icon />
                <span className="capitalize">{status}</span>
              </Badge>
            );
          },
          meta: {
            label: "Status",
            options: tasks.status.enumValues.map((status) => ({
              label: status.charAt(0).toUpperCase() + status.slice(1),
              value: status,
              count: statusCounts?.[status],
              icon: getStatusIcon(status),
            })),
            icon: CircleDashed,
          },
        }),
        columnHelper.accessor("priority", {
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ cell }) => {
            const priority = tasks.priority.enumValues.find(
              (priority) => priority === cell.getValue(),
            );

            if (!priority) return null;

            const Icon = getPriorityIcon(priority);

            return (
              <Badge variant="outline" className="py-1 [&>svg]:size-3.5">
                <Icon />
                <span className="capitalize">{priority}</span>
              </Badge>
            );
          },
          meta: {
            label: "Priority",
            options: tasks.priority.enumValues.map((priority) => ({
              label: priority.charAt(0).toUpperCase() + priority.slice(1),
              value: priority,
              count: priorityCounts?.[priority],
              icon: getPriorityIcon(priority),
            })),
            icon: ArrowUpDown,
          },
        }),
        columnHelper.accessor("estimatedHours", {
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ cell }) => (
            <div className="w-20 text-right">{cell.getValue()}</div>
          ),
          meta: {
            label: "Est. Hours",
            min: estimatedHoursRange.min,
            max: estimatedHoursRange.max,
            unit: "hr",
            icon: Clock,
          },
        }),
        columnHelper.accessor("createdAt", {
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ cell }) => formatDate(cell.getValue()),
          meta: {
            label: "Created At",
            icon: CalendarIcon,
          },
        }),
        getDataTableActionsColumn<Task>({
          actions: ({ row }) => (
            <TaskActions row={row} setRowAction={setRowAction} />
          ),
          getAriaLabel: (row) => `Open actions for ${row.original.code}`,
        }),
      ]),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `countsKey` rebuilds the columns only when the counts change by value
    [countsKey],
  );

  const isClientMode = dataMode === "client";
  const { query, onQueryChange, isPending } = useDataTableUrlState(
    tasksTableConfig,
    { shallow: isClientMode },
  );

  const { table } = useDataTable({
    config: tasksTableConfig,
    query,
    onQueryChange,
    ...(isClientMode
      ? { mode: "client" }
      : { rowCount, isFetching: isPending }),
    data,
    error,
    columns,
    initialState: {
      columnPinning: { start: ["select"], end: ["actions"] },
    },
    getRowId: (originalRow) => originalRow.id,
    enableRowRangeSelection: true,
  });

  if (dataMode === "client") {
    const clientCounts: FacetCounts = [
      getOptionCounts(
        tasks.status.enumValues,
        table.getColumn("status")?.getFacetedUniqueValues(),
      ),
      getOptionCounts(
        tasks.priority.enumValues,
        table.getColumn("priority")?.getFacetedUniqueValues(),
      ),
    ];
    if (JSON.stringify(clientCounts) !== JSON.stringify(counts)) {
      setCounts(clientCounts);
    }
  }

  return (
    <DirectionProvider dir={dir}>
      <DataTable
        aria-label="Tasks"
        table={table}
        actionBar={<TasksTableActionBar table={table} />}
        stickyHeader
        className="max-h-[calc(100svh-9rem)]"
      >
        {enableAdvancedFilter ? (
          <DataTableAdvancedToolbar table={table}>
            <DataTableSortMenu table={table} align="start" />
            {filterMode === "advanced" ? (
              <DataTableFilterMenu table={table} align="start" />
            ) : (
              <DataTableCommandFilterMenu table={table} align="start" />
            )}
          </DataTableAdvancedToolbar>
        ) : (
          <DataTableToolbar table={table}>
            <DataTableSortMenu table={table} align="end" />
          </DataTableToolbar>
        )}
      </DataTable>
      <UpdateTaskSheet
        open={rowAction?.variant === "update"}
        onOpenChange={() => setRowAction(null)}
        task={rowAction?.row.original ?? null}
      />
      <DeleteTasksDialog
        open={rowAction?.variant === "delete"}
        onOpenChange={() => setRowAction(null)}
        tasks={rowAction ? [rowAction.row.original] : []}
        showTrigger={false}
        onSuccess={() => rowAction?.row.toggleSelected(false)}
      />
    </DirectionProvider>
  );
}

function getOptionCounts<TValue extends string>(
  values: readonly TValue[],
  facetedValues: Map<unknown, number> | undefined,
) {
  return Object.fromEntries(
    values.map((value) => [value, facetedValues?.get(value) ?? 0]),
  ) as Record<TValue, number>;
}

interface TaskActionsProps {
  row: Row<DataTableFeatures, Task>;
  setRowAction: React.Dispatch<
    React.SetStateAction<DataTableRowAction<Task> | null>
  >;
}

function TaskActions({ row, setRowAction }: TaskActionsProps) {
  const [isUpdatePending, startUpdateTransition] = React.useTransition();

  return (
    <>
      <DropdownMenuItem
        onSelect={() => setRowAction({ row, variant: "update" })}
      >
        Edit
      </DropdownMenuItem>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>Labels</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuRadioGroup
            value={row.original.label}
            onValueChange={(value) => {
              startUpdateTransition(() => {
                toast.promise(
                  updateTask({
                    id: row.original.id,
                    label: value as Task["label"],
                  }),
                  {
                    loading: "Updating...",
                    success: "Label updated",
                    error: (err) => getErrorMessage(err),
                  },
                );
              });
            }}
          >
            {tasks.label.enumValues.map((label) => (
              <DropdownMenuRadioItem
                key={label}
                value={label}
                className="capitalize"
                disabled={isUpdatePending}
              >
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onSelect={() => setRowAction({ row, variant: "delete" })}
      >
        Delete
      </DropdownMenuItem>
    </>
  );
}
