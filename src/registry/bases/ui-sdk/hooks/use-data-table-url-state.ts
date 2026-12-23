import type { Options as QueryStateOptions } from "nuqs";

import { createParser, parseAsNativeArrayOf, useQueryStates } from "nuqs";
import * as React from "react";

import type { ColumnFilterItem } from "@/lib/data-table-types";

import {
  type AnyDataTableConfig,
  type DataTableConfigInternals,
  type DataTableQueryChangeOptions,
  type DataTableQueryState,
  getDataTableConfigInternals,
  type InferDataTableQuery,
} from "@/lib/data-table-config";
import {
  type DataTableCodec,
  getColumnFilters,
  sortColumnFiltersByIds,
} from "@/lib/data-table-parsers";

type UseDataTableUrlStateOptions = Pick<
  QueryStateOptions,
  "history" | "scroll" | "shallow" | "clearOnDefault"
>;

interface DataTableUrlState<
  TConfig extends AnyDataTableConfig,
> extends DataTableQueryState<TConfig> {
  onQueryChange(
    query: InferDataTableQuery<TConfig>,
    options?: DataTableQueryChangeOptions,
  ): Promise<unknown>;
  isPending: boolean;
}

function useDataTableUrlState<TConfig extends AnyDataTableConfig>(
  config: TConfig,
  {
    history = "replace",
    scroll = false,
    shallow = true,
    clearOnDefault,
  }: UseDataTableUrlStateOptions = {},
): DataTableUrlState<TConfig> {
  const rules = getDataTableConfigInternals(config);
  const parsers = React.useMemo(() => createUrlParsers(rules), [rules]);
  const { urlKeys, stateCodecs, filterCodecs, enableGlobalFilter } = rules;
  const [isPending, startTransition] = React.useTransition();
  const [values, setValues] = useQueryStates(parsers, {
    history,
    scroll,
    shallow,
    clearOnDefault,
    startTransition: shallow ? undefined : startTransition,
    urlKeys,
  });

  const locationSearch = React.useSyncExternalStore(
    subscribeToHistory,
    getLocationSearch,
    getServerLocationSearch,
  );

  const filterOrderKey = getFilterOrderKey(rules, locationSearch);
  const filterParamsKey = JSON.stringify(
    Object.entries(filterCodecs).map(([id, codec]) =>
      getFilterValues(values, id).map(codec.serialize),
    ),
  );
  const filters = React.useMemo(() => {
    const params: string[][] = JSON.parse(filterParamsKey);
    const filterValues = Object.fromEntries(
      Object.entries(filterCodecs).map(([id, codec], index) => [
        id,
        (params[index] ?? []).flatMap((raw) => codec.parse(raw) ?? []),
      ]),
    );
    return sortColumnFiltersByIds(
      getColumnFilters(Object.keys(filterCodecs), filterValues),
      JSON.parse(filterOrderKey),
    );
  }, [filterCodecs, filterParamsKey, filterOrderKey]);

  const query = React.useMemo(
    () => ({
      page: values.page,
      perPage: values.perPage,
      sorting: values.sort,
      filters,
      joinOperator: values.joinOperator,
      globalFilter: enableGlobalFilter ? values.search : "",
    }),
    [values, filters, enableGlobalFilter],
  ) as InferDataTableQuery<TConfig>;

  const latestQueryRef = React.useRef(query);
  React.useLayoutEffect(() => {
    latestQueryRef.current = query;
  });

  const onQueryChange = React.useCallback(
    (
      next: InferDataTableQuery<TConfig>,
      options?: DataTableQueryChangeOptions,
    ) => {
      const latest = latestQueryRef.current;
      latestQueryRef.current = next;
      function getChanged<TValue>(
        codec: DataTableCodec<TValue>,
        value: TValue,
        latestValue: TValue,
      ) {
        return codec.eq(value, latestValue) ? undefined : value;
      }
      const filterParams: Record<string, ColumnFilterItem[] | null> = {};
      for (const filter of next.filters) {
        filterParams[filter.id] = [...(filterParams[filter.id] ?? []), filter];
      }
      for (const id of Object.keys(filterCodecs)) filterParams[id] ??= null;
      const params = {
        ...filterParams,
        page: next.page,
        perPage: getChanged(stateCodecs.perPage, next.perPage, latest.perPage),
        sort: getChanged(stateCodecs.sort, next.sorting, latest.sorting),
        joinOperator: getChanged(
          stateCodecs.joinOperator,
          next.joinOperator,
          latest.joinOperator,
        ),
        search: enableGlobalFilter
          ? getChanged(
              stateCodecs.search,
              next.globalFilter,
              latest.globalFilter,
            )
          : undefined,
      };
      return setValues(
        params,
        options?.replace ? { history: "replace" } : undefined,
      );
    },
    [filterCodecs, stateCodecs, enableGlobalFilter, setValues],
  );

  return { config, query, onQueryChange, isPending: !shallow && isPending };
}

function createUrlParsers({
  stateCodecs,
  filterCodecs,
  defaultQuery,
}: DataTableConfigInternals) {
  return {
    ...Object.fromEntries(
      Object.entries(filterCodecs).map(([columnId, codec]) => [
        columnId,
        parseAsNativeArrayOf(createParser(codec)),
      ]),
    ),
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
  };
}

function getFilterOrderKey(
  { filterCodecs, urlKeys }: DataTableConfigInternals,
  search: string,
) {
  const idsByUrlKey = new Map(
    Object.keys(filterCodecs).map((id) => [urlKeys[id], id]),
  );
  const urlKeyOrder = new Set(new URLSearchParams(search).keys());
  return JSON.stringify(
    [...urlKeyOrder].flatMap((key) => idsByUrlKey.get(key) ?? []),
  );
}

function getFilterValues(
  values: Record<string, unknown>,
  id: string,
): ColumnFilterItem[] {
  const value = values[id];
  return Array.isArray(value) ? value : [];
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

export {
  type DataTableUrlState,
  useDataTableUrlState,
  type UseDataTableUrlStateOptions,
};
