"use client";

import * as React from "react";

import type { Task } from "@/db/schema";
import type { Direction, FilterMode } from "@/lib/flag";

import { matchesFilter } from "@/lib/data-table-filters";
import { useDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";

import type { getTaskFacets } from "../lib/queries";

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
  const { filters, joinOperator } = queryState.query;
  const facets = React.useMemo(
    () => ({
      status: getCounts(data, "status", { filters, joinOperator }),
      priority: getCounts(data, "priority", { filters, joinOperator }),
      estimatedHours,
    }),
    [data, filters, joinOperator, estimatedHours],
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
  { filters, joinOperator }: Parameters<typeof getTaskFacets>[0],
) {
  const otherFilters = filters.filter((filter) => filter.id !== columnId);
  const counts: Record<string, number> = {};

  for (const task of data) {
    const value = task[columnId];
    const matches = (filter: (typeof otherFilters)[number]) =>
      matchesFilter(task[filter.id], filter);
    const isCounted =
      joinOperator === "or" && otherFilters.length > 0
        ? otherFilters.some(matches)
        : otherFilters.every(matches);
    if (isCounted) counts[value] = (counts[value] ?? 0) + 1;
  }

  return counts;
}
