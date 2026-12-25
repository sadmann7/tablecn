"use client";

import type { Direction, FilterMode } from "@/lib/flag";

import { useDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";

import type { getTaskFacets, getTasks } from "../lib/queries";

import { tasksTableConfig } from "../lib/validations";
import { tasksTableColumns } from "./tasks-table-columns";
import { TasksTableView } from "./tasks-table-view";

interface TasksTableProps extends Partial<
  Awaited<ReturnType<typeof getTasks>>
> {
  error?: string;
  facets?: Awaited<ReturnType<typeof getTaskFacets>>;
  dir: Direction;
  filterMode: FilterMode;
}

export function TasksTable({
  data,
  rowCount,
  error,
  facets,
  ...props
}: TasksTableProps) {
  const queryState = useDataTableUrlState(tasksTableConfig, { shallow: false });

  const { table } = useDataTable({
    queryState,
    columns: tasksTableColumns,
    data,
    rowCount,
    error,
    facets,
    isFetching: queryState.isPending,
    initialState: { columnPinning: { start: ["select"], end: ["actions"] } },
    getRowId: (row) => row.id,
    enableRowRangeSelection: true,
  });

  return <TasksTableView table={table} {...props} />;
}
