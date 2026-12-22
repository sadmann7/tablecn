import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import * as React from "react";
import { describe, expect, it } from "vitest";

import type { InferDataTableQuery } from "@/lib/data-table-config";
import type { DataTableFeatures } from "@/lib/data-table-features";

import { tasksTableConfig } from "@/app/lib/validations";
import { useDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";

interface Task {
  id: string;
  title: string;
}

type TasksQuery = InferDataTableQuery<typeof tasksTableConfig>;

describe("useDataTable types", () => {
  it("compiles the working calls and rejects the misuse cases", () => {
    expect(typeof useTypeCases).toBe("function");
  });
});

const columnHelper = createColumnHelper<DataTableFeatures, Task>();
const columns = columnHelper.columns([
  columnHelper.accessor("title", { id: "title" }),
]);
const rows: Task[] = [];

function useTypeCases(isClientMode: boolean, searchParams: URLSearchParams) {
  useDataTable({
    data: rows,
    columns,
    enableGlobalFilter: true,
    pageSizeOptions: [10, 25],
    initialState: {
      pagination: { pageIndex: 0, pageSize: 25 },
      sorting: [{ id: "title", desc: false }],
    },
  });

  const { query, onQueryChange, isPending } =
    useDataTableUrlState(tasksTableConfig);
  const tasks = useQuery({
    queryKey: ["tasks", query],
    queryFn: () => ({ rows, rowCount: 0 }),
    placeholderData: keepPreviousData,
  });
  useDataTable({
    config: tasksTableConfig,
    query,
    onQueryChange,
    columns,
    data: tasks.data?.rows,
    rowCount: tasks.data?.rowCount,
    isFetching: tasks.fetchStatus !== "idle",
    error: tasks.error,
    onRetry: () => void tasks.refetch(),
  });
  const search: string = tasksTableConfig.serialize(query);
  void search;
  void tasksTableConfig.parse(new URLSearchParams(search));
  void tasksTableConfig.defaultQuery.perPage;

  useDataTable({
    config: tasksTableConfig,
    query,
    onQueryChange,
    isFetching: isPending,
    columns,
    data: rows,
    rowCount: 0,
  });

  const [localQuery, setLocalQuery] = React.useState<TasksQuery>(
    tasksTableConfig.defaultQuery,
  );
  useDataTable({
    config: tasksTableConfig,
    query: localQuery,
    onQueryChange: setLocalQuery,
    columns,
    data: rows,
    rowCount: 0,
  });

  useDataTable({
    config: tasksTableConfig,
    query: tasksTableConfig.parse(searchParams),
    onQueryChange: async (next) => tasksTableConfig.serialize(next),
    columns,
    data: rows,
  });

  useDataTable({
    config: tasksTableConfig,
    query,
    onQueryChange,
    mode: "client",
    columns,
    data: rows,
  });

  useDataTable({
    config: tasksTableConfig,
    query,
    onQueryChange,
    ...(isClientMode ? { mode: "client" } : { rowCount: 0 }),
    columns,
    data: rows,
  });

  useDataTable({
    config: tasksTableConfig,
    query,
    onQueryChange,
    columns,
    data: rows,
    // @ts-expect-error `rowCount` is the only count.
    pageCount: 1,
  });
  // @ts-expect-error A table without a query sorts and pages its own rows.
  useDataTable({ data: rows, columns, mode: "client" });
  useDataTable({
    config: tasksTableConfig,
    query,
    onQueryChange,
    columns,
    data: rows,
    // @ts-expect-error URL options belong to useDataTableUrlState.
    shallow: false,
  });
  // @ts-expect-error A query needs its config.
  useDataTable({ query, onQueryChange, columns, data: rows });
  // @ts-expect-error A query needs onQueryChange.
  useDataTable({ config: tasksTableConfig, query, columns, data: rows });
  useDataTable({
    config: tasksTableConfig,
    query,
    onQueryChange,
    columns,
    data: rows,
    // @ts-expect-error The table works out its own status.
    status: tasks.status,
  });
  // @ts-expect-error `data` is required; pass `undefined` until rows arrive.
  useDataTable({ config: tasksTableConfig, query, onQueryChange, columns });
  // @ts-expect-error A client table counts its own rows.
  useDataTable({
    data: rows,
    columns,
    rowCount: 10,
  });
  // @ts-expect-error A client table counts its own rows.
  useDataTable({
    config: tasksTableConfig,
    query,
    onQueryChange,
    mode: "client",
    columns,
    data: rows,
    rowCount: 10,
  });
  // @ts-expect-error The config decides the global filter.
  useDataTable({
    config: tasksTableConfig,
    query,
    onQueryChange,
    columns,
    data: rows,
    enableGlobalFilter: true,
  });
  // @ts-expect-error The config decides the page sizes.
  useDataTable({
    config: tasksTableConfig,
    query,
    onQueryChange,
    columns,
    data: rows,
    pageSizeOptions: [10],
  });
  useDataTable({
    config: tasksTableConfig,
    query,
    onQueryChange,
    columns,
    data: rows,
    initialState: {
      // @ts-expect-error The config decides the default sorting.
      sorting: [{ id: "title", desc: true }],
    },
  });
  useDataTable({
    config: tasksTableConfig,
    // @ts-expect-error The query must match the config.
    query: { ...query, sorting: [{ id: "nope", desc: true }] },
    onQueryChange,
    columns,
    data: rows,
  });

  useDataTableUrlState(
    // @ts-expect-error Configs come from createDataTableConfig.
    { parse: () => tasksTableConfig.defaultQuery },
  );
  // @ts-expect-error The table decides server or client mode.
  useDataTableUrlState(tasksTableConfig, { mode: "client" });
}
