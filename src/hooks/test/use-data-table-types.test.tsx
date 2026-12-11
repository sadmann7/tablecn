import { useQuery } from "@tanstack/react-query";
import { createColumnHelper } from "@tanstack/react-table";
import { describe, expect, it } from "vitest";

import type { DataTableFeatures } from "@/lib/data-table-features";

import { tasksTableConfig } from "@/app/lib/validations";
import { getDefaultDataTableQuery } from "@/lib/data-table-config";
import {
  useDataTable,
  useDataTableState,
  useDataTableUrlState,
  useDataTableView,
} from "@/registry/bases/radix/hooks/use-data-table";

interface Task {
  id: string;
  title: string;
}

describe("useDataTable types", () => {
  it("compiles the misuse cases as type errors", () => {
    expect(typeof useTypeCases).toBe("function");
  });
});

const columnHelper = createColumnHelper<DataTableFeatures, Task>();
const columns = columnHelper.columns([
  columnHelper.accessor("title", { id: "title" }),
]);
const rows: Task[] = [];

function useTypeCases() {
  const state = useDataTableUrlState({ config: tasksTableConfig });
  const tasks = useQuery({
    queryKey: ["tasks", state.fetchQuery],
    queryFn: () => ({ rows, rowCount: 0 }),
  });

  useDataTableView({
    state,
    columns,
    data: tasks.data?.rows,
    rowCount: tasks.data?.rowCount,
    isFetching: tasks.fetchStatus !== "idle",
    error: tasks.error,
    onRetry: () => void tasks.refetch(),
  });

  useDataTableView({
    state,
    columns,
    data: rows,
    // @ts-expect-error The table reads the query from `state` only.
    query: getDefaultDataTableQuery(tasksTableConfig),
  });
  useDataTableView({
    state,
    columns,
    data: rows,
    // @ts-expect-error The config travels inside `state`.
    config: tasksTableConfig,
  });
  // @ts-expect-error Only the debounced `fetchQuery` is public.
  void state.query;
  useDataTable({
    config: tasksTableConfig,
    columns,
    data: rows,
    pageCount: 1,
    // @ts-expect-error A state object goes to useDataTableView.
    state,
  });
  useDataTableView({
    state,
    columns,
    data: rows,
    // @ts-expect-error URL options belong to useDataTableUrlState.
    shallow: false,
  });
  useDataTableView({
    state,
    columns,
    data: rows,
    // @ts-expect-error `mode` is set once, on the state hook.
    mode: "client",
  });
  useDataTableView({
    state,
    columns,
    data: rows,
    // @ts-expect-error The table works out its own status.
    status: tasks.status,
  });
  // @ts-expect-error `data` is required; pass `undefined` until rows arrive.
  useDataTableView({ state, columns });

  const clientState = useDataTableState({
    config: tasksTableConfig,
    mode: "client",
  });
  // @ts-expect-error A client table fetches nothing, so it has no `fetchQuery`.
  void clientState.fetchQuery;
  useDataTableView({
    state: clientState,
    columns,
    data: rows,
    // @ts-expect-error A client table counts its own rows.
    rowCount: 10,
  });
}
