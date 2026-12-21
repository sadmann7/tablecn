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
import * as React from "react";

import type {
  ColumnFilterItem,
  DataTableQuery,
  DataTableStatus,
  FilterVariant,
  JoinOperator,
} from "@/lib/data-table-types";

import {
  type AnyDataTableConfig,
  applyColumnConfig,
  applyLocalColumnRules,
  type DataTableConfigInternals,
  getColumnRuleWarnings,
  getDataTableConfigInternals,
  type InferDataTableQuery,
} from "@/lib/data-table-config";
import {
  type DataTableFeatures,
  dataTableFeatures,
} from "@/lib/data-table-features";
import { getColumnFiltersKey } from "@/lib/data-table-parsers";
import {
  asFilterItems,
  DEFAULT_PAGE_SIZE_OPTIONS,
  getActiveFilters,
} from "@/lib/data-table-utils";

const TYPING_DEBOUNCE_MS = 300;
const SETTLE_MS = 800;
const TYPED_VARIANTS = new Set<FilterVariant | undefined>(["text", "number"]);
const EMPTY_ROWS: readonly never[] = [];

interface DataTableAsyncProps {
  isFetching?: boolean;
  error?: unknown;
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

interface LocalQueryProps {
  config?: undefined;
  query?: undefined;
  onQueryChange?: undefined;
  mode?: undefined;
  rowCount?: undefined;
  enableGlobalFilter?: boolean;
  pageSizeOptions?: readonly number[];
  initialState?: InitialTableState;
}

interface ControlledQueryProps<TConfig extends AnyDataTableConfig> {
  config: TConfig;
  query: InferDataTableQuery<TConfig>;
  onQueryChange(query: InferDataTableQuery<TConfig>): void;
  enableGlobalFilter?: never;
  pageSizeOptions?: never;
  initialState?: Omit<InitialTableState, QueryStateKey>;
}

type UseDataTableProps<
  TData extends RowData,
  TConfig extends AnyDataTableConfig = AnyDataTableConfig,
> = DataTableBaseProps<TData> &
  (
    | LocalQueryProps
    | (ControlledQueryProps<TConfig> & {
        mode?: "server";
        rowCount?: number;
      })
    | (ControlledQueryProps<TConfig> & {
        mode: "client";
        rowCount?: never;
      })
  );

interface PendingQuery {
  query: DataTableQuery;
  key: string;
  baseKey: string;
  sentKeys: string[];
  isSent: boolean;
  isAnswered: boolean;
}

interface QueryChangeKind {
  isTyped?: boolean;
  isReorder?: boolean;
}

interface FiltersDraft {
  filters: ColumnFiltersState;
  queryFiltersKey: string;
}

function useDataTable<
  TData extends RowData,
  TConfig extends AnyDataTableConfig = AnyDataTableConfig,
>({
  config,
  query: queryProp,
  onQueryChange,
  mode,
  rowCount,
  data,
  isFetching = false,
  error,
  onRetry,
  columns,
  initialState,
  enableGlobalFilter = false,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  ...props
}: UseDataTableProps<TData, TConfig>) {
  const rules = config ? getDataTableConfigInternals(config) : undefined;
  const isManual = rules !== undefined && mode !== "client";
  const configColumns = rules?.columns;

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

  const [initialTableState] = React.useState<InitialTableState | undefined>(
    () =>
      rules
        ? {
            ...initialState,
            sorting: rules.defaultQuery.sorting,
            pagination: { pageIndex: 0, pageSize: rules.defaultQuery.perPage },
            joinOperator: rules.defaultQuery.joinOperator,
          }
        : initialState,
  );

  const queryKey = queryProp ? getQueryKey(queryProp) : "";
  const [pending, setPending] = React.useState<PendingQuery | null>(null);
  if (pending && pending.baseKey !== queryKey) {
    setPending(getCommittedPending(pending, queryKey));
  }
  const activePending = pending?.baseKey === queryKey ? pending : null;
  const pendingQuery =
    activePending && activePending.key !== queryKey
      ? activePending.query
      : null;
  const typingQuery =
    activePending && !activePending.isSent ? activePending.query : null;
  // A commit for an earlier change can't be told apart from the app's final
  // answer, so the table waits a moment for a newer commit before it follows.
  const settlingPending =
    activePending?.isSent && activePending.isAnswered ? activePending : null;
  const isAwaitingRows =
    pendingQuery !== null && (typingQuery !== null || settlingPending !== null);
  const query: DataTableQuery | undefined = pendingQuery ?? queryProp;

  const syncRef = React.useRef({ onQueryChange, activePending, queryKey });
  React.useLayoutEffect(() => {
    syncRef.current = { onQueryChange, activePending, queryKey };
  });

  React.useEffect(() => {
    if (!typingQuery) return;
    const timer = setTimeout(() => {
      const { onQueryChange, activePending, queryKey } = syncRef.current;
      if (activePending?.query !== typingQuery) return;
      const isSent =
        activePending.key === getTargetKey(activePending, queryKey);
      setPending({
        ...activePending,
        isSent: true,
        sentKeys: isSent
          ? activePending.sentKeys
          : [...activePending.sentKeys, activePending.key],
      });
      if (!isSent) {
        onQueryChange?.(typingQuery as InferDataTableQuery<TConfig>);
      }
    }, TYPING_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [typingQuery]);

  React.useEffect(() => {
    if (!settlingPending || isFetching) return;
    const timer = setTimeout(() => {
      setPending((current) => (current === settlingPending ? null : current));
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [settlingPending, isFetching]);

  const hasError = error !== undefined && error !== null;
  const status = getDataTableStatus({
    hasData: data !== undefined,
    isFetching: isFetching || (isManual && isAwaitingRows),
    hasError,
  });

  const perPage = query?.perPage ?? 0;
  const page = query?.page ?? 1;
  const pagination = React.useMemo<PaginationState>(
    () => ({ pageIndex: page - 1, pageSize: perPage }),
    [page, perPage],
  );

  const queryFilters = query?.filters ?? [];
  const queryFiltersKey = getColumnFiltersKey(queryFilters);
  const [filtersDraft, setFiltersDraft] = React.useState<FiltersDraft | null>(
    null,
  );
  const columnFilters =
    filtersDraft?.queryFiltersKey === queryFiltersKey
      ? filtersDraft.filters
      : queryFilters;
  const getNextColumnFilters = useChainedUpdate(columnFilters);

  const latestRef = React.useRef<{
    base: DataTableQuery;
    next: DataTableQuery;
    pending: PendingQuery | null;
  } | null>(null);

  React.useLayoutEffect(() => {
    if (latestRef.current?.base !== query) latestRef.current = null;
  });

  function getLatestQuery(current: DataTableQuery) {
    const latest = latestRef.current;
    return latest?.base === current ? latest.next : current;
  }

  function updateQuery(
    current: DataTableQuery,
    patch: Partial<DataTableQuery>,
    { isTyped = false, isReorder = false }: QueryChangeKind = {},
  ) {
    const latest = latestRef.current;
    const isChained = latest?.base === current;
    const next = mergeQuery(isChained ? latest.next : current, patch);
    const previous = isChained ? latest.pending : activePending;
    const sentKeys = previous?.sentKeys ?? [];
    const nextKey = getQueryKey(next);
    const isAtTarget = nextKey === getTargetKey(previous, queryKey);
    const isSent = isReorder || (!isAtTarget && !isTyped);
    const nextPending: PendingQuery = {
      query: next,
      key: nextKey,
      baseKey: queryKey,
      sentKeys: isSent ? [...sentKeys, nextKey] : sentKeys,
      isSent: isSent || isAtTarget,
      isAnswered: previous?.isAnswered ?? false,
    };
    latestRef.current = { base: current, next, pending: nextPending };
    setPending(nextPending);
    if (isSent) onQueryChange?.(next as InferDataTableQuery<TConfig>);
  }

  function getControlledOptions(
    current: DataTableQuery,
    { filterVariants, enableGlobalFilter }: DataTableConfigInternals,
  ) {
    const globalFilter = enableGlobalFilter ? current.globalFilter : "";

    function onPaginationChange(updater: Updater<PaginationState>) {
      const latest = getLatestQuery(current);
      const next = functionalUpdate(updater, {
        pageIndex: latest.page - 1,
        pageSize: latest.perPage,
      });
      updateQuery(current, {
        page: next.pageIndex + 1,
        perPage: next.pageSize,
      });
    }

    function onSortingChange(updater: Updater<SortingState>) {
      const latest = getLatestQuery(current);
      const sorting = functionalUpdate(updater, latest.sorting);
      if (JSON.stringify(sorting) === JSON.stringify(latest.sorting)) return;
      updateQuery(current, { sorting });
    }

    function onJoinOperatorChange(updater: Updater<JoinOperator>) {
      const latest = getLatestQuery(current);
      const joinOperator = functionalUpdate(updater, latest.joinOperator);
      if (joinOperator === latest.joinOperator) return;
      updateQuery(current, { joinOperator });
    }

    function onGlobalFilterChange(updater: Updater<unknown>) {
      if (!enableGlobalFilter) return;
      const latest = getLatestQuery(current);
      const value = getGlobalFilterValue(
        functionalUpdate(updater, latest.globalFilter),
      );
      if (value === latest.globalFilter) return;
      updateQuery(current, { globalFilter: value }, { isTyped: value !== "" });
    }

    function onColumnFiltersChange(updater: Updater<ColumnFiltersState>) {
      const filters = getNextColumnFilters(updater);
      const activeFilters = getActiveFilters(asFilterItems(filters)).filter(
        (filter) => Object.hasOwn(filterVariants, filter.id),
      );
      const nextFiltersKey = getColumnFiltersKey(activeFilters);
      setFiltersDraft({ filters, queryFiltersKey: nextFiltersKey });

      const latestFilters = getLatestQuery(current).filters;
      const changedIds = getChangedFilterIds(latestFilters, activeFilters);
      const isReorder = changedIds.length === 0;
      if (
        isReorder &&
        getFilterColumnOrder(activeFilters) ===
          getFilterColumnOrder(latestFilters)
      ) {
        return;
      }

      const isTyped =
        !isReorder &&
        activeFilters.length >= latestFilters.length &&
        changedIds.every(
          (id) =>
            TYPED_VARIANTS.has(filterVariants[id]) &&
            getHasSameOperators(latestFilters, activeFilters, id),
        );
      updateQuery(current, { filters: activeFilters }, { isTyped, isReorder });
    }

    return {
      state: {
        pagination,
        sorting: current.sorting,
        columnFilters,
        joinOperator: current.joinOperator,
        globalFilter,
      },
      onPaginationChange,
      onSortingChange,
      onColumnFiltersChange,
      onJoinOperatorChange,
      onGlobalFilterChange,
      autoResetPageIndex: false,
    };
  }

  const table = useTable(
    {
      ...props,
      data: data ?? EMPTY_ROWS,
      features: dataTableFeatures,
      columns: tableColumns,
      enableGlobalFilter: rules ? rules.enableGlobalFilter : enableGlobalFilter,
      pageSizeOptions: rules ? rules.pageSizeOptions : pageSizeOptions,
      initialState: initialTableState,
      status,
      error: hasError ? error : undefined,
      onRetry,
      ...(rules && query ? getControlledOptions(query, rules) : undefined),
      pageCount: isManual
        ? getUnknownTotalPageCount(
            data?.length ?? 0,
            rowCount,
            page,
            perPage,
            status,
          )
        : undefined,
      rowCount: isManual ? rowCount : undefined,
      manualPagination: isManual,
      manualSorting: isManual,
      manualFiltering: isManual,
    },
    selectTableState,
  );

  return { table };
}

interface DataTableStatusInput {
  hasData: boolean;
  isFetching: boolean;
  hasError: boolean;
}

function getDataTableStatus({
  hasData,
  isFetching,
  hasError,
}: DataTableStatusInput): DataTableStatus {
  if (hasError && !isFetching) return "error";
  if (!hasData) return "loading";
  if (isFetching) return "refreshing";
  return "idle";
}

function getUnknownTotalPageCount(
  rowsOnPage: number,
  rowCount: number | undefined,
  page: number,
  perPage: number,
  status: DataTableStatus,
) {
  if (rowCount !== undefined) return undefined;
  return status === "idle" && rowsOnPage < perPage ? page : -1;
}

function mergeQuery(
  query: DataTableQuery,
  patch: Partial<DataTableQuery>,
): DataTableQuery {
  const resetsPage =
    patch.page === undefined &&
    ((patch.filters !== undefined &&
      getColumnFiltersKey(patch.filters) !==
        getColumnFiltersKey(query.filters)) ||
      patch.sorting !== undefined ||
      patch.joinOperator !== undefined ||
      patch.globalFilter !== undefined);
  return {
    ...query,
    ...patch,
    page: resetsPage ? 1 : (patch.page ?? query.page),
  };
}

function getQueryKey(query: DataTableQuery) {
  return JSON.stringify([
    query.page,
    query.perPage,
    query.sorting,
    query.joinOperator,
    query.globalFilter,
    getColumnFiltersKey(query.filters),
  ]);
}

function getTargetKey(pending: PendingQuery | null, queryKey: string) {
  return pending?.sentKeys.at(-1) ?? queryKey;
}

function getCommittedPending(
  pending: PendingQuery,
  queryKey: string,
): PendingQuery | null {
  const index = pending.sentKeys.indexOf(queryKey);
  if (index === -1) return null;
  const sentKeys = pending.sentKeys.slice(index + 1);
  if (sentKeys.length === 0 && pending.isSent) return null;
  return {
    ...pending,
    baseKey: queryKey,
    sentKeys,
    isAnswered: sentKeys.length > 0,
  };
}

function getChangedFilterIds(
  previous: ColumnFilterItem[],
  next: ColumnFilterItem[],
) {
  const ids = new Set([...previous, ...next].map((filter) => filter.id));
  return [...ids].filter(
    (id) =>
      getColumnFiltersKey(previous.filter((filter) => filter.id === id)) !==
      getColumnFiltersKey(next.filter((filter) => filter.id === id)),
  );
}

function getHasSameOperators(
  previous: ColumnFilterItem[],
  next: ColumnFilterItem[],
  id: string,
) {
  const previousOperators = previous
    .filter((filter) => filter.id === id)
    .map((filter) => filter.operator);
  if (previousOperators.length === 0) return true;
  const nextOperators = next
    .filter((filter) => filter.id === id)
    .map((filter) => filter.operator);
  return JSON.stringify(previousOperators) === JSON.stringify(nextOperators);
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
  React.useLayoutEffect(() => {
    if (pendingRef.current?.base !== value) pendingRef.current = null;
  });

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

export { type DataTableAsyncProps, useDataTable, type UseDataTableProps };
