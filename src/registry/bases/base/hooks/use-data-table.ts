import {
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
import {
  debounce,
  type Options as QueryStateOptions,
  useQueryStates,
} from "nuqs";
import * as React from "react";

import type {
  ColumnFilterItem,
  DataTableQuery,
  DataTableStatus,
  JoinOperator,
} from "@/lib/data-table-types";

import {
  applyColumnConfig,
  createConfigFromInputKey,
  type DataTableConfig,
  type DataTableConfigInput,
  getConfigInputKey,
  getDefaultDataTableQuery,
  getIsDataTableConfig,
  getUnmatchedConfigIds,
  type InferDataTableQuery,
} from "@/lib/data-table-config";
import {
  type DataTableFeatures,
  dataTableFeatures,
} from "@/lib/data-table-features";
import {
  getColumnFilters,
  getColumnFiltersKey,
  normalizeColumnFilters,
  sortColumnFiltersByIds,
} from "@/lib/data-table-parsers";
import { asFilterItems, getActiveFilters } from "@/lib/data-table-utils";

const URL_UPDATE_DEBOUNCE_MS = 300;
const EMPTY_ROWS: readonly never[] = [];
const storeKey = Symbol("dataTableStore");

type DataTableMode = "server" | "client";

type DataTableConfigLike = Omit<DataTableConfig, "parse"> & {
  parse(search: never): DataTableQuery;
};

interface QueryUpdateOptions {
  resetsPage?: boolean;
  isTyped?: boolean;
  isClearing?: boolean;
}

interface DataTableStore {
  config: Omit<DataTableConfig, "parse">;
  mode: DataTableMode;
  query: DataTableQuery;
  setQuery: (
    patch: Partial<DataTableQuery>,
    options?: QueryUpdateOptions,
  ) => void;
}

type DataTableState<
  TQuery extends DataTableQuery = DataTableQuery,
  TMode extends DataTableMode = "server",
> = {
  readonly mode: TMode;
  readonly isDebouncing: boolean;
  /** Changes the query from outside the table, without waiting for the debounce, and keeps its identity across renders. */
  setQuery(update: Partial<TQuery>): void;
  readonly [storeKey]: DataTableStore;
} & (TMode extends "server"
  ? {
      /** The query to fetch with: typed filters and search arrive after the debounce, everything else at once. */
      readonly fetchQuery: TQuery;
    }
  : unknown);

interface DataTableStateOptions<
  TConfig extends DataTableConfigLike,
  TMode extends DataTableMode,
> {
  /** The table config from `createDataTableConfig`, or a hand-written one. */
  config: TConfig;
  /** `"server"` fetches or receives rows per query; `"client"` filters, sorts and pages `data` in memory. */
  mode?: TMode;
  /** How long typed filters and search wait before `fetchQuery` changes. */
  debounceMs?: number;
}

type UseDataTableUrlStateOptions<
  TConfig extends DataTableConfigLike,
  TMode extends DataTableMode = "server",
> = DataTableStateOptions<TConfig, TMode> &
  Pick<
    QueryStateOptions,
    "history" | "scroll" | "shallow" | "clearOnDefault" | "startTransition"
  >;

interface UseDataTableStateOptions<
  TConfig extends DataTableConfigLike,
  TMode extends DataTableMode = "server",
> extends DataTableStateOptions<TConfig, TMode> {
  /** The query the table starts with, merged over the config's defaults. */
  defaultQuery?: Partial<InferDataTableQuery<TConfig>>;
}

interface DataTableAsyncProps {
  /** True while a request for the current query is in flight or waiting, such as paused offline. */
  isFetching?: boolean;
  /** The last request's error, shown above the kept rows with Retry. */
  error?: unknown;
  /** Called by the Retry button. */
  onRetry?: () => void;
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

type TablePassthroughProps<TData extends RowData> = Omit<
  TableOptions<DataTableFeatures, TData>,
  ManagedTableOption | "rowCount"
> &
  DataTableAsyncProps & {
    initialState?: Omit<InitialTableState, QueryStateKey>;
  };

type UseDataTableViewProps<
  TData extends RowData,
  TQuery extends DataTableQuery = DataTableQuery,
  TMode extends DataTableMode = "server",
> = TablePassthroughProps<TData> & {
  /** The state from `useDataTableUrlState` or `useDataTableState`. */
  state: DataTableState<TQuery, TMode>;
  /** The rows for the current query, or `undefined` while none have loaded. */
  data: readonly TData[] | undefined;
} & (TMode extends "server"
    ? {
        /** The total row count across pages, when the server reports one. */
        rowCount?: number;
      }
    : { rowCount?: never });

type UseDataTableProps<TData extends RowData> = Omit<
  TableOptions<DataTableFeatures, TData>,
  ManagedTableOption
> &
  DataTableAsyncProps &
  Pick<
    QueryStateOptions,
    "history" | "scroll" | "shallow" | "clearOnDefault" | "startTransition"
  > & {
    data: readonly TData[] | undefined;
    debounceMs?: number;
    config?: DataTableConfigInput;
    initialState?: Omit<InitialTableState, QueryStateKey>;
    state?: never;
  } & (
    | {
        mode?: "server";
        pageCount: number;
      }
    | {
        mode: "client";
        pageCount?: never;
      }
  );

/** Keeps the table's query in the URL through nuqs. */
function useDataTableUrlState<
  TConfig extends DataTableConfigLike,
  TMode extends DataTableMode = "server",
>({
  config,
  mode = "server" as TMode,
  debounceMs = URL_UPDATE_DEBOUNCE_MS,
  history = "replace",
  scroll = false,
  shallow = true,
  clearOnDefault,
  startTransition,
}: UseDataTableUrlStateOptions<TConfig, TMode>): DataTableState<
  InferDataTableQuery<TConfig>,
  TMode
> {
  const store = useUrlStore({
    config,
    mode,
    urlOptions: {
      history,
      scroll,
      shallow: mode === "server" ? shallow : true,
      clearOnDefault,
      startTransition,
    },
    urlDebounceMs: debounceMs,
  });
  return useStateFromStore(store, debounceMs);
}

/** Keeps the table's query in React state, for apps that don't put it in the URL. */
function useDataTableState<
  TConfig extends DataTableConfigLike,
  TMode extends DataTableMode = "server",
>({
  config,
  mode = "server" as TMode,
  debounceMs = URL_UPDATE_DEBOUNCE_MS,
  defaultQuery,
}: UseDataTableStateOptions<TConfig, TMode>): DataTableState<
  InferDataTableQuery<TConfig>,
  TMode
> {
  const [query, setLocalQuery] = React.useState<DataTableQuery>(() => {
    const initialQuery: DataTableQuery = {
      ...getDefaultDataTableQuery(config),
      ...defaultQuery,
    };
    return {
      ...initialQuery,
      filters: normalizeColumnFilters(
        initialQuery.filters,
        config.filterVariants,
      ),
    };
  });

  const { filterVariants } = config;
  const setQuery = React.useCallback<DataTableStore["setQuery"]>(
    (patch, options = {}) => {
      const filters = patch.filters
        ? normalizeColumnFilters(patch.filters, filterVariants)
        : undefined;
      setLocalQuery((previous) =>
        mergeQuery(previous, filters ? { ...patch, filters } : patch, options),
      );
    },
    [filterVariants],
  );
  return useStateFromStore({ config, mode, query, setQuery }, debounceMs);
}

/** Builds the table from a state hook's state and the rows for its query. */
function useDataTableView<
  TData extends RowData,
  TQuery extends DataTableQuery = DataTableQuery,
  TMode extends DataTableMode = "server",
>({ state, rowCount, ...props }: UseDataTableViewProps<TData, TQuery, TMode>) {
  const store = state[storeKey];
  return useDataTableCore({
    ...props,
    store,
    rowCount,
    pageCount: undefined,
    builtConfig: store.config,
    hasInlineColumns: false,
  });
}

function useDataTable<TData extends RowData>({
  config: configProp,
  columns,
  mode = "server",
  pageCount,
  history = "replace",
  debounceMs = URL_UPDATE_DEBOUNCE_MS,
  clearOnDefault,
  scroll = false,
  shallow = true,
  startTransition,
  ...props
}: UseDataTableProps<TData>) {
  const isServer = mode === "server";
  const builtConfig = getIsDataTableConfig(configProp) ? configProp : undefined;
  const configInputKey = builtConfig
    ? ""
    : getConfigInputKey(columns, configProp);
  const config = React.useMemo(
    () => builtConfig ?? createConfigFromInputKey(configInputKey),
    [builtConfig, configInputKey],
  );

  const store = useUrlStore({
    config,
    mode,
    urlOptions: {
      history,
      scroll,
      shallow: isServer ? shallow : true,
      clearOnDefault,
      startTransition,
    },
    urlDebounceMs: isServer && !shallow ? debounceMs : undefined,
  });

  return useDataTableCore({
    ...props,
    columns,
    store,
    pageCount,
    builtConfig,
    hasInlineColumns:
      configProp !== undefined && !builtConfig && "columns" in configProp,
  });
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
  pageCount: number | undefined;
  builtConfig: Omit<DataTableConfig, "parse"> | undefined;
  hasInlineColumns: boolean;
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
  pageCount,
  builtConfig,
  hasInlineColumns,
  isFetching = false,
  error,
  onRetry,
  initialState,
  ...props
}: DataTableCoreProps<TData>) {
  const { config, query, setQuery } = store;
  const isServer = store.mode === "server";
  const { enableGlobalFilter, pageSizeOptions, filterVariants } = config;

  const [initialTableState] = React.useState<InitialTableState>(() => ({
    ...initialState,
    sorting: config.defaultSorting,
    pagination: { pageIndex: 0, pageSize: config.defaultPageSize },
    joinOperator: config.defaultJoinOperator,
  }));

  const tableColumns = React.useMemo(
    () =>
      builtConfig
        ? columns.map((column) =>
            applyColumnConfig(column, builtConfig.columns),
          )
        : columns,
    [columns, builtConfig],
  );

  React.useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    if (hasInlineColumns) {
      console.warn(
        "useDataTable: an inline config ignores `columns`. Pass the config through createDataTableConfig, or set the filter and sorting on the column defs.",
      );
    }
    if (!builtConfig) return;
    const unmatchedIds = getUnmatchedConfigIds(builtConfig.columns, columns);
    if (unmatchedIds.length === 0) return;
    console.warn(
      `useDataTable: the config has no matching column for ${unmatchedIds.map((columnId) => `"${columnId}"`).join(", ")}. Rename the config key or add the column.`,
    );
  }, [hasInlineColumns, builtConfig, columns]);

  const shown = useShownRows(data, rowCount);
  const status = getDataTableStatus({
    hasData: data !== undefined,
    hasShownRows: shown.hasRows,
    isFetching,
    error,
  });

  const { sorting, joinOperator, perPage } = query;
  const knownPageCount = isServer
    ? (pageCount ??
      (shown.rowCount !== undefined
        ? Math.ceil(shown.rowCount / perPage)
        : undefined))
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
        ? (pageCount ?? getUnknownTotalPageCount(shown, page, perPage, status))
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

interface UrlStoreOptions {
  config: Omit<DataTableConfig, "parse">;
  mode: DataTableMode;
  urlOptions: Pick<
    QueryStateOptions,
    "history" | "scroll" | "shallow" | "clearOnDefault" | "startTransition"
  >;
  urlDebounceMs: number | undefined;
}

function useUrlStore({
  config,
  mode,
  urlOptions,
  urlDebounceMs,
}: UrlStoreOptions): DataTableStore {
  const queryStateOptions = { ...urlOptions, urlKeys: config.urlKeys };
  const [{ page, perPage, sort, joinOperator, search }, setQueryState] =
    useQueryStates(config.stateParsers, queryStateOptions);
  const [filterParams, setFilterParams] = useQueryStates(
    config.filterParsers,
    queryStateOptions,
  );

  const filterableIds = React.useMemo(
    () => Object.keys(config.filterVariants),
    [config.filterVariants],
  );
  const { urlKeys } = config;

  const locationSearch = React.useSyncExternalStore(
    subscribeToHistory,
    getLocationSearch,
    getServerLocationSearch,
  );

  const filterOrderKey = React.useMemo(() => {
    const idsByUrlKey = new Map(filterableIds.map((id) => [urlKeys[id], id]));
    const urlKeyOrder = new Set(new URLSearchParams(locationSearch).keys());
    return JSON.stringify(
      [...urlKeyOrder].flatMap((key) => idsByUrlKey.get(key) ?? []),
    );
  }, [filterableIds, urlKeys, locationSearch]);

  const urlFilters = React.useMemo(
    () =>
      sortColumnFiltersByIds(
        getColumnFilters(filterableIds, filterParams),
        JSON.parse(filterOrderKey),
      ),
    [filterableIds, filterParams, filterOrderKey],
  );

  const query = useStableQuery({
    page,
    perPage,
    sorting: sort,
    filters: urlFilters,
    joinOperator,
    globalFilter: config.enableGlobalFilter ? search : "",
  });

  const setQuery = React.useCallback<DataTableStore["setQuery"]>(
    (patch, options = {}) => {
      const updateOptions =
        options.isTyped && urlDebounceMs !== undefined && !options.isClearing
          ? { limitUrlUpdates: debounce(urlDebounceMs) }
          : undefined;

      if (patch.filters) {
        const params: Record<string, ColumnFilterItem[] | null> = {};
        for (const filter of patch.filters) {
          params[filter.id] = [...(params[filter.id] ?? []), filter];
        }
        for (const id of filterableIds) params[id] ??= null;
        void setFilterParams(params, updateOptions);
      }

      void setQueryState(
        {
          sort: patch.sorting,
          joinOperator: patch.joinOperator,
          search: patch.globalFilter,
          page: options.resetsPage ? null : patch.page,
          perPage: patch.perPage,
        },
        updateOptions,
      );
    },
    [filterableIds, setFilterParams, setQueryState, urlDebounceMs],
  );

  return { config, mode, query, setQuery };
}

function useStateFromStore<
  TQuery extends DataTableQuery,
  TMode extends DataTableMode,
>(store: DataTableStore, debounceMs: number): DataTableState<TQuery, TMode> {
  const [settledQuery, setSettledQuery] = React.useState(store.query);
  const [isOutsideChange, setIsOutsideChange] = React.useState(false);
  const isDebouncing =
    !isOutsideChange &&
    settledQuery !== store.query &&
    getIsTypedChange(settledQuery, store.query);

  if (!isDebouncing && settledQuery !== store.query) {
    setSettledQuery(store.query);
    setIsOutsideChange(false);
  }

  React.useEffect(() => {
    if (!isDebouncing) return;
    const timer = setTimeout(() => setSettledQuery(store.query), debounceMs);
    return () => clearTimeout(timer);
  }, [isDebouncing, store.query, debounceMs]);

  const { config, mode, query, setQuery: setStoreQuery } = store;
  const fetchQuery = isDebouncing ? settledQuery : query;

  const setQuery = React.useCallback(
    (update: Partial<TQuery>) => {
      setIsOutsideChange(true);
      setStoreQuery(update, {
        resetsPage:
          update.page === undefined &&
          (update.filters !== undefined ||
            update.sorting !== undefined ||
            update.joinOperator !== undefined ||
            update.globalFilter !== undefined ||
            update.perPage !== undefined),
      });
    },
    [setStoreQuery],
  );

  const state = React.useMemo(
    () => ({
      mode,
      isDebouncing,
      fetchQuery,
      setQuery,
      [storeKey]: {
        config,
        mode,
        query,
        setQuery(patch, options) {
          setIsOutsideChange(false);
          setStoreQuery(patch, options);
        },
      } satisfies DataTableStore,
    }),
    [config, mode, query, isDebouncing, fetchQuery, setQuery, setStoreQuery],
  );
  return state as unknown as DataTableState<TQuery, TMode>;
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

function getIsTypedChange(previous: DataTableQuery, next: DataTableQuery) {
  if (
    next.perPage !== previous.perPage ||
    next.joinOperator !== previous.joinOperator ||
    (next.page !== previous.page && next.page !== 1) ||
    JSON.stringify(next.sorting) !== JSON.stringify(previous.sorting) ||
    getIsClearingChange(previous, next)
  ) {
    return false;
  }
  return (
    next.globalFilter !== previous.globalFilter ||
    getColumnFiltersKey(next.filters) !== getColumnFiltersKey(previous.filters)
  );
}

function getIsClearingChange(previous: DataTableQuery, next: DataTableQuery) {
  return (
    next.filters.length < previous.filters.length ||
    (next.globalFilter === "" && previous.globalFilter !== "")
  );
}

function mergeQuery(
  query: DataTableQuery,
  patch: Partial<DataTableQuery>,
  { resetsPage }: QueryUpdateOptions,
): DataTableQuery {
  const next = {
    ...query,
    ...Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    ),
    page: resetsPage ? 1 : (patch.page ?? query.page),
    perPage: patch.perPage ?? query.perPage,
  };
  return JSON.stringify(next) === JSON.stringify(query) ? query : next;
}

function useStableQuery({
  page,
  perPage,
  joinOperator,
  globalFilter,
  ...query
}: DataTableQuery): DataTableQuery {
  const sorting = useStableValue(query.sorting);
  const filters = useStableValue(query.filters);
  return React.useMemo(
    () => ({ page, perPage, sorting, filters, joinOperator, globalFilter }),
    [page, perPage, sorting, filters, joinOperator, globalFilter],
  );
}

function useStableValue<TValue>(value: TValue): TValue {
  const key = JSON.stringify(value);
  return React.useMemo(() => JSON.parse(key), [key]);
}

function subscribeToHistory(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

function getLocationSearch() {
  return window.location.search;
}

function getServerLocationSearch() {
  return "";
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
  useDataTableUrlState,
  type UseDataTableUrlStateOptions,
  useDataTableView,
  type UseDataTableViewProps,
};
