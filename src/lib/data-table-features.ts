import {
  assignPrototypeAPIs,
  assignTableAPIs,
  columnFacetingFeature,
  type ColumnFilter,
  columnFilteringFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  createFacetedMinMaxValues,
  createFacetedUniqueValues,
  createPaginatedRowModel,
  createSortedRowModel,
  functionalUpdate,
  globalFilteringFeature,
  makeStateUpdater,
  metaHelper,
  type OnChangeFn,
  type RowData,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  setStateSlice,
  sortFn_alphanumeric,
  sortFn_datetime,
  sortFn_text,
  type Table,
  type TableFeature,
  type TableFeatures,
  tableFeatures,
  type Updater,
} from "@tanstack/react-table";

import type {
  ColumnFilterItem,
  DataTableColumnMeta,
  DataTableStatus,
  JoinOperator,
} from "@/lib/data-table-types";

import {
  createDataTableFacetedRowModel,
  createDataTableFilteredRowModel,
  dataTableFilterFn,
} from "@/lib/data-table-filters";
import {
  asFilterItems,
  getActiveFiltersKey,
  getFilterVariant,
  getIsPlainFilter,
  getPlainFilterValue,
  normalizeColumnFilter,
} from "@/lib/data-table-utils";

interface TableState_DataTableFiltering {
  joinOperator: JoinOperator;
}

interface TableOptions_DataTableFiltering {
  onJoinOperatorChange?: OnChangeFn<JoinOperator>;
  pageSizeOptions?: readonly number[];
}

interface Table_DataTableFiltering {
  getColumnFilterItems: () => ColumnFilterItem[];
  addColumnFilter: (filter: ColumnFilterItem) => void;
  updateColumnFilter: (
    filterId: string,
    updates: Partial<Omit<ColumnFilterItem, "filterId">>,
  ) => void;
  removeColumnFilter: (filterId: string) => void;
  getJoinOperator: () => JoinOperator;
  setJoinOperator: (updater: Updater<JoinOperator>) => void;
  resetJoinOperator: (defaultState?: boolean) => void;
}

interface TableOptions_DataTableStatus {
  status?: DataTableStatus;
  error?: unknown;
  onRetry?: () => void;
}

declare module "@tanstack/react-table" {
  interface Plugins {
    dataTableFilteringFeature: TableFeature;
    dataTableStatusFeature: TableFeature;
  }

  interface TableState_FeatureMap {
    dataTableFilteringFeature: TableState_DataTableFiltering;
  }

  interface TableOptions_FeatureMap<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
  > {
    dataTableFilteringFeature: TableOptions_DataTableFiltering;
    dataTableStatusFeature: TableOptions_DataTableStatus;
  }

  interface Table_FeatureMap<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
  > {
    dataTableFilteringFeature: Table_DataTableFiltering;
  }
}

type DataTableInstance = Table<DataTableFeatures, RowData>;

const dataTableStatusFeature: TableFeature = {};

const dataTableFilteringFeature: TableFeature = {
  getInitialState: (initialState) => ({
    joinOperator: "and",
    ...initialState,
  }),
  getDefaultColumnDef: () => ({
    enableColumnFilter: false,
    filterFn: dataTableFilterFn,
  }),
  getDefaultTableOptions: (table) => {
    const instance = asDataTable(table);

    // Defaults for state the table keeps itself. The hook turns off
    // `autoResetPageIndex`, which would also reset the page when `data` changes.
    function getRowsStateUpdater(
      key: "sorting" | "columnFilters" | "globalFilter" | "joinOperator",
    ) {
      const setState = makeStateUpdater(key, table);
      return (updater: Updater<unknown>) => {
        const previousKey = getRowsStateKey(instance);
        setState(updater);
        if (getRowsStateKey(instance) !== previousKey) {
          instance.setPageIndex(0);
        }
      };
    }

    return {
      onSortingChange: getRowsStateUpdater("sorting"),
      onColumnFiltersChange: getRowsStateUpdater("columnFilters"),
      onGlobalFilterChange: getRowsStateUpdater("globalFilter"),
      onJoinOperatorChange: getRowsStateUpdater("joinOperator"),
    };
  },
  assignColumnPrototype: (prototype, table) => {
    const instance = asDataTable(table);

    assignPrototypeAPIs("dataTableFilteringFeature", prototype, table, {
      column_getFilterValue: {
        fn: (column: { id: string }) =>
          getPlainFilter(
            column.id,
            asFilterItems(instance.atoms.columnFilters.get()),
          ).value,
        memoDeps: () => [instance.atoms.columnFilters.get()],
      },
      column_setFilterValue: {
        fn: (column: { id: string }, updater: Updater<unknown>) =>
          setPlainFilter(instance, column.id, updater),
      },
    });
  },
  constructTableAPIs: (table) => {
    const instance = asDataTable(table);

    const setJoinOperator = (updater: Updater<JoinOperator>) =>
      instance.options.onJoinOperatorChange?.((old) =>
        functionalUpdate(updater, old),
      );

    assignTableAPIs("dataTableFilteringFeature", table, {
      table_setColumnFilters: {
        fn: (updater: Updater<ColumnFilter[]>) =>
          setStateSlice(table, "columnFilters", (old: ColumnFilter[]) =>
            functionalUpdate(updater, old)
              .filter((filter) => !getShouldRemoveFilter(filter, instance))
              .map((filter) =>
                normalizeColumnFilter(
                  filter,
                  getFilterVariant(
                    instance.getColumn(filter.id)?.columnDef.meta,
                  ),
                ),
              ),
          ),
      },
      table_getColumnFilterItems: {
        fn: () => asFilterItems(instance.atoms.columnFilters.get()),
        memoDeps: () => [instance.atoms.columnFilters.get()],
      },
      table_addColumnFilter: {
        fn: (filter: ColumnFilterItem) =>
          instance.setColumnFilters((old) => [...old, filter]),
      },
      table_updateColumnFilter: {
        fn: (
          filterId: string,
          updates: Partial<Omit<ColumnFilterItem, "filterId">>,
        ) =>
          instance.setColumnFilters((old) =>
            old.map((filter) =>
              filter.filterId === filterId ? { ...filter, ...updates } : filter,
            ),
          ),
      },
      table_removeColumnFilter: {
        fn: (filterId: string) =>
          instance.setColumnFilters((old) =>
            old.filter((filter) => filter.filterId !== filterId),
          ),
      },
      table_getJoinOperator: {
        fn: () => instance.atoms.joinOperator.get(),
      },
      table_setJoinOperator: { fn: setJoinOperator },
      table_resetJoinOperator: {
        fn: (defaultState?: boolean) =>
          setJoinOperator(
            defaultState
              ? "and"
              : (instance.initialState.joinOperator ?? "and"),
          ),
      },
    });
  },
};

// Feature hooks get a `Table` generic over any features. This feature is only
// registered in `dataTableFeatures`, so its hooks can use that table's types.
function asDataTable(table: object) {
  return table as DataTableInstance;
}

function getRowsStateKey({ atoms }: DataTableInstance) {
  return JSON.stringify([
    atoms.sorting.get(),
    atoms.globalFilter.get(),
    atoms.joinOperator.get(),
    getActiveFiltersKey(asFilterItems(atoms.columnFilters.get())),
  ]);
}

function getPlainFilter(columnId: string, filters: ColumnFilterItem[]) {
  const index = filters.findIndex(
    (filter) => filter.id === columnId && getIsPlainFilter(filter),
  );
  const filter = filters[index];
  const value = filter ? getPlainFilterValue(filter) : undefined;

  return { index, filter, value };
}

function setPlainFilter(
  instance: DataTableInstance,
  columnId: string,
  updater: Updater<unknown>,
) {
  instance.setColumnFilters((old) => {
    const {
      index,
      filter: previous,
      value: previousValue,
    } = getPlainFilter(columnId, asFilterItems(old));
    const value = functionalUpdate(updater, previousValue);
    const next: ColumnFilter = previous?.filterId
      ? { id: columnId, value, filterId: previous.filterId }
      : { id: columnId, value };

    if (index === -1) return [...old, next];
    return old.map((filter, filterIndex) =>
      filterIndex === index ? next : filter,
    );
  });
}

// Filters with an `operator` are only removed by an `undefined` value, so empty
// drafts survive a column `filterFn` whose `autoRemove` would drop them.
function getShouldRemoveFilter(
  filter: ColumnFilter,
  instance: DataTableInstance,
) {
  if (filter.value === undefined) return true;
  if (filter.operator) return false;

  const column = instance.getColumn(filter.id);
  if (!column) return false;

  const filterFn = column.getFilterFn();
  if (filterFn?.autoRemove) {
    return filterFn.autoRemove(filter.value, column);
  }
  return typeof filter.value === "string" && !filter.value;
}

export const dataTableFeatures = tableFeatures({
  columnFilteringFeature,
  columnFacetingFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  dataTableFilteringFeature,
  dataTableStatusFeature,
  filteredRowModel: createDataTableFilteredRowModel(),
  facetedRowModel: createDataTableFacetedRowModel(),
  facetedUniqueValues: createFacetedUniqueValues(),
  facetedMinMaxValues: createFacetedMinMaxValues(),
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    datetime: sortFn_datetime,
    text: sortFn_text,
  },
  columnMeta: metaHelper<DataTableColumnMeta>(),
});

export type DataTableFeatures = typeof dataTableFeatures;
