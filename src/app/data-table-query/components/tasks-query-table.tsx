"use client";

import { useQuery } from "@tanstack/react-query";

import { DataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableSortMenu } from "@/registry/bases/radix/components/data-table/data-table-sort-menu";
import { DataTableToolbar } from "@/registry/bases/radix/components/data-table/data-table-toolbar";
import { useDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";

import { tasksApiColumns } from "../../components/tasks-api-columns";
import { fetchTasks } from "../../lib/fetch-tasks";
import { tasksTableConfig } from "../../lib/validations";

export function TasksQueryTable() {
  const state = useDataTableUrlState(tasksTableConfig);
  const tasks = useQuery({
    queryKey: ["tasks", state.query],
    queryFn: ({ signal }) => fetchTasks(state.query, { signal }),
    retry: 1,
  });

  const { table } = useDataTable({
    state,
    columns: tasksApiColumns,
    data: tasks.data?.rows,
    rowCount: tasks.data?.rowCount,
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
