"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { DataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableSortMenu } from "@/registry/bases/radix/components/data-table/data-table-sort-menu";
import { DataTableToolbar } from "@/registry/bases/radix/components/data-table/data-table-toolbar";
import { useDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";

import { taskColumns } from "../../components/tasks-table-columns";
import { fetchTaskFacets, fetchTasks } from "../../lib/fetch-tasks";
import { tasksTableConfig } from "../../lib/validations";

export function TasksQueryTable() {
  const queryState = useDataTableUrlState(tasksTableConfig);
  const { query } = queryState;
  const tasks = useQuery({
    queryKey: ["tasks", query],
    queryFn: ({ signal }) => fetchTasks(query, { signal }),
    placeholderData: keepPreviousData,
    retry: 1,
  });
  const facets = useQuery({
    queryKey: ["task-facets", query.filters, query.joinOperator],
    queryFn: ({ signal }) => fetchTaskFacets(query, { signal }),
    placeholderData: keepPreviousData,
  });

  const { table } = useDataTable({
    queryState,
    columns: taskColumns,
    data: tasks.data?.rows,
    rowCount: tasks.data?.rowCount,
    facets: facets.data,
    isFetching: tasks.fetchStatus !== "idle",
    error: tasks.error,
    onRetry: () => void tasks.refetch(),
    getRowId: (row) => row.id,
  });

  return (
    <DataTable aria-label="Tasks" table={table}>
      <DataTableToolbar table={table}>
        <DataTableSortMenu table={table} align="end" />
      </DataTableToolbar>
    </DataTable>
  );
}
