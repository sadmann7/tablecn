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
  DataTableFacets,
  DataTableQuery,
  DataTableStatus,
  FilterVariant,
  JoinOperator,
} from "@/lib/data-table-types";

import {
  type AnyDataTableConfig,
  applyColumnConfig,
  applyColumnFacet,
  applyLocalColumnRules,
  type DataTableConfigInternals,
  type DataTableConfigRow,
  type DataTableQueryChangeOptions,
  type DataTableQueryState,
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
  getRowFacets,
} from "@/lib/data-table-utils";

const TYPING_DEBOUNCE_MS = 300;
const SETTLE_MS = 800;
const TYPED_VARIANTS = new Set<FilterVariant | undefined>(["text", "number"]);
const EMPTY_ROWS: never[] = [];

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
  | "status";

type DataTableBaseProps<TData extends RowData> = Omit<
  TableOptions<DataTableFeatures, TData>,
  ManagedTableOption
> & {
  data: readonly TData[] | undefined;
  isFetching?: boolean;
};

type FacetColumnId<TConfig extends AnyDataTableConfig> =
  InferDataTableQuery<TConfig>["filters"][number]["id"];

interface LocalQueryProps {
  queryState?: undefined;
  mode?: undefined;
  rowCount?: undefined;
  facets?: DataTableFacets | true;
  enableGlobalFilter?: boolean;
  pageSizeOptions?: readonly number[];
  initialState?: InitialTableState;
}

interface ControlledQueryProps<
  TData extends RowData,
  TConfig extends AnyDataTableConfig,
> {
  queryState: DataTableQueryState<TConfig> & {
    config: DataTableConfigRow<NoInfer<TData>>;
  };
  enableGlobalFilter?: never;
  pageSizeOptions?: never;
  initialState?: Omit<InitialTableState, QueryStateKey>;
}

type UseDataTableProps<
  TData extends RowData,
  TConfig extends AnyDataTableConfig = AnyDataTableConfig<TData>,
> = DataTableBaseProps<TData> &
  (
    | LocalQueryProps
    | (ControlledQueryProps<TData, TConfig> & {
        mode?: "server";
        rowCount?: number;
        facets?: DataTableFacets<FacetColumnId<TConfig>>;
      })
    | (ControlledQueryProps<TData, TConfig> & {
        mode: "client";
        rowCount?: never;
        facets?: DataTableFacets<FacetColumnId<TConfig>> | true;
      })
  );

interface PendingQuery {
  query: DataTableQuery;
  key: string;
  baseKey: string | null;
  sentQuery: DataTableQuery;
  sentKeys: string[];
  isSent: boolean;
  isAnswered: boolean;
  answer: Promise<unknown> | null;
}

interface QueryChangeKind {
  isTyped?: boolean;
  isReorder?: boolean;
  isReplace?: boolean;
}

interface SettledRows {
  data: unknown;
  queryKey: string;
}

interface FiltersDraft {
  filters: ColumnFiltersState;
  queryFiltersKey: string;
}

function useDataTable<
  TData extends RowData,
  TConfig extends AnyDataTableConfig = AnyDataTableConfig<TData>,
>({
  queryState,
  mode,
  rowCount,
  facets,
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
  const queryProp = queryState?.query;
  const rules = queryState
    ? getDataTableConfigInternals(queryState.config)
    : undefined;
  const isManual = rules !== undefined && mode !== "client";
  const configColumns = rules?.columns;

  const [rowFacets, setRowFacets] = React.useState<DataTableFacets>();
  const columnFacets = facets === true ? rowFacets : facets;

  const ruledColumns = React.useMemo(
    () =>
      configColumns
        ? columns.map((column) => applyColumnConfig(column, configColumns))
        : columns.map(applyLocalColumnRules),
    [columns, configColumns],
  );
  const tableColumns = React.useMemo(
    () =>
      columnFacets
        ? ruledColumns.map((column) => applyColumnFacet(column, columnFacets))
        : ruledColumns,
    [ruledColumns, columnFacets],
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

  const initialTableState: InitialTableState | undefined = rules
    ? {
        ...initialState,
        sorting: rules.defaultQuery.sorting,
        pagination: { pageIndex: 0, pageSize: rules.defaultQuery.perPage },
        joinOperator: rules.defaultQuery.joinOperator,
      }
    : initialState;

  const queryKey = queryProp ? getQueryKey(queryProp) : "";
  const [pending, setPending] = React.useState<PendingQuery | null>(null);
  if (pending && queryProp && pending.baseKey !== queryKey) {
    setPending(getCommittedPending(pending, queryProp, queryKey));
  }
  const activePending = pending?.baseKey === queryKey ? pending : null;
  const pendingQuery =
    activePending && activePending.key !== queryKey
      ? activePending.query
      : null;
  const typingQuery =
    activePending && !activePending.isSent ? activePending.query : null;
  const settlingPending =
    activePending?.isSent && activePending.isAnswered && !activePending.answer
      ? activePending
      : null;
  const isAwaitingRows =
    pendingQuery !== null &&
    (typingQuery !== null ||
      settlingPending !== null ||
      !!activePending?.answer);
  const query: DataTableQuery | undefined = pendingQuery ?? queryProp;

  const latestPendingRef = React.useRef<PendingQuery | null>(null);
  const latestFiltersRef = React.useRef<ColumnFiltersState | null>(null);
  const movedFromRef = React.useRef<string | null>(null);
  const settledRowsRef = React.useRef<SettledRows | null>(null);

  function sendPending(
    pending: PendingQuery,
    options?: DataTableQueryChangeOptions,
  ) {
    const sentPending = getSentPending(pending);
    latestPendingRef.current = sentPending;
    setPending(sentPending);

    const answer = queryState?.onQueryChange(
      sentPending.query as InferDataTableQuery<TConfig>,
      options,
    );
    if (!(answer instanceof Promise)) return;
    // The table handles a rejection below, so this reports one the app missed.
    void answer.then();

    const awaitingPending = { ...sentPending, answer };
    if (latestPendingRef.current === sentPending) {
      latestPendingRef.current = awaitingPending;
    }
    setPending((current) =>
      current === sentPending ? awaitingPending : current,
    );
  }

  const syncRef = React.useRef({ sendPending, activePending });
  React.useLayoutEffect(() => {
    syncRef.current = { sendPending, activePending };
    latestPendingRef.current = null;
    latestFiltersRef.current = null;
  });

  React.useEffect(() => {
    if (!typingQuery) return;
    const timer = setTimeout(() => {
      const { sendPending, activePending } = syncRef.current;
      if (latestPendingRef.current) return;
      if (activePending?.query !== typingQuery) return;
      sendPending(activePending);
    }, TYPING_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [typingQuery]);

  React.useEffect(() => {
    if (!activePending?.answer) return;
    let isCurrent = true;
    function onSettled() {
      if (!isCurrent) return;
      React.startTransition(() => {
        setPending((current) =>
          current && current === activePending
            ? getSettledPending(current)
            : current,
        );
      });
    }
    activePending.answer.then(onSettled, onSettled);
    return () => {
      isCurrent = false;
    };
  }, [activePending]);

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

  function getLatestQuery(current: DataTableQuery) {
    return latestPendingRef.current?.query ?? current;
  }

  function updateQuery(
    current: DataTableQuery,
    patch: Partial<DataTableQuery>,
    {
      isTyped = false,
      isReorder = false,
      isReplace = false,
    }: QueryChangeKind = {},
  ) {
    if (!isReplace) movedFromRef.current = null;
    const previous = latestPendingRef.current ?? activePending;
    const latest = getLatestQuery(current);
    const next = mergeQuery(latest, patch);
    const nextKey = getQueryKey(next);
    if (nextKey === getQueryKey(latest) && !isReorder) return;
    const isAtTarget = nextKey === getTargetKey(previous, queryKey);
    const nextPending: PendingQuery = {
      query: next,
      key: nextKey,
      baseKey: queryKey,
      sentQuery: previous?.sentQuery ?? current,
      sentKeys: previous?.sentKeys ?? [],
      isSent: isAtTarget,
      isAnswered: previous?.isAnswered ?? false,
      answer: previous?.answer ?? null,
    };
    if (isReorder || (!isAtTarget && !isTyped)) {
      sendPending(nextPending, isReplace ? { replace: true } : undefined);
    } else {
      latestPendingRef.current = nextPending;
      setPending(nextPending);
    }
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
      const isRowCountCurrent =
        rowCount !== undefined && getRowsKey(latest) === getRowsKey(current);
      const lastPage = isRowCountCurrent
        ? Math.max(Math.ceil(rowCount / next.pageSize), 1)
        : Number.POSITIVE_INFINITY;
      updateQuery(current, {
        page: Math.min(next.pageIndex + 1, lastPage),
        perPage: next.pageSize,
      });
    }

    function onSortingChange(updater: Updater<SortingState>) {
      const { sorting } = getLatestQuery(current);
      updateQuery(current, { sorting: functionalUpdate(updater, sorting) });
    }

    function onJoinOperatorChange(updater: Updater<JoinOperator>) {
      const { joinOperator } = getLatestQuery(current);
      updateQuery(current, {
        joinOperator: functionalUpdate(updater, joinOperator),
      });
    }

    function onGlobalFilterChange(updater: Updater<unknown>) {
      if (!enableGlobalFilter) return;
      const latest = getLatestQuery(current);
      const value = getGlobalFilterValue(
        functionalUpdate(updater, latest.globalFilter),
      );
      updateQuery(current, { globalFilter: value }, { isTyped: value !== "" });
    }

    function onColumnFiltersChange(updater: Updater<ColumnFiltersState>) {
      const filters = functionalUpdate(
        updater,
        latestFiltersRef.current ?? columnFilters,
      );
      latestFiltersRef.current = filters;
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
      autoResetPageIndex: false,
      manualPagination: isManual,
      manualSorting: isManual,
      manualFiltering: isManual,
    },
    selectTableState,
  );

  if (facets === true && data !== undefined) {
    const nextFacets = getRowFacets(table);
    if (JSON.stringify(nextFacets) !== JSON.stringify(rowFacets)) {
      setRowFacets(nextFacets);
    }
  }

  React.useLayoutEffect(() => {
    if (isManual) {
      if (status !== "idle") {
        settledRowsRef.current = null;
        return;
      }
      // `query` can change before `isFetching` does.
      const shownKey = query ? getQueryKey(query) : "";
      if (settledRowsRef.current?.data !== data) {
        settledRowsRef.current = { data, queryKey: shownKey };
      }
      if (settledRowsRef.current?.queryKey !== shownKey) return;
      if (rowCount === undefined) return;
    } else if (data === undefined || isFetching) return;
    const lastPageIndex = Math.max(table.getPageCount() - 1, 0);
    const hasServerRows = isManual && data?.length !== 0;
    if (hasServerRows || table.state.pagination.pageIndex <= lastPageIndex) {
      if (!pendingQuery) movedFromRef.current = null;
      return;
    }
    if (!query) {
      table.setPageIndex(lastPageIndex);
      return;
    }
    // An app that refuses the move isn't asked again until something changes.
    const moveKey = `${queryKey}:${lastPageIndex}`;
    if (movedFromRef.current === moveKey) return;
    movedFromRef.current = moveKey;
    updateQuery(query, { page: lastPageIndex + 1 }, { isReplace: true });
  });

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
  const next = { ...query, ...patch };
  const resetsPage =
    patch.page === undefined && getRowsKey(next) !== getRowsKey(query);
  return resetsPage ? { ...next, page: 1 } : next;
}

function getQueryKey(query: DataTableQuery) {
  return JSON.stringify([query.page, query.perPage, getRowsKey(query)]);
}

function getRowsKey(query: DataTableQuery) {
  return JSON.stringify([
    query.sorting,
    query.joinOperator,
    query.globalFilter,
    getColumnFiltersKey(query.filters),
  ]);
}

function getTargetKey(pending: PendingQuery | null, queryKey: string) {
  return pending?.sentKeys.at(-1) ?? queryKey;
}

function getSentPending(pending: PendingQuery): PendingQuery {
  return {
    ...pending,
    sentQuery: pending.query,
    sentKeys: [...pending.sentKeys, pending.key],
    isSent: true,
    answer: null,
  };
}

function getSettledPending(pending: PendingQuery): PendingQuery | null {
  if (pending.isSent) return null;
  return {
    ...pending,
    baseKey: null,
    sentKeys: [],
    isAnswered: false,
    answer: null,
  };
}

function getCommittedPending(
  pending: PendingQuery,
  query: DataTableQuery,
  queryKey: string,
): PendingQuery | null {
  const index = pending.sentKeys.indexOf(queryKey);
  const isSettled = pending.baseKey === null;
  const isOutsideChange =
    index === -1 &&
    !pending.isSent &&
    pending.answer !== null &&
    pending.sentKeys.length === 0;
  if (isSettled || isOutsideChange) {
    return getRebasedPending(pending, query, queryKey);
  }
  const isAtBase = pending.isSent && pending.key === pending.baseKey;
  if (index === -1 && (!pending.answer || isAtBase)) return null;
  const sentKeys = pending.sentKeys.slice(index + 1);
  if (sentKeys.length === 0 && pending.isSent) return null;
  return {
    ...pending,
    baseKey: queryKey,
    sentKeys,
    isAnswered: sentKeys.length > 0,
  };
}

function getRebasedPending(
  pending: PendingQuery,
  query: DataTableQuery,
  queryKey: string,
): PendingQuery | null {
  const { sentQuery, query: typedQuery } = pending;
  const next = mergeQuery(query, {
    filters: getRebasedFilters(sentQuery.filters, typedQuery.filters, query),
    globalFilter:
      typedQuery.globalFilter === sentQuery.globalFilter
        ? query.globalFilter
        : typedQuery.globalFilter,
    ...(typedQuery.page !== sentQuery.page && { page: typedQuery.page }),
  });
  const key = getQueryKey(next);
  if (key === queryKey) return null;
  return {
    ...pending,
    query: next,
    key,
    baseKey: queryKey,
    sentQuery: query,
  };
}

function getRebasedFilters(
  sentFilters: ColumnFilterItem[],
  typedFilters: ColumnFilterItem[],
  { filters }: DataTableQuery,
) {
  if (getColumnFiltersKey(sentFilters) === getColumnFiltersKey(filters)) {
    return typedFilters;
  }
  const typedIds = new Set(getChangedFilterIds(sentFilters, typedFilters));
  return [
    ...filters.filter((filter) => !typedIds.has(filter.id)),
    ...typedFilters.filter((filter) => typedIds.has(filter.id)),
  ];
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

export { useDataTable, type UseDataTableProps };
