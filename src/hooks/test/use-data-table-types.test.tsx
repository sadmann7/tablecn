import { useQuery } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { describe, expect, it } from "vitest";

import type { DataTableFeatures } from "@/lib/data-table-features";
import type { DataTableMode } from "@/lib/data-table-state";

import { tasksTableConfig } from "@/app/lib/validations";
import {
  useDataTable,
  useDataTableState,
} from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";

interface Task {
  id: string;
  title: string;
}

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

function useTypeCases(dynamicMode: DataTableMode) {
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

  const state = useDataTableUrlState(tasksTableConfig);
  const tasks = useQuery({
    queryKey: ["tasks", state.query],
    queryFn: () => ({ rows, rowCount: 0 }),
  });
  useDataTable({
    state,
    columns,
    data: tasks.data?.rows,
    rowCount: tasks.data?.rowCount,
    isFetching: tasks.fetchStatus !== "idle",
    error: tasks.error,
    onRetry: () => void tasks.refetch(),
  });
  const search: string = tasksTableConfig.serialize(state.query);
  void search;
  void tasksTableConfig.parse(new URLSearchParams(search));
  void tasksTableConfig.defaultQuery.perPage;

  const serverComponentState = useDataTableUrlState(tasksTableConfig, {
    shallow: false,
  });
  useDataTable({
    state: serverComponentState,
    columns,
    data: rows,
    rowCount: 0,
  });

  const localState = useDataTableState(tasksTableConfig, {
    defaultQuery: { perPage: 20 },
  });
  useDataTable({ state: localState, columns, data: rows, rowCount: 0 });

  const clientUrlState = useDataTableUrlState(tasksTableConfig, {
    mode: "client",
  });
  useDataTable({ state: clientUrlState, columns, data: rows });

  const dynamicState = useDataTableUrlState(tasksTableConfig, {
    mode: dynamicMode,
  });
  useDataTable({ state: dynamicState, columns, data: rows, rowCount: 0 });

  useDataTable({
    data: rows,
    columns,
    // @ts-expect-error A config goes to a state hook, not to the table.
    config: tasksTableConfig,
  });
  useDataTable({
    state,
    columns,
    data: rows,
    // @ts-expect-error `rowCount` is the only count.
    pageCount: 1,
  });
  useDataTable({
    data: rows,
    columns,
    // @ts-expect-error The mode follows from `state`.
    mode: "client",
  });
  useDataTable({
    state,
    columns,
    data: rows,
    // @ts-expect-error URL options belong to useDataTableUrlState.
    shallow: false,
  });
  useDataTable({
    state,
    columns,
    data: rows,
    // @ts-expect-error The table reads the query from `state` only.
    query: tasksTableConfig.defaultQuery,
  });
  useDataTable({
    state,
    columns,
    data: rows,
    // @ts-expect-error The table works out its own status.
    status: tasks.status,
  });
  // @ts-expect-error `data` is required; pass `undefined` until rows arrive.
  useDataTable({ state, columns });
  // @ts-expect-error A client table counts its own rows.
  useDataTable({
    data: rows,
    columns,
    rowCount: 10,
  });
  // @ts-expect-error A client table counts its own rows.
  useDataTable({
    state: clientUrlState,
    columns,
    data: rows,
    rowCount: 10,
  });
  // @ts-expect-error The config decides the global filter.
  useDataTable({
    state,
    columns,
    data: rows,
    enableGlobalFilter: true,
  });
  // @ts-expect-error The config decides the page sizes.
  useDataTable({
    state,
    columns,
    data: rows,
    pageSizeOptions: [10],
  });
  useDataTable({
    state,
    columns,
    data: rows,
    initialState: {
      // @ts-expect-error The config decides the default sorting.
      sorting: [{ id: "title", desc: true }],
    },
  });

  // @ts-expect-error `query` is the debounced query; `fetchQuery` is gone.
  void state.fetchQuery;
  // @ts-expect-error The debounce state isn't public.
  void state.isDebouncing;

  useDataTableUrlState(
    // @ts-expect-error Configs come from createDataTableConfig.
    { parse: () => tasksTableConfig.defaultQuery },
  );
  // @ts-expect-error Local state always fetches; a client table omits `state`.
  useDataTableState(tasksTableConfig, { mode: "client" });
}
