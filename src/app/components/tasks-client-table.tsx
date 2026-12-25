"use client";

import type { Task } from "@/db/schema";
import type { Direction, FilterMode } from "@/lib/flag";

import { useDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";

import { tasksTableConfig } from "../lib/validations";
import { tasksTableColumns } from "./tasks-table-columns";
import { TasksTableView } from "./tasks-table-view";

interface TasksClientTableProps {
  data: Task[];
  dir: Direction;
  filterMode: FilterMode;
}

export function TasksClientTable({ data, ...props }: TasksClientTableProps) {
  const queryState = useDataTableUrlState(tasksTableConfig);

  const { table } = useDataTable({
    mode: "client",
    queryState,
    columns: tasksTableColumns,
    data,
    facets: true,
    initialState: { columnPinning: { start: ["select"], end: ["actions"] } },
    getRowId: (row) => row.id,
    enableRowRangeSelection: true,
  });

  return <TasksTableView table={table} {...props} />;
}
