import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useTimeout } from "@base-ui/utils/useTimeout";
import { useValueAsRef } from "@base-ui/utils/useValueAsRef";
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
  DataStatus,
  DataTableQuery,
  JoinOperator,
} from "@/lib/data-table-types";

import {
  applyColumnConfig,
  createConfigFromInputKey,
  type DataTableConfig,
  type DataTableConfigInput,
  getConfigInputKey,
  getIsDataTableConfig,
  getUnmatchedConfigIds,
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

interface FiltersDraft {
  filters: ColumnFiltersState;
  filtersKey: string;
}

interface QueryUpdateOptions {
  resetsPage?: boolean;
  isDebounced?: boolean;
  isClearing?: boolean;
}

interface QueryStore {
  query: DataTableQuery;
  setQuery: (
    patch: Partial<DataTableQuery>,
    options?: QueryUpdateOptions,
  ) => void;
}

interface ControlledQueryStoreOptions {
  config: Omit<DataTableConfig, "parse">;
  query: DataTableQuery;
  onQueryChange: ((query: DataTableQuery) => void) | undefined;
}

interface UrlQueryStoreOptions {
  config: Omit<DataTableConfig, "parse">;
  urlOptions: Partial<QueryStateOptions> & {
    urlKeys: DataTableConfig["urlKeys"];
  };
  debounceMs: number | undefined;
}

type InitialTableState = Partial<TableState<DataTableFeatures>>;

type ManagedTableOption =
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
  | "manualSorting";

type QueryStateKey =
  | "columnFilters"
  | "globalFilter"
  | "sorting"
  | "pagination"
  | "joinOperator";

type QueryStateInput = Pick<
  QueryStateOptions,
  "history" | "scroll" | "shallow" | "clearOnDefault" | "startTransition"
>;

type BaseDataTableProps<TData extends RowData> = Omit<
  TableOptions<DataTableFeatures, TData>,
  ManagedTableOption
> & {
  mode?: "server" | "client";
  pageCount?: number;
  config?: DataTableConfigInput;
  initialState?: Omit<InitialTableState, QueryStateKey>;
};

type UseDataTableProps<TData extends RowData> = BaseDataTableProps<TData> &
  QueryStateInput & {
    debounceMs?: number;
  };

type UseControlledDataTableProps<TData extends RowData> =
  BaseDataTableProps<TData> & {
    query: DataTableQuery;
    onQueryChange?(query: DataTableQuery): void;
  };

function useDataTable<TData extends RowData>({
  config: configProp,
  columns,
  mode = "server",
  startTransition,
  history = "replace",
  debounceMs = URL_UPDATE_DEBOUNCE_MS,
  clearOnDefault,
  scroll = false,
  shallow = true,
  ...props
}: UseDataTableProps<TData>) {
  const isServer = mode === "server";
  const { config, builtConfig } = useConfig(configProp, columns);
  const store = useUrlQueryStore({
    config,
    urlOptions: {
      urlKeys: config.urlKeys,
      history,
      scroll,
      shallow: isServer ? shallow : true,
      clearOnDefault,
      startTransition,
    },
    debounceMs: isServer && !shallow ? debounceMs : undefined,
  });

  return useDataTableCore({
    ...props,
    configProp,
    config,
    builtConfig,
    columns,
    mode,
    store,
  });
}

function useControlledDataTable<TData extends RowData>({
  config: configProp,
  columns,
  mode = "server",
  query,
  onQueryChange,
  ...props
}: UseControlledDataTableProps<TData>) {
  const { config, builtConfig } = useConfig(configProp, columns);
  const store = useControlledQueryStore({
    config,
    query,
    onQueryChange,
  });

  return useDataTableCore({
    ...props,
    configProp,
    config,
    builtConfig,
    columns,
    mode,
    store,
  });
}

type UseDataTableQueryProps<
  TData extends RowData,
  TQuery extends DataTableQuery,
> = QueryStateInput & {
  config?: DataTableConfigInput & { parse?(search: never): TQuery };
  columns?: TableOptions<DataTableFeatures, TData>["columns"];
  debounceMs?: number;
};

type UseControlledDataTableQueryProps<
  TData extends RowData,
  TQuery extends DataTableQuery,
> = {
  config?: DataTableConfigInput & { parse?(search: never): TQuery };
  columns?: TableOptions<DataTableFeatures, TData>["columns"];
  query: TQuery;
  onQueryChange?: (query: NoInfer<TQuery>) => void;
  debounceMs?: number;
};

function useDataTableQuery<
  TData extends RowData,
  TQuery extends DataTableQuery = DataTableQuery,
>({
  config: configProp,
  columns = [],
  debounceMs = URL_UPDATE_DEBOUNCE_MS,
  history = "replace",
  scroll = false,
  shallow = true,
  clearOnDefault,
  startTransition,
}: UseDataTableQueryProps<TData, TQuery>) {
  const { config } = useConfig(configProp, columns);
  const store = useUrlQueryStore({
    config,
    urlOptions: {
      urlKeys: config.urlKeys,
      history,
      scroll,
      shallow,
      clearOnDefault,
      startTransition,
    },
    debounceMs: shallow ? undefined : debounceMs,
  });

  return useDataTableQueryCore<TQuery>(store, debounceMs);
}

function useControlledDataTableQuery<
  TData extends RowData,
  TQuery extends DataTableQuery = DataTableQuery,
>({
  config: configProp,
  columns = [],
  query,
  onQueryChange,
  debounceMs = URL_UPDATE_DEBOUNCE_MS,
}: UseControlledDataTableQueryProps<TData, TQuery>) {
  const { config } = useConfig(configProp, columns);
  const store = useControlledQueryStore({
    config,
    query,
    onQueryChange:
      onQueryChange as ControlledQueryStoreOptions["onQueryChange"],
  });

  return useDataTableQueryCore<TQuery>(store, debounceMs);
}

interface DataTableCoreProps<TData extends RowData> extends Omit<
  BaseDataTableProps<TData>,
  "config" | "mode"
> {
  configProp: DataTableConfigInput | undefined;
  config: Omit<DataTableConfig, "parse">;
  builtConfig: Omit<DataTableConfig, "parse"> | undefined;
  mode: "server" | "client";
  store: QueryStore;
}

function useDataTableCore<TData extends RowData>({
  configProp,
  config,
  builtConfig,
  columns,
  mode,
  data,
  pageCount,
  rowCount,
  hasNextPage,
  loadMore,
  status,
  getRowId,
  initialState,
  store,
  ...props
}: DataTableCoreProps<TData>) {
  const isServer = mode === "server";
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

  const hasInlineColumns =
    configProp !== undefined && !builtConfig && "columns" in configProp;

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

  const { query, setQuery } = store;
  const { sorting, joinOperator, perPage } = query;

  const knownPageCount = isServer
    ? (pageCount ??
      (rowCount === undefined ? undefined : Math.ceil(rowCount / perPage)))
    : undefined;
  const isSettled = status === undefined || status === "idle";
  const lastPage =
    isSettled && knownPageCount !== undefined && knownPageCount >= 0
      ? Math.max(knownPageCount, 1)
      : Number.POSITIVE_INFINITY;
  const page = Math.min(query.page, lastPage);

  const pagination = React.useMemo<PaginationState>(
    () => ({ pageIndex: page - 1, pageSize: perPage }),
    [page, perPage],
  );

  const setQueryRef = useValueAsRef(setQuery);

  React.useEffect(() => {
    if (query.page === page) return;
    setQueryRef.current({ page });
  }, [query.page, page, setQueryRef]);

  const getNextPagination = useChainedUpdate(pagination);

  function onPaginationChange(updater: Updater<PaginationState>) {
    const next = getNextPagination(updater);
    if (
      next.pageIndex === pagination.pageIndex &&
      next.pageSize === pagination.pageSize
    ) {
      return;
    }
    setQuery({
      page:
        next.pageIndex === pagination.pageIndex
          ? undefined
          : next.pageIndex + 1,
      perPage:
        next.pageSize === pagination.pageSize ? undefined : next.pageSize,
    });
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
      { resetsPage: true, isDebounced: true, isClearing: value === "" },
    );
  }

  const queryFilters = query.filters;
  const filtersKey = getColumnFiltersKey(queryFilters);

  const [filtersDraft, setFiltersDraft] = React.useState<FiltersDraft | null>(
    null,
  );
  const columnFilters =
    filtersDraft?.filtersKey === filtersKey
      ? filtersDraft.filters
      : queryFilters;

  const getNextColumnFilters = useChainedUpdate(columnFilters);

  function onColumnFiltersChange(updater: Updater<ColumnFiltersState>) {
    const filters = getNextColumnFilters(updater);
    const activeFilters = getActiveFilters(asFilterItems(filters)).filter(
      (filter) => Object.hasOwn(filterVariants, filter.id),
    );
    const nextFiltersKey = getColumnFiltersKey(activeFilters);

    setFiltersDraft({ filters, filtersKey: nextFiltersKey });
    if (
      nextFiltersKey === filtersKey &&
      getFilterColumnOrder(activeFilters) === getFilterColumnOrder(queryFilters)
    ) {
      return;
    }

    setQuery(
      { filters: activeFilters },
      {
        resetsPage: true,
        isDebounced: true,
        isClearing: activeFilters.length < queryFilters.length,
      },
    );
  }

  const shown = useRowsOnError({ data, rowCount, status });
  const rows =
    loadMore && getRowId ? getUniqueRows(shown.data, getRowId) : shown.data;

  const table = useTable(
    {
      ...props,
      data: rows,
      getRowId,
      features: dataTableFeatures,
      columns: tableColumns,
      enableGlobalFilter,
      pageSizeOptions,
      initialState: initialTableState,
      pageCount: isServer
        ? (pageCount ??
          (shown.rowCount !== undefined
            ? undefined
            : hasNextPage === false
              ? page
              : -1))
        : undefined,
      rowCount: shown.rowCount,
      hasNextPage,
      loadMore,
      status: status ?? "idle",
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

function useDataTableQueryCore<TQuery extends DataTableQuery>(
  { query, setQuery }: QueryStore,
  debounceMs: number,
) {
  const onQueryChange = useStableCallback((next: TQuery) => {
    setQuery(next, {
      isDebounced: getIsTypedChange(query, next),
      isClearing: getIsClearingChange(query, next),
    });
  });

  const debouncedQuery = useDebouncedQuery(query, debounceMs);

  return {
    query: query as TQuery,
    debouncedQuery: debouncedQuery as TQuery,
    onQueryChange,
  };
}

function useDebouncedQuery(query: DataTableQuery, debounceMs: number) {
  const [settledQuery, setSettledQuery] = React.useState(query);
  const timeout = useTimeout();
  const isTyping =
    settledQuery !== query && getIsTypedChange(settledQuery, query);

  if (!isTyping && settledQuery !== query) setSettledQuery(query);

  React.useEffect(() => {
    if (!isTyping) return;
    timeout.start(debounceMs, () => setSettledQuery(query));
    return timeout.clear;
  }, [isTyping, query, debounceMs, timeout]);

  return isTyping ? settledQuery : query;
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

function useControlledQueryStore({
  query: queryProp,
  onQueryChange,
  config,
}: ControlledQueryStoreOptions): QueryStore {
  const query = useStableQuery(queryProp);
  const pendingRef = React.useRef<{
    base: DataTableQuery;
    next: DataTableQuery;
  } | null>(null);

  function setQuery(
    patch: Partial<DataTableQuery>,
    options: QueryUpdateOptions = {},
  ) {
    const pending = pendingRef.current;
    const base = pending?.base === query ? pending.next : query;
    const next = mergeQuery(
      base,
      patch.filters
        ? {
            ...patch,
            filters: normalizeColumnFilters(
              patch.filters,
              config.filterVariants,
            ),
          }
        : patch,
      options,
    );
    pendingRef.current = { base: query, next };
    onQueryChange?.(next);
  }

  return { query, setQuery };
}

function useUrlQueryStore({
  config,
  urlOptions,
  debounceMs,
}: UrlQueryStoreOptions): QueryStore {
  const [{ page, perPage, sort, joinOperator, search }, setQueryState] =
    useQueryStates(config.stateParsers, urlOptions);
  const [filterParams, setFilterParams] = useQueryStates(
    config.filterParsers,
    urlOptions,
  );
  const { filterableIds, urlFilters } = useUrlFilters(config, filterParams);

  const query = useStableQuery({
    page,
    perPage,
    sorting: sort,
    filters: urlFilters,
    joinOperator,
    globalFilter: config.enableGlobalFilter ? search : "",
  });

  function setQuery(
    patch: Partial<DataTableQuery>,
    options: QueryUpdateOptions = {},
  ) {
    const updateOptions =
      options.isDebounced && debounceMs !== undefined && !options.isClearing
        ? { limitUrlUpdates: debounce(debounceMs) }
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
  }

  return { query, setQuery };
}

function useConfig<TData extends RowData>(
  configProp: DataTableConfigInput | undefined,
  columns: TableOptions<DataTableFeatures, TData>["columns"],
) {
  const builtConfig = getIsDataTableConfig(configProp) ? configProp : undefined;
  const configInputKey = builtConfig
    ? ""
    : getConfigInputKey(columns, configProp);
  const config = React.useMemo(
    () => builtConfig ?? createConfigFromInputKey(configInputKey),
    [builtConfig, configInputKey],
  );

  return { config, builtConfig };
}

function useUrlFilters(
  {
    filterVariants,
    urlKeys,
  }: Pick<DataTableConfig, "filterVariants" | "urlKeys">,
  filterParams: Partial<Record<string, unknown>>,
) {
  const filterableIds = React.useMemo(
    () => Object.keys(filterVariants),
    [filterVariants],
  );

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

  return { filterableIds, urlFilters };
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

function mergeQuery(
  query: DataTableQuery,
  patch: Partial<DataTableQuery>,
  { resetsPage }: QueryUpdateOptions,
): DataTableQuery {
  return {
    ...query,
    ...patch,
    page: resetsPage ? 1 : (patch.page ?? query.page),
    perPage: patch.perPage ?? query.perPage,
  };
}

interface ShownRows<TData> {
  data: readonly TData[];
  rowCount: number | undefined;
}

interface RowsSnapshot<TData> extends ShownRows<TData> {
  status: DataStatus | undefined;
}

function useRowsOnError<TData>({
  data,
  rowCount,
  status,
}: RowsSnapshot<TData>): ShownRows<TData> {
  const [snapshot, setSnapshot] = React.useState<RowsSnapshot<TData>>({
    data,
    rowCount,
    status,
  });
  if (status !== snapshot.status) {
    setSnapshot(
      status === "error" ? { ...snapshot, status } : { data, rowCount, status },
    );
  }
  return status === "error" && data.length === 0
    ? snapshot
    : { data, rowCount };
}

const uniqueRowsCache = new WeakMap<object, readonly unknown[]>();

function getUniqueRows<TData>(
  data: readonly TData[],
  getRowId: (row: TData, index: number) => string,
): readonly TData[] {
  const cached = uniqueRowsCache.get(data);
  if (cached) return cached as readonly TData[];

  const ids = new Set<string>();
  const rows = data.filter((row, index) => {
    const id = getRowId(row, index);
    if (ids.has(id)) return false;
    ids.add(id);
    return true;
  });
  const uniqueRows = rows.length === data.length ? data : rows;
  uniqueRowsCache.set(data, uniqueRows);
  return uniqueRows;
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
  useControlledDataTable,
  type UseControlledDataTableProps,
  useControlledDataTableQuery,
  type UseControlledDataTableQueryProps,
  useDataTable,
  type UseDataTableProps,
  useDataTableQuery,
  type UseDataTableQueryProps,
};
