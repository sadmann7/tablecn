"use client";

import { useQuery } from "@tanstack/react-query";

import { DataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableSortMenu } from "@/registry/bases/radix/components/data-table/data-table-sort-menu";
import { DataTableToolbar } from "@/registry/bases/radix/components/data-table/data-table-toolbar";
import {
  useDataTableUrlState,
  useDataTableView,
} from "@/registry/bases/radix/hooks/use-data-table";

import { tasksApiColumns } from "../../components/tasks-api-columns";
import { fetchTasks } from "../../lib/fetch-tasks";
import { tasksTableConfig } from "../../lib/validations";

export function TasksQueryTable() {
  const state = useDataTableUrlState({ config: tasksTableConfig });
  const tasks = useQuery({
    queryKey: ["tasks", state.fetchQuery],
    queryFn: ({ signal }) => fetchTasks(state.fetchQuery, { signal }),
    retry: 1,
  });

  const { table } = useDataTableView({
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
