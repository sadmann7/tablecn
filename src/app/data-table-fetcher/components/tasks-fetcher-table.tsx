"use client";

import { RefreshCw } from "lucide-react";

import { useDataTableFetch } from "@/hooks/use-data-table-fetch";
import { DataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableSortMenu } from "@/registry/bases/radix/components/data-table/data-table-sort-menu";
import { DataTableToolbar } from "@/registry/bases/radix/components/data-table/data-table-toolbar";
import {
  useControlledDataTable,
  useDataTableQuery,
} from "@/registry/bases/radix/hooks/use-data-table";
import { Button } from "@/registry/bases/radix/ui/button";

import { tasksApiColumns } from "../../components/tasks-api-columns";
import { fetchTasks } from "../../lib/fetch-tasks";
import { tasksTableConfig } from "../../lib/validations";

export function TasksFetcherTable() {
  const { query, debouncedQuery, onQueryChange } = useDataTableQuery({
    config: tasksTableConfig,
  });
  const tasks = useDataTableFetch(fetchTasks, { query: debouncedQuery });

  const { table } = useControlledDataTable({
    config: tasksTableConfig,
    columns: tasksApiColumns,
    query,
    onQueryChange,
    ...tasks,
    getRowId: (row) => row.id,
  });
  const isFetching =
    tasks.status === "loading" || tasks.status === "refreshing";

  return (
    <DataTable aria-label="Tasks" table={table}>
      <DataTableToolbar table={table}>
        <DataTableSortMenu table={table} align="end" />
        <Button
          variant="outline"
          size="sm"
          disabled={isFetching}
          onClick={tasks.onRetry}
        >
          <RefreshCw className={isFetching ? "motion-safe:animate-spin" : ""} />
          {isFetching ? "Refreshing..." : "Refresh"}
        </Button>
      </DataTableToolbar>
    </DataTable>
  );
}
