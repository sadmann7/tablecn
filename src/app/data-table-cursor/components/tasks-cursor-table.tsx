"use client";

import { useInfiniteQuery } from "@tanstack/react-query";

import type { DataTableColumnConfigs } from "@/lib/data-table-types";

import { type Task } from "@/db/schema";
import { createDataTableConfig } from "@/lib/data-table-config";
import { fromTanStackInfiniteQuery } from "@/lib/data-table-tanstack-query";
import { DataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableToolbar } from "@/registry/bases/radix/components/data-table/data-table-toolbar";
import {
  useControlledDataTable,
  useDataTableQuery,
} from "@/registry/bases/radix/hooks/use-data-table";

import { tasksApiColumns } from "../../components/tasks-api-columns";
import { fetchTasksAfter } from "../../lib/fetch-tasks";

const MAX_PAGES = 20;

const tasksCursorTableConfig = createDataTableConfig({
  columns: {
    title: { variant: "text", enableSorting: false },
    status: { variant: "select", enableSorting: false },
    priority: { variant: "select", enableSorting: false },
    estimatedHours: { variant: "number", enableSorting: false },
    createdAt: { variant: "date" },
  } satisfies DataTableColumnConfigs<Task>,
  defaultSorting: [{ id: "createdAt", desc: true }],
  enableGlobalFilter: false,
});

export function TasksCursorTable() {
  const { query, debouncedQuery, onQueryChange } = useDataTableQuery({
    config: tasksCursorTableConfig,
  });

  const tasksQuery = useInfiniteQuery({
    queryKey: ["tasks", "cursor", { ...debouncedQuery, page: 1 }],
    queryFn: ({ pageParam, signal }) =>
      fetchTasksAfter(debouncedQuery, pageParam, { signal }),
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    maxPages: MAX_PAGES,
  });

  const { table } = useControlledDataTable({
    config: tasksCursorTableConfig,
    columns: tasksApiColumns,
    query,
    onQueryChange,
    ...fromTanStackInfiniteQuery(tasksQuery),
    getRowId: (row) => row.id,
  });

  return (
    <DataTable aria-label="Tasks" table={table}>
      <DataTableToolbar table={table} />
    </DataTable>
  );
}
