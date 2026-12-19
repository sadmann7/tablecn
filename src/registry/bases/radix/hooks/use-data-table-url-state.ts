import type { Options as QueryStateOptions } from "nuqs";

import { createParser, parseAsNativeArrayOf, useQueryStates } from "nuqs";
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

type UseDataTableUrlStateOptions = Pick<
  QueryStateOptions,
  "history" | "scroll" | "shallow" | "clearOnDefault"
>;

interface FilterField {
  id: string;
  codec: DataTableConfigInternals["filterCodecs"][string];
}

interface DataTableUrlState<TQuery> {
  query: TQuery;
  onQueryChange: (query: TQuery) => void;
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
): DataTableUrlState<InferDataTableQuery<TConfig>> {
  const rules = getDataTableConfigInternals(config);
  const { parsers, filterFields } = getUrlParsers(rules);
  const { urlKeys, enableGlobalFilter } = rules;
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

  const filterOrderKey = getFilterOrderKey(
    filterFields,
    urlKeys,
    locationSearch,
  );
  const filterParamsKey = JSON.stringify(
    filterFields.map(({ id, codec }) =>
      getFilterValues(values, id).map(codec.serialize),
    ),
  );
  const filters = React.useMemo(() => {
    const params: string[][] = JSON.parse(filterParamsKey);
    const filterValues = Object.fromEntries(
      filterFields.map(({ id, codec }, index) => [
        id,
        (params[index] ?? []).flatMap((raw) => codec.parse(raw) ?? []),
      ]),
    );
    return sortColumnFiltersByIds(
      getColumnFilters(
        filterFields.map(({ id }) => id),
        filterValues,
      ),
      JSON.parse(filterOrderKey),
    );
  }, [filterFields, filterParamsKey, filterOrderKey]);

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

  const onQueryChange = React.useCallback(
    (next: InferDataTableQuery<TConfig>) => {
      const filterParams: Record<string, ColumnFilterItem[] | null> = {};
      for (const filter of next.filters) {
        filterParams[filter.id] = [...(filterParams[filter.id] ?? []), filter];
      }
      for (const { id } of filterFields) filterParams[id] ??= null;
      void setValues({
        ...filterParams,
        page: next.page,
        perPage: next.perPage,
        sort: next.sorting,
        joinOperator: next.joinOperator,
        search: enableGlobalFilter ? next.globalFilter : null,
      });
    },
    [filterFields, enableGlobalFilter, setValues],
  );

  return { query, onQueryChange, isPending: !shallow && isPending };
}

const urlParsersCache = new WeakMap<
  DataTableConfigInternals,
  {
    parsers: ReturnType<typeof createUrlParsers>;
    filterFields: FilterField[];
  }
>();

function getUrlParsers(rules: DataTableConfigInternals) {
  let entry = urlParsersCache.get(rules);
  if (!entry) {
    entry = {
      parsers: createUrlParsers(rules),
      filterFields: Object.entries(rules.filterCodecs).map(([id, codec]) => ({
        id,
        codec,
      })),
    };
    urlParsersCache.set(rules, entry);
  }
  return entry;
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
  filterFields: FilterField[],
  urlKeys: Record<string, string>,
  search: string,
) {
  const idsByUrlKey = new Map(filterFields.map(({ id }) => [urlKeys[id], id]));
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
