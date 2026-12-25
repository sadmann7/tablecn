import { type ColumnDef, type RowData } from "@tanstack/react-table";

import type { DataTableFeatures } from "@/lib/data-table-features";
import type {
  ColumnFilterItem,
  ColumnSortItem,
  DataTableColumnConfig,
  DataTableColumnId,
  DataTableFacets,
  DataTableQuery,
  FilterableColumnId,
  FilterVariant,
  JoinOperator,
  SortableColumnId,
} from "@/lib/data-table-types";

import {
  type DataTableCodec,
  getColumnFilterCodec,
  getColumnFilters,
  getSortingCodec,
} from "@/lib/data-table-parsers";
import {
  DEFAULT_PAGE_SIZE_OPTIONS,
  getColumnId,
  JOIN_OPERATORS,
} from "@/lib/data-table-utils";

const DEFAULT_PAGE_SIZE = 10;

const DATA_TABLE_KEYS = [
  "page",
  "perPage",
  "sort",
  "joinOperator",
  "search",
] as const;

const resolvedKey = Symbol("dataTableConfig");

type DataTableKey = (typeof DATA_TABLE_KEYS)[number];

type ColumnConfigs = Record<string, DataTableColumnConfig>;

type CheckedColumnConfigs<TColumns, TColumnId extends string> = {
  [K in keyof TColumns]: K extends TColumnId
    ? Record<Exclude<keyof TColumns[K], keyof DataTableColumnConfig>, never>
    : `"${K & string}" is not a column of the row type.`;
};

type ConfigQuery<TColumns> = DataTableQuery<
  FilterableColumnId<TColumns>,
  SortableColumnId<TColumns>
>;

export type DataTableSearchInput =
  | URLSearchParams
  | URL
  | string
  | Record<string, string | readonly string[] | undefined>;

export interface DataTableConfigOptions<
  TColumns,
  TColumnId extends string = string,
> {
  id?: string;
  columns: TColumns & CheckedColumnConfigs<TColumns, TColumnId>;
  defaultSorting?: ColumnSortItem<NoInfer<SortableColumnId<TColumns>>>[];
  defaultPageSize?: number;
  pageSizeOptions?: readonly number[];
  defaultJoinOperator?: JoinOperator;
  enableGlobalFilter?: boolean;
}

export interface DataTableStateCodecs {
  page: DataTableCodec<number>;
  perPage: DataTableCodec<number>;
  sort: DataTableCodec<ColumnSortItem[]>;
  joinOperator: DataTableCodec<JoinOperator>;
  search: DataTableCodec<string>;
}

export interface ResolvedConfig {
  columns: ColumnConfigs;
  filterVariants: Record<string, FilterVariant>;
  urlKeys: Record<string, string>;
  defaultQuery: DataTableQuery;
  pageSizeOptions: readonly number[];
  enableGlobalFilter: boolean;
  stateCodecs: DataTableStateCodecs;
  filterCodecs: Record<string, DataTableCodec<ColumnFilterItem>>;
}

declare const rowType: unique symbol;

export interface DataTableConfigRow<TData> {
  [rowType]?: (row: TData) => void;
}

export interface DataTableConfig<
  TData,
  TColumns = ColumnConfigs,
> extends DataTableConfigRow<TData> {
  id: string | undefined;
  defaultQuery: ConfigQuery<TColumns>;
  parse(search: DataTableSearchInput): ConfigQuery<TColumns>;
  serialize(query: Partial<ConfigQuery<TColumns>>): string;
  [resolvedKey]: ResolvedConfig;
}

export interface AnyDataTableConfig<
  TData = never,
> extends DataTableConfigRow<TData> {
  id: string | undefined;
  parse(search: DataTableSearchInput): DataTableQuery;
  [resolvedKey]: ResolvedConfig;
}

export type InferDataTableQuery<
  TConfig extends { parse: (search: never) => unknown },
> = ReturnType<TConfig["parse"]>;

interface VariantFacets {
  select: Record<string, number>;
  number: [min: number, max: number];
}

export type InferDataTableFacets<TConfig> =
  TConfig extends DataTableConfig<infer _TData, infer TColumns>
    ? {
        -readonly [K in keyof TColumns]?: TColumns[K] extends {
          variant?: infer TVariant;
        }
          ? VariantFacets[Extract<TVariant, keyof VariantFacets>]
          : never;
      }
    : DataTableFacets;

export interface DataTableQueryChangeOptions {
  replace?: boolean;
}

export interface DataTableQueryState<TConfig extends AnyDataTableConfig> {
  config: TConfig;
  query: InferDataTableQuery<TConfig>;
  onQueryChange(
    query: InferDataTableQuery<TConfig>,
    options?: DataTableQueryChangeOptions,
  ): unknown;
}

type CreateDataTableConfig<
  TData,
  TColumnId extends string,
> = unknown extends TData
  ? { error: "Name the row type: createDataTableConfig<Task>()" }
  : <const TColumns extends { [K in TColumnId]?: DataTableColumnConfig }>(
      options: DataTableConfigOptions<TColumns, TColumnId>,
    ) => DataTableConfig<TData, TColumns>;

export function createDataTableConfig<
  TData = unknown,
  TComputedId extends string = never,
>() {
  return createConfig as unknown as CreateDataTableConfig<
    TData,
    DataTableColumnId<TData> | TComputedId
  >;
}

export function getResolvedConfig(config: AnyDataTableConfig): ResolvedConfig {
  return config[resolvedKey];
}

export function applyColumnConfig<TData extends RowData>(
  column: ColumnDef<DataTableFeatures, TData>,
  configs: ColumnConfigs,
): ColumnDef<DataTableFeatures, TData> {
  if (getIsGroupColumn(column)) {
    return {
      ...column,
      columns: column.columns.map((child) => applyColumnConfig(child, configs)),
    };
  }

  const columnId = getColumnId(column);
  const config =
    columnId !== undefined && Object.hasOwn(configs, columnId)
      ? configs[columnId]
      : undefined;
  if (!config) {
    return { ...column, enableColumnFilter: false, enableSorting: false };
  }
  const { enableSorting, ...meta } = config;

  return {
    ...column,
    enableColumnFilter: config.variant !== undefined,
    enableSorting: enableSorting !== false,
    meta: { ...column.meta, ...meta },
  };
}

export function applyLocalColumnRules<TData extends RowData>(
  column: ColumnDef<DataTableFeatures, TData>,
): ColumnDef<DataTableFeatures, TData> {
  if (getIsGroupColumn(column)) {
    return { ...column, columns: column.columns.map(applyLocalColumnRules) };
  }
  return { ...column, enableColumnFilter: getIsLocalFilterColumn(column) };
}

export function applyColumnFacet<TData extends RowData>(
  column: ColumnDef<DataTableFeatures, TData>,
  facets: DataTableFacets,
): ColumnDef<DataTableFeatures, TData> {
  if (getIsGroupColumn(column)) {
    return {
      ...column,
      columns: column.columns.map((child) => applyColumnFacet(child, facets)),
    };
  }

  const facet = facets[getColumnId(column) ?? ""];
  if (!facet) return column;

  if (Array.isArray(facet)) {
    const [min, max] = facet;
    return {
      ...column,
      meta: { ...column.meta, min, max: min === max ? min + 1 : max },
    };
  }

  return {
    ...column,
    meta: {
      ...column.meta,
      options: column.meta?.options?.map((option) => ({
        ...option,
        count: facet[option.value] ?? 0,
      })),
    },
  };
}

export function getColumnRuleWarnings<TData extends RowData>(
  columns: readonly ColumnDef<DataTableFeatures, TData>[],
  configColumns: ColumnConfigs | undefined,
) {
  const warnings: { key: string; message: string }[] = [];

  if (configColumns) {
    const unmatchedIds = getUnmatchedConfigIds(configColumns, columns);
    if (unmatchedIds.length > 0) {
      warnings.push({
        key: `unmatched:${unmatchedIds.join(",")}`,
        message: `useDataTable: the config has no matching column for ${unmatchedIds.map((columnId) => `"${columnId}"`).join(", ")}. Rename the config key or add the column.`,
      });
    }
  }

  for (const column of getLeafColumns(columns)) {
    const columnId = getColumnId(column);
    if (columnId === undefined) continue;
    const variant = column.meta?.variant;

    if (!configColumns) {
      if (column.enableColumnFilter === true && variant === undefined) {
        warnings.push({
          key: `no-variant:${columnId}`,
          message: `useDataTable: "${columnId}" sets enableColumnFilter without meta.variant, so it filters as text. Set meta.variant instead.`,
        });
      }
      continue;
    }

    if (variant !== undefined) {
      warnings.push({
        key: `variant:${columnId}`,
        message: `useDataTable: "${columnId}" sets meta.variant, but the config decides filters. Move variant: "${variant}" to the config's columns.`,
      });
    }
    if (
      !Object.hasOwn(configColumns, columnId) &&
      getHasAccessor(column) &&
      column.enableSorting !== false
    ) {
      warnings.push({
        key: `unlisted:${columnId}`,
        message: `useDataTable: "${columnId}" isn't in the config, so it can't be sorted or filtered. Add ${columnId}: {} to the config's columns, or set enableSorting: false on the column.`,
      });
    }
  }

  return warnings;
}

export function getUnmatchedConfigIds<TData extends RowData>(
  configs: ColumnConfigs,
  columns: readonly ColumnDef<DataTableFeatures, TData>[],
) {
  const columnIds = new Set(
    getLeafColumns(columns).map((column) => getColumnId(column)),
  );
  return Object.keys(configs).filter((columnId) => !columnIds.has(columnId));
}

function createConfig<TColumns extends ColumnConfigs>({
  id,
  columns,
  defaultSorting = [],
  defaultPageSize = DEFAULT_PAGE_SIZE,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  defaultJoinOperator = "and",
  enableGlobalFilter = false,
}: DataTableConfigOptions<TColumns>): DataTableConfig<never, TColumns> {
  if (id === "") {
    throw new Error("Data table id must not be empty.");
  }

  const filterVariants = getFilterVariants<TColumns>(columns);
  const filterableIds = getKeys(filterVariants);
  const reservedId: string | undefined = filterableIds.find(getIsDataTableKey);
  if (reservedId !== undefined) {
    throw new Error(
      `Data table column id "${reservedId}" is reserved for the ${reservedId} query key. Rename the column or turn off its filter.`,
    );
  }

  const sortableIds = getSortableIds<TColumns>(columns);
  const sortableColumnIds: string[] = sortableIds;
  const maxPageSize = Math.max(defaultPageSize, ...pageSizeOptions);
  const stateCodecs: DataTableStateCodecs = {
    page: getIntegerCodec(1),
    perPage: getIntegerCodec(1, maxPageSize),
    sort: getSortingCodec(sortableColumnIds),
    joinOperator: getOneOfCodec(JOIN_OPERATORS),
    search: { parse: String, serialize: String, eq: Object.is },
  };
  const filterCodecs = fromKeys(
    filterableIds,
    (columnId): DataTableCodec<ColumnFilterItem> =>
      getColumnFilterCodec<string>(columnId, filterVariants[columnId]),
  );

  const prefix = id === undefined ? "" : `${id}.`;
  const urlKeys: Record<string, string> = fromKeys(
    [...DATA_TABLE_KEYS, ...filterableIds],
    (key) => `${prefix}${key}`,
  );

  const defaultQuery: ConfigQuery<TColumns> = Object.freeze({
    page: 1,
    perPage: defaultPageSize,
    sorting: defaultSorting,
    filters: [],
    joinOperator: defaultJoinOperator,
    globalFilter: "",
  });
  const defaults = {
    page: defaultQuery.page,
    perPage: defaultQuery.perPage,
    sort: defaultQuery.sorting,
    joinOperator: defaultQuery.joinOperator,
    search: defaultQuery.globalFilter,
  };

  return Object.freeze({
    id,
    defaultQuery,
    parse(search: DataTableSearchInput): ConfigQuery<TColumns> {
      const read = getSearchReader(search);
      function readValue<TValue>(key: DataTableKey, fallback: TValue) {
        const raw = read(urlKeys[key])[0];
        const codec = stateCodecs[key] as unknown as DataTableCodec<TValue>;
        return raw === undefined
          ? fallback
          : (safeParse(codec, raw) ?? fallback);
      }

      const filterValues = fromKeys(filterableIds, (columnId) =>
        read(urlKeys[columnId]).flatMap(
          (raw) => safeParse(filterCodecs[columnId], raw) ?? [],
        ),
      );

      return {
        page: readValue("page", defaults.page),
        perPage: readValue("perPage", defaults.perPage),
        sorting: readValue("sort", defaults.sort).flatMap(({ id, desc }) =>
          getIsOneOf(sortableIds, id) ? [{ id, desc }] : [],
        ),
        filters: getColumnFilters(filterableIds, filterValues),
        joinOperator: readValue("joinOperator", defaults.joinOperator),
        globalFilter: enableGlobalFilter
          ? readValue("search", defaults.search)
          : "",
      };
    },
    serialize(query: Partial<ConfigQuery<TColumns>>): string {
      const params: string[] = [];
      function write<TValue>(
        key: string,
        codec: DataTableCodec<TValue>,
        value: TValue | undefined,
        fallback?: TValue,
      ) {
        if (value === undefined) return;
        if (fallback !== undefined && codec.eq(value, fallback)) return;
        params.push(
          `${encodeQueryPart(urlKeys[key] ?? key)}=${encodeQueryPart(codec.serialize(value))}`,
        );
      }

      write("page", stateCodecs.page, query.page, defaults.page);
      write("perPage", stateCodecs.perPage, query.perPage, defaults.perPage);
      write("sort", stateCodecs.sort, query.sorting, defaults.sort);
      write(
        "joinOperator",
        stateCodecs.joinOperator,
        query.joinOperator,
        defaults.joinOperator,
      );
      if (enableGlobalFilter) {
        write(
          "search",
          stateCodecs.search,
          query.globalFilter,
          defaults.search,
        );
      }
      for (const columnId of filterableIds) {
        for (const filter of query.filters ?? []) {
          if (filter.id !== columnId) continue;
          write(columnId, filterCodecs[columnId], {
            ...filter,
            variant: filterVariants[columnId],
          });
        }
      }

      return params.length > 0 ? `?${params.join("&")}` : "";
    },
    [resolvedKey]: {
      columns,
      filterVariants,
      urlKeys,
      defaultQuery,
      pageSizeOptions,
      enableGlobalFilter,
      stateCodecs,
      filterCodecs,
    },
  });
}

function getFilterVariants<TColumns extends ColumnConfigs>(columns: TColumns) {
  const variants: Record<string, FilterVariant> = {};

  for (const [columnId, config] of Object.entries(columns)) {
    if (config.variant) variants[columnId] = config.variant;
  }

  return variants as Record<FilterableColumnId<TColumns>, FilterVariant>;
}

function getSortableIds<TColumns extends ColumnConfigs>(columns: TColumns) {
  return Object.keys(columns).filter(
    (columnId) => columns[columnId]?.enableSorting !== false,
  ) as SortableColumnId<TColumns>[];
}

function getKeys<TKey extends string>(record: Record<TKey, unknown>) {
  return Object.keys(record) as TKey[];
}

function fromKeys<TKey extends string, TValue>(
  keys: TKey[],
  getValue: (key: TKey) => TValue,
) {
  return Object.fromEntries(keys.map((key) => [key, getValue(key)])) as Record<
    TKey,
    TValue
  >;
}

function getIsDataTableKey(key: string): key is DataTableKey {
  return getIsOneOf(DATA_TABLE_KEYS, key);
}

function getIsOneOf<TValue extends string>(
  values: readonly TValue[],
  value: string,
): value is TValue {
  return values.some((item) => item === value);
}

function getLeafColumns<TData extends RowData>(
  columns: readonly ColumnDef<DataTableFeatures, TData>[],
): ColumnDef<DataTableFeatures, TData>[] {
  return columns.flatMap((column) =>
    getIsGroupColumn(column) ? getLeafColumns(column.columns) : [column],
  );
}

function getIsLocalFilterColumn<TData extends RowData>(
  column: ColumnDef<DataTableFeatures, TData>,
) {
  if (column.enableColumnFilter !== undefined) return column.enableColumnFilter;
  return column.meta?.variant !== undefined;
}

function getHasAccessor<TData extends RowData>(
  column: ColumnDef<DataTableFeatures, TData>,
) {
  return "accessorKey" in column || "accessorFn" in column;
}

function getIsGroupColumn<TData extends RowData>(
  column: ColumnDef<DataTableFeatures, TData>,
): column is ColumnDef<DataTableFeatures, TData> & {
  columns: ColumnDef<DataTableFeatures, TData>[];
} {
  return "columns" in column && Array.isArray(column.columns);
}

function getSearchReader(search: DataTableSearchInput) {
  if (typeof search === "string" || search instanceof URLSearchParams) {
    const params = new URLSearchParams(search);
    return (key: string | undefined) =>
      key === undefined ? [] : params.getAll(key);
  }
  if (search instanceof URL) {
    return (key: string | undefined) =>
      key === undefined ? [] : search.searchParams.getAll(key);
  }
  return (key: string | undefined): readonly string[] => {
    const value =
      key === undefined || !Object.hasOwn(search, key)
        ? undefined
        : search[key];
    if (value === undefined) return [];
    return typeof value === "string" ? [value] : value;
  };
}

function safeParse<TValue>(codec: DataTableCodec<TValue>, raw: string) {
  try {
    return codec.parse(raw);
  } catch {
    return null;
  }
}

function getIntegerCodec(
  min: number,
  max = Number.POSITIVE_INFINITY,
): DataTableCodec<number> {
  return {
    parse: (value) => {
      const number = /^\d+$/.test(value) ? Number(value) : Number.NaN;
      return Number.isSafeInteger(number) && number >= min && number <= max
        ? number
        : null;
    },
    serialize: String,
    eq: Object.is,
  };
}

function getOneOfCodec<TValue extends string>(
  values: readonly TValue[],
): DataTableCodec<TValue> {
  return {
    parse: (value) => (getIsOneOf(values, value) ? value : null),
    serialize: String,
    eq: Object.is,
  };
}

function encodeQueryPart(value: string) {
  return encodeURIComponent(value).replace(
    /%(?:2C|3A|2F|40|5B|5D)/gi,
    (match) => decodeURIComponent(match),
  );
}
