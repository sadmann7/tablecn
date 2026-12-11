import type { Options as QueryStateOptions } from "nuqs";

import {
  createParser,
  debounce,
  parseAsNativeArrayOf,
  useQueryStates,
} from "nuqs";
import * as React from "react";

import type { ColumnFilterItem } from "@/lib/data-table-types";

import {
  type AnyDataTableConfig,
  type DataTableConfigInternals,
  getDataTableConfigInternals,
  type InferDataTableQuery,
} from "@/lib/data-table-config";
import {
  getColumnFilters,
  sortColumnFiltersByIds,
} from "@/lib/data-table-parsers";
import {
  type DataTableMode,
  type DataTableState,
  type DataTableStore,
  useDataTableStateFromStore,
  useStableQuery,
} from "@/lib/data-table-state";

const QUERY_DEBOUNCE_MS = 300;

interface UseDataTableUrlStateOptions<TMode extends DataTableMode> extends Pick<
  QueryStateOptions,
  "history" | "scroll" | "shallow" | "clearOnDefault"
> {
  mode?: TMode;
  debounceMs?: number;
}

function useDataTableUrlState<
  TConfig extends AnyDataTableConfig,
  TMode extends DataTableMode = "server",
>(
  config: TConfig,
  {
    mode = "server" as TMode,
    debounceMs = QUERY_DEBOUNCE_MS,
    history = "replace",
    scroll = false,
    shallow = true,
    clearOnDefault,
  }: UseDataTableUrlStateOptions<TMode> = {},
): DataTableState<InferDataTableQuery<TConfig>, TMode> {
  const rules = getDataTableConfigInternals(config);
  const { stateParsers, filterParsers } = getUrlParsers(rules);
  const isShallow = mode === "client" || shallow;
  const [isPending, startTransition] = React.useTransition();

  const queryStateOptions = {
    history,
    scroll,
    shallow: isShallow,
    clearOnDefault,
    startTransition: isShallow ? undefined : startTransition,
    urlKeys: rules.urlKeys,
  };
  const [{ page, perPage, sort, joinOperator, search }, setQueryState] =
    useQueryStates(stateParsers, queryStateOptions);
  const [filterParams, setFilterParams] = useQueryStates(
    filterParsers,
    queryStateOptions,
  );

  const filterableIds = React.useMemo(
    () => Object.keys(rules.filterVariants),
    [rules.filterVariants],
  );
  const { urlKeys } = rules;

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
    globalFilter: rules.enableGlobalFilter ? search : "",
  });

  const setQuery = React.useCallback<DataTableStore["setQuery"]>(
    (patch, options = {}) => {
      const updateOptions =
        options.isTyped && !options.isClearing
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
    },
    [filterableIds, setFilterParams, setQueryState, debounceMs],
  );

  return useDataTableStateFromStore(
    { rules, mode, query, setQuery, isPending: !isShallow && isPending },
    debounceMs,
  );
}

const urlParsersCache = new WeakMap<
  DataTableConfigInternals,
  ReturnType<typeof createUrlParsers>
>();

function getUrlParsers(rules: DataTableConfigInternals) {
  let parsers = urlParsersCache.get(rules);
  if (!parsers) {
    parsers = createUrlParsers(rules);
    urlParsersCache.set(rules, parsers);
  }
  return parsers;
}

function createUrlParsers({
  stateCodecs,
  filterCodecs,
  defaultQuery,
}: DataTableConfigInternals) {
  return {
    stateParsers: {
      page: createParser(stateCodecs.page).withDefault(defaultQuery.page),
      perPage: createParser(stateCodecs.perPage).withDefault(
        defaultQuery.perPage,
      ),
      sort: createParser(stateCodecs.sort).withDefault(defaultQuery.sorting),
      joinOperator: createParser(stateCodecs.joinOperator).withDefault(
        defaultQuery.joinOperator,
      ),
      search: createParser(stateCodecs.search).withDefault(
        defaultQuery.globalFilter,
      ),
    },
    filterParsers: Object.fromEntries(
      Object.entries(filterCodecs).map(([columnId, codec]) => [
        columnId,
        parseAsNativeArrayOf(createParser(codec)),
      ]),
    ),
  };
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

export { useDataTableUrlState, type UseDataTableUrlStateOptions };
