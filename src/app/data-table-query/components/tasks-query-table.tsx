"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { fromTanStackQuery } from "@/lib/data-table-tanstack-query";
import { DataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableSortMenu } from "@/registry/bases/radix/components/data-table/data-table-sort-menu";
import { DataTableToolbar } from "@/registry/bases/radix/components/data-table/data-table-toolbar";
import {
  useControlledDataTable,
  useDataTableQuery,
} from "@/registry/bases/radix/hooks/use-data-table";

import { tasksApiColumns } from "../../components/tasks-api-columns";
import { fetchTasks } from "../../lib/fetch-tasks";
import { tasksTableConfig } from "../../lib/validations";

export function TasksQueryTable() {
  const { query, debouncedQuery, onQueryChange } = useDataTableQuery({
    config: tasksTableConfig,
  });

  const tasksQuery = useQuery({
    queryKey: ["tasks", debouncedQuery],
    queryFn: ({ signal }) => fetchTasks(debouncedQuery, { signal }),
    placeholderData: keepPreviousData,
  });

  const { table } = useControlledDataTable({
    config: tasksTableConfig,
    columns: tasksApiColumns,
    query,
    onQueryChange,
    ...fromTanStackQuery(tasksQuery),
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
