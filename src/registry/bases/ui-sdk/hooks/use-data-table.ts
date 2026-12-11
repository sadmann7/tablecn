import {
  type ColumnDef,
  type ColumnFiltersState,
  functionalUpdate,
  type PaginationState,
  type RowData,
  type SortingState,
  type TableOptions,
  type TableState,
  type Updater,
  useTable,
} from "@tanstack/react-table";
import * as React from "react";

import type {
  ColumnFilterItem,
  DataTableQuery,
  DataTableStatus,
  JoinOperator,
} from "@/lib/data-table-types";

import {
  applyColumnConfig,
  applyLocalColumnRules,
  type AnyDataTableConfig,
  getColumnRuleWarnings,
  getLocalFilterVariants,
  type InferDataTableQuery,
} from "@/lib/data-table-config";
import {
  type DataTableFeatures,
  dataTableFeatures,
} from "@/lib/data-table-features";
import {
  getColumnFiltersKey,
  normalizeColumnFilters,
} from "@/lib/data-table-parsers";
import {
  type DataTableMode,
  type DataTableQueryRules,
  type DataTableState,
  type DataTableStore,
  getConfigRules,
  getDataTableStore,
  useDataTableStateFromStore,
  useLocalDataTableStore,
} from "@/lib/data-table-state";
import {
  asFilterItems,
  DEFAULT_PAGE_SIZE_OPTIONS,
  getActiveFilters,
  normalizeColumnFilter,
} from "@/lib/data-table-utils";

const QUERY_DEBOUNCE_MS = 300;
const DEFAULT_PAGE_SIZE = 10;
const EMPTY_ROWS: readonly never[] = [];

interface DataTableAsyncProps {
  isFetching?: boolean;
  error?: unknown;
  onRetry?: () => void;
}

interface UseDataTableStateOptions<TConfig extends AnyDataTableConfig> {
  defaultQuery?: Partial<InferDataTableQuery<TConfig>>;
  debounceMs?: number;
}

type InitialTableState = Partial<TableState<DataTableFeatures>>;

type QueryStateKey =
  | "columnFilters"
  | "globalFilter"
  | "sorting"
  | "pagination"
  | "joinOperator";

type ManagedTableOption =
  | "data"
  | "state"
  | "onPaginationChange"
  | "onSortingChange"
  | "onColumnFiltersChange"
  | "onGlobalFilterChange"
  | "onJoinOperatorChange"
  | "pageCount"
  | "rowCount"
  | "features"
  | "initialState"
  | "enableGlobalFilter"
  | "pageSizeOptions"
  | "manualFiltering"
  | "manualPagination"
  | "autoResetPageIndex"
  | "manualSorting"
  | "status"
  | "error"
  | "onRetry";

type DataTableBaseProps<TData extends RowData> = Omit<
  TableOptions<DataTableFeatures, TData>,
  ManagedTableOption
> &
  DataTableAsyncProps & {
    data: readonly TData[] | undefined;
  };

interface LocalStateProps {
  state?: undefined;
  rowCount?: never;
  enableGlobalFilter?: boolean;
  pageSizeOptions?: readonly number[];
  initialState?: InitialTableState;
}

interface QueryStateProps {
  enableGlobalFilter?: never;
  pageSizeOptions?: never;
  initialState?: Omit<InitialTableState, QueryStateKey>;
}

type UseDataTableProps<TData extends RowData> = DataTableBaseProps<TData> &
  (
    | LocalStateProps
    | (QueryStateProps & {
        state: DataTableState<DataTableQuery, "server">;
        rowCount?: number;
      })
    | (QueryStateProps & {
        state: DataTableState<DataTableQuery, "client">;
        rowCount?: never;
      })
    | (QueryStateProps & {
        state: DataTableState<DataTableQuery, DataTableMode>;
        rowCount?: number;
      })
  );

function useDataTable<TData extends RowData>({
  state,
  rowCount,
  initialState,
  enableGlobalFilter = false,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  columns,
  ...props
}: UseDataTableProps<TData>) {
  const localRules = useLocalRules({
    columns,
    initialState,
    enableGlobalFilter,
    pageSizeOptions,
  });
  const localStore = useLocalDataTableStore(localRules, "client");
  const store = state ? getDataTableStore(state) : localStore;

  return useDataTableCore({
    ...props,
    columns,
    store,
    rowCount: store.mode === "server" ? rowCount : undefined,
    initialState: omitQueryState(initialState),
  });
}

function useDataTableState<TConfig extends AnyDataTableConfig>(
  config: TConfig,
  {
    defaultQuery,
    debounceMs = QUERY_DEBOUNCE_MS,
  }: UseDataTableStateOptions<TConfig> = {},
): DataTableState<InferDataTableQuery<TConfig>, "server"> {
  const store = useLocalDataTableStore(
    getConfigRules(config),
    "server",
    defaultQuery,
  );
  return useDataTableStateFromStore(store, debounceMs);
}

interface LocalRulesOptions<TData extends RowData> {
  columns: readonly ColumnDef<DataTableFeatures, TData>[];
  initialState: InitialTableState | undefined;
  enableGlobalFilter: boolean;
  pageSizeOptions: readonly number[];
}

function useLocalRules<TData extends RowData>({
  columns,
  initialState,
  enableGlobalFilter,
  pageSizeOptions,
}: LocalRulesOptions<TData>): DataTableQueryRules {
  const filterVariantsKey = JSON.stringify(getLocalFilterVariants(columns));
  const pageSizeOptionsKey = JSON.stringify(pageSizeOptions);
  const [defaultQuery] = React.useState(() =>
    getLocalDefaultQuery(initialState, JSON.parse(filterVariantsKey)),
  );

  return React.useMemo(
    () => ({
      columns: undefined,
      filterVariants: JSON.parse(filterVariantsKey),
      enableGlobalFilter,
      pageSizeOptions: JSON.parse(pageSizeOptionsKey),
      defaultQuery,
    }),
    [filterVariantsKey, enableGlobalFilter, pageSizeOptionsKey, defaultQuery],
  );
}

interface FiltersDraft {
  filters: ColumnFiltersState;
  queryFiltersKey: string;
}

interface DataTableCoreProps<TData extends RowData> extends Omit<
  TableOptions<DataTableFeatures, TData>,
  ManagedTableOption
> {
  store: DataTableStore;
  data: readonly TData[] | undefined;
  rowCount: number | undefined;
  isFetching?: boolean;
  error?: unknown;
  onRetry?: () => void;
  initialState?: Omit<InitialTableState, QueryStateKey>;
}

function useDataTableCore<TData extends RowData>({
  store,
  columns,
  data,
  rowCount,
  isFetching = false,
  error,
  onRetry,
  initialState,
  ...props
}: DataTableCoreProps<TData>) {
  const { rules, query, setQuery } = store;
  const isServer = store.mode === "server";
  const { enableGlobalFilter, pageSizeOptions, filterVariants } = rules;

  const [initialTableState] = React.useState<InitialTableState>(() => ({
    ...initialState,
    sorting: rules.defaultQuery.sorting,
    pagination: { pageIndex: 0, pageSize: rules.defaultQuery.perPage },
    joinOperator: rules.defaultQuery.joinOperator,
  }));

  const configColumns = rules.columns;
  const tableColumns = React.useMemo(
    () =>
      configColumns
        ? columns.map((column) => applyColumnConfig(column, configColumns))
        : columns.map(applyLocalColumnRules),
    [columns, configColumns],
  );

  const warnedKeysRef = React.useRef(new Set<string>());
  React.useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    for (const { key, message } of getColumnRuleWarnings(
      columns,
      configColumns,
    )) {
      if (warnedKeysRef.current.has(key)) continue;
      warnedKeysRef.current.add(key);
      console.warn(message);
    }
  }, [columns, configColumns]);

  const shown = useShownRows(data, rowCount);
  const status = getDataTableStatus({
    hasData: data !== undefined,
    hasShownRows: shown.hasRows,
    isFetching: isFetching || store.isPending,
    error,
  });

  const { sorting, joinOperator, perPage } = query;
  const knownPageCount =
    isServer && shown.rowCount !== undefined
      ? Math.ceil(shown.rowCount / perPage)
      : undefined;
  const lastPage =
    status === "idle" && knownPageCount !== undefined && knownPageCount >= 0
      ? Math.max(knownPageCount, 1)
      : Number.POSITIVE_INFINITY;
  const page = Math.min(query.page, lastPage);

  const pagination = React.useMemo<PaginationState>(
    () => ({ pageIndex: page - 1, pageSize: perPage }),
    [page, perPage],
  );

  React.useEffect(() => {
    if (query.page === page) return;
    setQuery({ page });
  }, [query.page, page, setQuery]);

  const getNextPagination = useChainedUpdate(pagination);

  function onPaginationChange(updater: Updater<PaginationState>) {
    const next = getNextPagination(updater);
    if (next.pageIndex !== pagination.pageIndex) {
      setQuery({ page: next.pageIndex + 1 });
    }
    if (next.pageSize !== pagination.pageSize) {
      setQuery({ perPage: next.pageSize });
    }
  }

  const getNextSorting = useChainedUpdate(sorting);

  function onSortingChange(updater: Updater<SortingState>) {
    const next = getNextSorting(updater);
    if (JSON.stringify(next) === JSON.stringify(sorting)) return;
    setQuery({ sorting: next }, { resetsPage: true });
  }

  const getNextJoinOperator = useChainedUpdate(joinOperator);

  function onJoinOperatorChange(updater: Updater<JoinOperator>) {
    const next = getNextJoinOperator(updater);
    if (next === joinOperator) return;
    setQuery({ joinOperator: next }, { resetsPage: true });
  }

  const globalFilter = enableGlobalFilter ? query.globalFilter : "";
  const getNextGlobalFilter = useChainedUpdate<unknown>(globalFilter);

  function onGlobalFilterChange(updater: Updater<unknown>) {
    if (!enableGlobalFilter) return;
    const value = getGlobalFilterValue(getNextGlobalFilter(updater));
    if (value === query.globalFilter) return;
    setQuery(
      { globalFilter: value },
      { resetsPage: true, isTyped: true, isClearing: value === "" },
    );
  }

  const queryFilters = query.filters;
  const queryFiltersKey = getColumnFiltersKey(queryFilters);

  const [filtersDraft, setFiltersDraft] = React.useState<FiltersDraft | null>(
    null,
  );
  const columnFilters =
    filtersDraft?.queryFiltersKey === queryFiltersKey
      ? filtersDraft.filters
      : queryFilters;

  const getNextColumnFilters = useChainedUpdate(columnFilters);

  function onColumnFiltersChange(updater: Updater<ColumnFiltersState>) {
    const filters = getNextColumnFilters(updater);
    const activeFilters = getActiveFilters(asFilterItems(filters)).filter(
      (filter) => Object.hasOwn(filterVariants, filter.id),
    );
    const nextFiltersKey = getColumnFiltersKey(activeFilters);

    setFiltersDraft({ filters, queryFiltersKey: nextFiltersKey });
    if (
      nextFiltersKey === queryFiltersKey &&
      getFilterColumnOrder(activeFilters) === getFilterColumnOrder(queryFilters)
    ) {
      return;
    }

    setQuery(
      { filters: activeFilters },
      {
        resetsPage: true,
        isTyped: true,
        isClearing: activeFilters.length < queryFilters.length,
      },
    );
  }

  const table = useTable(
    {
      ...props,
      data: shown.rows,
      features: dataTableFeatures,
      columns: tableColumns,
      enableGlobalFilter,
      pageSizeOptions,
      initialState: initialTableState,
      pageCount: isServer
        ? getUnknownTotalPageCount(shown, page, perPage, status)
        : undefined,
      rowCount: shown.rowCount,
      status,
      error: status === "error" ? error : undefined,
      onRetry,
      state: {
        pagination,
        sorting,
        columnFilters,
        joinOperator,
        globalFilter,
      },
      onPaginationChange,
      onSortingChange,
      onColumnFiltersChange,
      onJoinOperatorChange,
      onGlobalFilterChange,
      manualPagination: isServer,
      autoResetPageIndex: false,
      manualSorting: isServer,
      manualFiltering: isServer,
    },
    selectTableState,
  );

  return { table };
}

interface ShownRows<TData> {
  rows: readonly TData[];
  rowCount: number | undefined;
  hasRows: boolean;
}

interface KeptRows<TData> {
  data: readonly TData[];
  rowCount: number | undefined;
}

function useShownRows<TData>(
  data: readonly TData[] | undefined,
  rowCount: number | undefined,
): ShownRows<TData> {
  const [kept, setKept] = React.useState<KeptRows<TData> | null>(
    data === undefined ? null : { data, rowCount },
  );
  if (
    data !== undefined &&
    (!kept || !getIsSameRows(kept.data, data) || kept.rowCount !== rowCount)
  ) {
    setKept({ data, rowCount });
  }

  if (data !== undefined) return { rows: data, rowCount, hasRows: true };
  if (kept) return { rows: kept.data, rowCount: kept.rowCount, hasRows: true };
  return { rows: EMPTY_ROWS, rowCount: undefined, hasRows: false };
}

function getIsSameRows<TData>(
  previous: readonly TData[],
  next: readonly TData[],
) {
  return (
    previous === next ||
    (previous.length === next.length &&
      previous.every((row, index) => row === next[index]))
  );
}

interface DataTableStatusInput {
  hasData: boolean;
  hasShownRows: boolean;
  isFetching: boolean;
  error: unknown;
}

function getDataTableStatus({
  hasData,
  hasShownRows,
  isFetching,
  error,
}: DataTableStatusInput): DataTableStatus {
  if (error !== undefined && error !== null && !isFetching) return "error";
  if (!hasShownRows) return "loading";
  if (isFetching || !hasData) return "refreshing";
  return "idle";
}

function getUnknownTotalPageCount<TData>(
  shown: ShownRows<TData>,
  page: number,
  perPage: number,
  status: DataTableStatus,
) {
  if (shown.rowCount !== undefined) return undefined;
  return status === "idle" && shown.rows.length < perPage ? page : -1;
}

function getLocalDefaultQuery(
  initialState: InitialTableState | undefined,
  filterVariants: DataTableQueryRules["filterVariants"],
): DataTableQuery {
  const pagination = initialState?.pagination;
  const globalFilter = initialState?.globalFilter;
  const filters = (initialState?.columnFilters ?? []).flatMap((filter) => {
    const variant = filterVariants[filter.id];
    return variant ? [normalizeColumnFilter(filter, variant)] : [];
  });

  return {
    page: (pagination?.pageIndex ?? 0) + 1,
    perPage: pagination?.pageSize ?? DEFAULT_PAGE_SIZE,
    sorting: initialState?.sorting ?? [],
    filters: normalizeColumnFilters(filters, filterVariants),
    joinOperator: initialState?.joinOperator ?? "and",
    globalFilter: typeof globalFilter === "string" ? globalFilter : "",
  };
}

function omitQueryState(
  initialState: InitialTableState | undefined,
): Omit<InitialTableState, QueryStateKey> | undefined {
  if (!initialState) return undefined;
  const {
    columnFilters: _columnFilters,
    globalFilter: _globalFilter,
    sorting: _sorting,
    pagination: _pagination,
    joinOperator: _joinOperator,
    ...rest
  } = initialState;
  return rest;
}

function getFilterColumnOrder(filters: ColumnFilterItem[]) {
  return JSON.stringify([...new Set(filters.map((filter) => filter.id))]);
}

function getGlobalFilterValue(value: unknown) {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

function selectTableState(state: TableState<DataTableFeatures>) {
  return {
    columnFilters: state.columnFilters,
    globalFilter: state.globalFilter,
    joinOperator: state.joinOperator,
    pagination: state.pagination,
    sorting: state.sorting,
  };
}

function useChainedUpdate<TValue>(value: TValue) {
  const pendingRef = React.useRef<{ base: TValue; next: TValue } | null>(null);

  return (updater: Updater<TValue>) => {
    const pending = pendingRef.current;
    const next = functionalUpdate(
      updater,
      pending?.base === value ? pending.next : value,
    );
    pendingRef.current = { base: value, next };
    return next;
  };
}

export {
  type DataTableAsyncProps,
  type DataTableMode,
  type DataTableState,
  useDataTable,
  type UseDataTableProps,
  useDataTableState,
  type UseDataTableStateOptions,
};
