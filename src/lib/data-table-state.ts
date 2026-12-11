import * as React from "react";

import type {
  DataTableColumnConfigs,
  DataTableQuery,
  FilterVariant,
} from "@/lib/data-table-types";

import {
  type AnyDataTableConfig,
  getDataTableConfigInternals,
} from "@/lib/data-table-config";
import {
  getColumnFiltersKey,
  normalizeColumnFilters,
  sortColumnFiltersByIds,
} from "@/lib/data-table-parsers";

const storeKey = Symbol("dataTableStore");

export type DataTableMode = "server" | "client";

export interface QueryUpdateOptions {
  resetsPage?: boolean;
  isTyped?: boolean;
  isClearing?: boolean;
}

export interface DataTableQueryRules {
  columns: DataTableColumnConfigs | undefined;
  filterVariants: Record<string, FilterVariant>;
  enableGlobalFilter: boolean;
  pageSizeOptions: readonly number[];
  defaultQuery: DataTableQuery;
}

export interface DataTableStore {
  rules: DataTableQueryRules;
  mode: DataTableMode;
  query: DataTableQuery;
  setQuery: (
    patch: Partial<DataTableQuery>,
    options?: QueryUpdateOptions,
  ) => void;
  isPending: boolean;
}

export interface DataTableState<
  TQuery extends DataTableQuery = DataTableQuery,
  TMode extends DataTableMode = "server",
> {
  readonly query: TQuery;
  setQuery(update: Partial<TQuery>): void;
  readonly [storeKey]: DataTableStore & {
    readonly modeType?: (mode: TMode) => TMode;
  };
}

export function getDataTableStore(state: {
  readonly [storeKey]: DataTableStore;
}): DataTableStore {
  return state[storeKey];
}

export function getConfigRules(
  config: AnyDataTableConfig,
): DataTableQueryRules {
  return getDataTableConfigInternals(config);
}

export function useLocalDataTableStore(
  rules: DataTableQueryRules,
  mode: DataTableMode,
  initialQuery?: Partial<DataTableQuery>,
): DataTableStore {
  const [query, setLocalQuery] = React.useState<DataTableQuery>(() => {
    const query: DataTableQuery = { ...rules.defaultQuery, ...initialQuery };
    return {
      ...query,
      filters: normalizeColumnFilters(query.filters, rules.filterVariants),
    };
  });

  const { filterVariants } = rules;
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

  return { rules, mode, query, setQuery, isPending: false };
}

export function useDataTableStateFromStore<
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

  const { rules, mode, query, setQuery: setStoreQuery, isPending } = store;
  const debouncedQuery = isDebouncing ? settledQuery : query;
  // Filter order follows the URL for the toolbar, but a reorder alone must not change the fetch key.
  const publicQuery = useStableQuery({
    ...debouncedQuery,
    filters: sortColumnFiltersByIds(
      debouncedQuery.filters,
      Object.keys(rules.filterVariants),
    ),
  });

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
      query: publicQuery,
      setQuery,
      [storeKey]: {
        rules,
        mode,
        query,
        isPending,
        setQuery(patch, options) {
          setIsOutsideChange(false);
          setStoreQuery(patch, options);
        },
      } satisfies DataTableStore,
    }),
    [rules, mode, query, isPending, publicQuery, setQuery, setStoreQuery],
  );
  return state as unknown as DataTableState<TQuery, TMode>;
}

export function useStableQuery({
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
