import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  type ColumnDef,
  createColumnHelper,
  type RowData,
} from "@tanstack/react-table";
import * as React from "react";
import { describe, expect, expectTypeOf, it } from "vitest";

import type { Task } from "@/db/schema";
import type { DataTableFeatures } from "@/lib/data-table-features";
import type { DataTableFacets } from "@/lib/data-table-types";

import { tasksTableConfig } from "@/app/lib/validations";
import {
  type AnyDataTableConfig,
  createDataTableConfig,
  type DataTableQueryState,
  getColumnRuleWarnings,
  type InferDataTableFacets,
  type InferDataTableQuery,
} from "@/lib/data-table-config";
import {
  getColumnFilters,
  getSortingCodec,
  sortColumnFiltersByIds,
} from "@/lib/data-table-parsers";
import { useDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";

type TasksQuery = InferDataTableQuery<typeof tasksTableConfig>;
type TasksFacets = InferDataTableFacets<typeof tasksTableConfig>;

describe("useDataTable types", () => {
  it("compiles the working calls and rejects the misuse cases", () => {
    expect(typeof useTypeCases).toBe("function");
    expect(typeof createConfigCases).toBe("function");
    expect(typeof useReadonlyCases).toBe("function");
  });
});

describe("InferDataTableFacets", () => {
  it("follows each column's variant in the config", () => {
    expectTypeOf<TasksFacets>().toEqualTypeOf<{
      title?: never;
      status?: Record<string, number>;
      priority?: Record<string, number>;
      estimatedHours?: [min: number, max: number];
      createdAt?: never;
    }>();
    expectTypeOf<
      InferDataTableFacets<AnyDataTableConfig>
    >().toEqualTypeOf<DataTableFacets>();

    const config = createDataTableConfig<Task>()({
      columns: { status: {}, archived: { variant: "boolean" } },
    });
    expectTypeOf<InferDataTableFacets<typeof config>>().toEqualTypeOf<{
      status?: never;
      archived?: never;
    }>();
  });

  it("checks what a facets function returns", async () => {
    const counts: Record<string, number> = { todo: 1 };
    const range: [number, number] = [0, 24];

    async function getFacets(): Promise<TasksFacets> {
      const [status, estimatedHours] = await Promise.all([
        Promise.resolve(counts),
        Promise.resolve(range),
      ]);
      return { status, estimatedHours };
    }
    async function getMisspelledFacets(): Promise<TasksFacets> {
      const [staus, estimatedHours] = await Promise.all([
        Promise.resolve(counts),
        Promise.resolve(range),
      ]);
      // @ts-expect-error `staus` isn't a column.
      return { staus, estimatedHours };
    }

    expect(await getFacets()).toEqual({
      status: counts,
      estimatedHours: range,
    });
    expect(typeof getMisspelledFacets).toBe("function");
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

  const queryState = useDataTableUrlState(tasksTableConfig);
  const { query, onQueryChange, isPending } = queryState;
  const tasks = useQuery({
    queryKey: ["tasks", query],
    queryFn: () => ({ rows, rowCount: 0 }),
    placeholderData: keepPreviousData,
  });
  useDataTable({
    queryState,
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
    queryState,
    isFetching: isPending,
    columns,
    data: rows,
    rowCount: 0,
  });

  const [localQuery, setLocalQuery] = React.useState<TasksQuery>(
    tasksTableConfig.defaultQuery,
  );
  useDataTable({
    queryState: {
      config: tasksTableConfig,
      query: localQuery,
      onQueryChange: setLocalQuery,
    },
    columns,
    data: rows,
    rowCount: 0,
  });

  useDataTable({
    queryState: {
      config: tasksTableConfig,
      query: tasksTableConfig.parse(searchParams),
      onQueryChange: async (next) => tasksTableConfig.serialize(next),
    },
    columns,
    data: rows,
  });

  useDataTable({
    queryState,
    mode: "client",
    columns,
    data: rows,
  });

  useDataTable({
    queryState,
    ...(isClientMode ? { mode: "client" } : { rowCount: 0 }),
    columns,
    data: rows,
  });

  useDataTable({
    queryState,
    columns,
    data: rows,
    facets: { status: { todo: 1 }, estimatedHours: [0, 24] },
  });
  useDataTable({ queryState, columns, data: rows, facets: undefined });
  useDataTable({
    queryState,
    mode: "client",
    columns,
    data: rows,
    facets: { status: { todo: 1 } },
  });
  useDataTable({
    columns,
    data: rows,
    facets: { title: { bug: 1 }, anything: [0, 24] },
  });
  useDataTable({
    queryState,
    columns,
    data: rows,
    // @ts-expect-error `staus` isn't a column.
    facets: { staus: { todo: 1 } },
  });
  useDataTable({
    queryState,
    columns,
    data: rows,
    // @ts-expect-error A select column takes counts.
    facets: { status: [0, 24] },
  });
  // @ts-expect-error A number column takes a range.
  useDataTable({
    queryState,
    columns,
    data: rows,
    facets: { estimatedHours: { 8: 1 } },
  });
  // @ts-expect-error A text column has no facets.
  useDataTable({
    queryState,
    columns,
    data: rows,
    facets: { title: { bug: 1 } },
  });

  useDataTable({
    queryState,
    columns,
    data: rows,
    // @ts-expect-error `rowCount` is the only count.
    pageCount: 1,
  });
  // @ts-expect-error A table without a query sorts and pages its own rows.
  useDataTable({ data: rows, columns, mode: "client" });
  useDataTable({
    queryState,
    columns,
    data: rows,
    // @ts-expect-error URL options belong to useDataTableUrlState.
    shallow: false,
  });
  // @ts-expect-error A query needs its config.
  useDataTable({ queryState: { query, onQueryChange }, columns, data: rows });
  useDataTable({
    // @ts-expect-error A query needs onQueryChange.
    queryState: { config: tasksTableConfig, query },
    columns,
    data: rows,
  });
  useDataTable({
    // @ts-expect-error The query, its config and its handler go in `queryState`.
    config: tasksTableConfig,
    query,
    onQueryChange,
    columns,
    data: rows,
  });
  useDataTable({
    queryState,
    columns,
    data: rows,
    // @ts-expect-error The table works out its own status.
    status: tasks.status,
  });
  // @ts-expect-error `data` is required; pass `undefined` until rows arrive.
  useDataTable({ queryState, columns });
  // @ts-expect-error A client table counts its own rows.
  useDataTable({
    data: rows,
    columns,
    rowCount: 10,
  });
  // @ts-expect-error A client table counts its own rows.
  useDataTable({
    queryState,
    mode: "client",
    columns,
    data: rows,
    rowCount: 10,
  });
  // @ts-expect-error The config decides the global filter.
  useDataTable({
    queryState,
    columns,
    data: rows,
    enableGlobalFilter: true,
  });
  // @ts-expect-error The config decides the page sizes.
  useDataTable({
    queryState,
    columns,
    data: rows,
    pageSizeOptions: [10],
  });
  useDataTable({
    queryState,
    columns,
    data: rows,
    initialState: {
      // @ts-expect-error The config decides the default sorting.
      sorting: [{ id: "title", desc: true }],
    },
  });
  useDataTable({
    queryState: {
      config: tasksTableConfig,
      // @ts-expect-error The query must match the config.
      query: { ...query, sorting: [{ id: "nope", desc: true }] },
      onQueryChange,
    },
    columns,
    data: rows,
  });

  useDataTableUrlState(
    // @ts-expect-error Configs come from createDataTableConfig.
    { parse: () => tasksTableConfig.defaultQuery },
  );
  // @ts-expect-error The table decides server or client mode.
  useDataTableUrlState(tasksTableConfig, { mode: "client" });

  const countedRows: (Task & { count: number })[] = [];
  const countedColumns = createColumnHelper<
    DataTableFeatures,
    Task & { count: number }
  >().columns([]);
  useDataTable({ queryState, columns: countedColumns, data: countedRows });

  const ownerRows: { id: string; name: string }[] = [];
  const ownerColumns = createColumnHelper<
    DataTableFeatures,
    { id: string; name: string }
  >().columns([]);
  // @ts-expect-error The config is for another row type.
  useDataTable({ queryState, columns: ownerColumns, data: ownerRows });

  useAnyTable({ queryState, columns, data: rows });
  useAnyTable({
    queryState: {
      config: tasksTableConfig,
      query: localQuery,
      onQueryChange: setLocalQuery,
    },
    columns,
    data: rows,
  });
  // @ts-expect-error A wrapper's config must fit its rows too.
  useAnyTable({ queryState, columns: ownerColumns, data: ownerRows });
}

interface AnyTableOptions<
  TData extends RowData,
  TConfig extends AnyDataTableConfig<TData>,
> {
  queryState: DataTableQueryState<TConfig>;
  columns: ColumnDef<DataTableFeatures, TData>[];
  data: TData[];
}

function useAnyTable<
  TData extends RowData,
  TConfig extends AnyDataTableConfig<TData>,
>({ queryState, columns, data }: AnyTableOptions<TData, TConfig>) {
  return useDataTable({ queryState, columns, data });
}

interface Order {
  id: string;
  total: number;
  owner: { name: string };
}

function useReadonlyCases(readonlyRows: readonly Task[]) {
  const columnIds = ["title", "status"] as const;
  const pageSizeOptions = [10, 25] as const;
  const readonlyColumns: readonly ColumnDef<DataTableFeatures, Task>[] = [];

  useDataTable({ data: readonlyRows, columns, pageSizeOptions });
  createDataTableConfig<Task>()({ columns: { title: {} }, pageSizeOptions });
  tasksTableConfig.parse({ status: columnIds });
  getSortingCodec(columnIds);
  getColumnFilters(columnIds, {});
  sortColumnFiltersByIds([], columnIds);
  getColumnRuleWarnings(readonlyColumns, undefined);
}

function createConfigCases() {
  const config = createDataTableConfig<Order, "margin">()({
    columns: {
      id: {},
      total: { variant: "number", enableSorting: false },
      owner_name: { variant: "text" },
      margin: { variant: "number" },
    },
    defaultSorting: [{ id: "margin", desc: true }],
  });
  type OrderQuery = InferDataTableQuery<typeof config>;
  expectTypeOf<OrderQuery["filters"][number]["id"]>().toEqualTypeOf<
    "total" | "owner_name" | "margin"
  >();
  expectTypeOf<OrderQuery["sorting"][number]["id"]>().toEqualTypeOf<
    "id" | "owner_name" | "margin"
  >();
  expectTypeOf(config.defaultQuery).toEqualTypeOf<OrderQuery>();
  expectTypeOf(config.serialize)
    .parameter(0)
    .toEqualTypeOf<Partial<OrderQuery>>();

  // @ts-expect-error The row type is required.
  createDataTableConfig()({ columns: { id: {} } });
  // @ts-expect-error There is no single call.
  createDataTableConfig<Order>({ columns: { id: {} } });
  createDataTableConfig<Order>()({
    columns: {
      // @ts-expect-error A misspelled column.
      totl: { variant: "number" },
    },
  });
  createDataTableConfig<Order>()({
    columns: {
      id: {},
      // @ts-expect-error A misspelled column next to a real one.
      totl: { variant: "number" },
    },
  });
  createDataTableConfig<Order>()({
    columns: {
      // @ts-expect-error A nested column goes by its derived id.
      "owner.name": {},
    },
  });
  createDataTableConfig<Order>()({
    columns: {
      // @ts-expect-error A computed column is named in the first call.
      margin: {},
    },
  });
  createDataTableConfig<Order>()({
    columns: {
      total: {
        // @ts-expect-error An unknown variant.
        variant: "nmber",
      },
    },
  });
  createDataTableConfig<Order>()({
    columns: {
      total: {
        variant: "number",
        // @ts-expect-error An unknown setting.
        label: "Total",
      },
    },
  });
  createDataTableConfig<Order>()({
    columns: { id: {} },
    defaultSorting: [
      {
        // @ts-expect-error Sorting needs a listed column.
        id: "total",
        desc: true,
      },
    ],
  });
  createDataTableConfig<Order>()({
    columns: { id: {}, total: { enableSorting: false } },
    defaultSorting: [
      {
        // @ts-expect-error Sorting needs a sortable column.
        id: "total",
        desc: true,
      },
    ],
  });
}
