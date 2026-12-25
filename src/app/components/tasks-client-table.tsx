"use client";

import * as React from "react";

import type { Task } from "@/db/schema";
import type { InferDataTableQuery } from "@/lib/data-table-config";
import type { Direction, FilterMode } from "@/lib/flag";

import { matchesFilter } from "@/lib/data-table-filters";
import { useDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";

import { tasksTableConfig } from "../lib/validations";
import { tasksTableColumns } from "./tasks-table-columns";
import { TasksTableView } from "./tasks-table-view";

interface TasksClientTableProps {
  data: Task[];
  estimatedHours?: [number, number];
  dir: Direction;
  filterMode: FilterMode;
}

export function TasksClientTable({
  data,
  estimatedHours,
  ...props
}: TasksClientTableProps) {
  const queryState = useDataTableUrlState(tasksTableConfig);
  const { query } = queryState;
  const facets = React.useMemo(
    () => ({
      status: getCounts(data, "status", query),
      priority: getCounts(data, "priority", query),
      estimatedHours,
    }),
    [data, query, estimatedHours],
  );

  const { table } = useDataTable({
    mode: "client",
    queryState,
    columns: tasksTableColumns,
    data,
    facets,
    initialState: { columnPinning: { start: ["select"], end: ["actions"] } },
    getRowId: (row) => row.id,
    enableRowRangeSelection: true,
  });

  return <TasksTableView table={table} {...props} />;
}

function getCounts(
  data: Task[],
  columnId: "status" | "priority",
  { filters, joinOperator }: InferDataTableQuery<typeof tasksTableConfig>,
) {
  const otherFilters = filters.filter((filter) => filter.id !== columnId);
  const counts: Record<string, number> = {};

  for (const task of data) {
    const matches = otherFilters.map((filter) =>
      matchesFilter(task[filter.id], filter),
    );
    const isCounted =
      joinOperator === "or" && matches.length > 0
        ? matches.includes(true)
        : !matches.includes(false);
    if (isCounted) counts[task[columnId]] = (counts[task[columnId]] ?? 0) + 1;
  }

  return counts;
}
