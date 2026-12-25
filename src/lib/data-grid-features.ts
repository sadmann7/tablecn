import { clamp } from "@base-ui/utils/clamp";
import {
  assignPrototypeAPIs,
  assignTableAPIs,
  type Cell,
  type CellData,
  cellSelectionFeature,
  type CellSelectionState,
  type Column,
  columnFilteringFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  makeObjectMap,
  makeStateUpdater,
  metaHelper,
  type OnChangeFn,
  type RowData,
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
  AddRowsOptions,
  CellChange,
  CellError,
  CellPosition,
  CellPresence,
  CellUpdate,
  ClipboardNotice,
  ContextMenuState,
  CreateRowDetails,
  DataChangeDetails,
  DataChangeReason,
  DataGridColumnMeta,
  Direction,
  EditingCell,
  FileCellData,
  NavigationDirection,
  PasteDialogState,
  RowHeightValue,
  RowUpdate,
  StartEditingOptions,
  StopEditingOptions,
  UndoRedoSkip,
  UndoRedoState,
  UpdateCellsOptions,
} from "@/lib/data-grid-types";

import {
  coreRowModelVersions,
  createDataGridCoreRowModel,
  createDataGridFilteredRowModel,
  createDataGridSortedRowModel,
  patchedRows,
  rowChangeHints,
} from "@/lib/data-grid-row-models";
import {
  formatDateTimeToString,
  getCellKey,
  getColumnValueReader,
  getDisplayColumns,
  getEmptyCellValue,
  getFocusedCellPosition,
  getHasCellRangeSelection,
  getHasCustomCell,
  getHasCustomCellContent,
  getHasDateObjects,
  getHasKeys,
  getIsDataColumn,
  getIsSameCellValue,
  getLineCount,
  getLocaleDecimalMark,
  getPastedDecimalMark,
  getRowDisplayIndex,
  getRowHeightValue,
  getTabTargetCell,
  parsePastedCellValue,
  parseTsv,
  serializeCellValue,
  stringifyUnknown,
} from "@/lib/data-grid-utils";

type DataGridInstance = Table<DataGridFeatures, RowData>;
type DataGridColumnInstance = Column<DataGridFeatures, RowData>;
type DataGridCellInstance = Cell<DataGridFeatures, RowData>;

interface TableState_DataGridRowHeight {
  rowHeight: RowHeightValue;
}

interface TableOptions_DataGridRowHeight {
  onRowHeightChange?: OnChangeFn<RowHeightValue>;
}

interface Table_DataGridRowHeight {
  getRowHeight: () => RowHeightValue;
  getRowSize: () => number;
  getRowLineCount: () => number;
  setRowHeight: (updater: Updater<RowHeightValue>) => void;
  resetRowHeight: (defaultState?: boolean) => void;
}

interface TableState_DataGridCellEditing {
  editingCell: EditingCell | null;
}

interface TableOptions_DataGridCellEditing {
  enableCellEditing?: boolean;
  onEditingCellChange?: OnChangeFn<EditingCell | null>;
}

interface ColumnDef_DataGridCellEditing {
  enableCellEditing?: boolean;
}

interface TableOptions_DataGridColumnOrdering {
  onColumnMove?: (columnId: string, position: number) => void;
}

interface ColumnDef_DataGridColumnOrdering {
  enableOrdering?: boolean;
}

interface Column_DataGridColumnOrdering {
  getCanOrder: () => boolean;
  getCanMove: (step: number) => boolean;
  move: (step: number) => void;
}

interface Table_DataGridCellEditing {
  getCanEditCells: () => boolean;
  getEditingCell: () => EditingCell | null;
  setEditingCell: (updater: Updater<EditingCell | null>) => void;
  resetEditingCell: (defaultState?: boolean) => void;
  stopEditing: (options?: StopEditingOptions) => void;
  getEditingDraft: () => { value: unknown } | null;
  setEditingDraft: (value: unknown) => void;
  discardEditingDraft: () => void;
}

interface Column_DataGridCellEditing {
  getCanEdit: () => boolean;
}

interface Cell_DataGridCellEditing {
  getCanEdit: () => boolean;
  getIsEditing: () => boolean;
  startEditing: (options?: StartEditingOptions) => void;
}

interface TableState_DataGridData {
  undoRedo: UndoRedoState;
}

interface TableOptions_DataGridData<TData extends RowData> {
  readOnly?: boolean;
  onDataChange?: (data: TData[], details: DataChangeDetails<TData>) => void;
  batchUpdateDelay?: number;
  createRow?: (
    details: CreateRowDetails,
  ) => TData | null | Promise<TData | null>;
  enableRowDeletion?: boolean;
  enableUndoRedo?: boolean;
  maxHistory?: number;
  onUndoRedoChange?: OnChangeFn<UndoRedoState>;
  onUndoRedoSkip?: (skip: UndoRedoSkip) => void;
  uploadFiles?: (params: {
    files: File[];
    rowId: string;
    columnId: string;
  }) => Promise<FileCellData[]>;
  deleteFiles?: (params: {
    fileIds: string[];
    rowId: string;
    columnId: string;
  }) => void | Promise<void>;
}

interface Table_DataGridData<TData extends RowData> {
  getIsReadOnly: () => boolean;
  getCanAddRows: () => boolean;
  getCanDeleteRows: () => boolean;
  getIsUndoRedoEnabled: () => boolean;
  updateCells: (
    updates: CellUpdate | RowUpdate | (CellUpdate | RowUpdate)[],
    options?: UpdateCellsOptions,
  ) => void;
  commitCellUpdates: () => void;
  subscribeCell: (
    rowId: string,
    columnId: string,
    listener: () => void,
  ) => () => void;
  clearCells: (cells: CellPosition[]) => number;
  addRows: (
    rows: TData[],
    options?: AddRowsOptions | AddRowsOptions[],
  ) => string[];
  deleteRows: (rowIds: string[]) => void;
  undo: () => number;
  redo: () => number;
  getCanUndo: () => boolean;
  getCanRedo: () => boolean;
  clearHistory: () => void;
  autoResetHistory: () => void;
}

interface Cell_DataGridData {
  setValue: (value: unknown) => void;
  clearValue: () => void;
}

interface TableState_DataGridNavigation {
  focusedHeaderColumnId: string | null;
}

interface TableOptions_DataGridNavigation {
  dir?: Direction;
  locale?: Intl.LocalesArgument;
  onCellScroll?: (cell: CellPosition) => void;
  onCellFocus?: (cell: CellPosition) => void;
  onFocusedHeaderColumnIdChange?: OnChangeFn<string | null>;
}

interface NavigateOptions {
  extend?: boolean;
  pageSize?: number;
}

interface Table_DataGridNavigation {
  getNavigationTarget: (
    from: CellPosition,
    direction: NavigationDirection,
    options?: NavigateOptions,
  ) => CellPosition | null;
  navigate: (
    direction: NavigationDirection,
    options?: NavigateOptions,
  ) => CellPosition | null;
  scrollToCell: (rowId: string, columnId: string) => void;
  getFocusedHeaderColumnId: () => string | null;
  setFocusedHeaderColumnId: (updater: Updater<string | null>) => void;
}

interface TableState_DataGridClipboard {
  cutCellGrid: (CellPosition | null)[][];
  pasteDialog: PasteDialogState;
}

interface TableOptions_DataGridClipboard {
  enableCut?: boolean;
  enablePaste?: boolean;
  onClipboardNotice?: (notice: ClipboardNotice) => void;
  onCutCellGridChange?: OnChangeFn<(CellPosition | null)[][]>;
  onPasteDialogChange?: OnChangeFn<PasteDialogState>;
}

interface PasteCellsOptions {
  expandRows?: boolean;
}

interface Table_DataGridClipboard {
  getSelectedCells: () => CellPosition[];
  getCanEditSelectedCells: () => boolean;
  getCanCut: () => boolean;
  getCanPaste: () => boolean;
  getCutCellGrid: () => (CellPosition | null)[][];
  setCutCellGrid: (updater: Updater<(CellPosition | null)[][]>) => void;
  resetCutCellGrid: (defaultState?: boolean) => void;
  getPasteDialog: () => PasteDialogState;
  setPasteDialog: (updater: Updater<PasteDialogState>) => void;
  resetPasteDialog: (defaultState?: boolean) => void;
  copySelectedCells: () => Promise<void>;
  cutSelectedCells: () => Promise<void>;
  pasteCells: (options?: PasteCellsOptions) => Promise<void>;
}

interface TableState_DataGridSearch {
  searchOpen: boolean;
  searchQuery: string;
  searchMatchIndex: number;
}

interface TableOptions_DataGridSearch {
  enableSearch?: boolean;
  onSearchOpenChange?: OnChangeFn<boolean>;
  onSearchQueryChange?: OnChangeFn<string>;
  onSearchMatchIndexChange?: OnChangeFn<number>;
}

interface Table_DataGridSearch {
  getSearchOpen: () => boolean;
  openSearch: () => void;
  closeSearch: () => void;
  getSearchQuery: () => string;
  setSearchQuery: (query: string) => void;
  getSearchMatchIndex: () => number;
  getSearchMatches: () => CellPosition[];
  getSearchMatchesByRowId: () => Map<string, Set<string>>;
  getActiveSearchMatch: () => CellPosition | null;
  goToNextSearchMatch: () => void;
  goToPrevSearchMatch: () => void;
}

interface Cell_DataGridSearch {
  getIsSearchMatch: () => boolean;
  getIsActiveSearchMatch: () => boolean;
}

interface TableState_DataGridPresence {
  cellPresence: CellPresence[];
}

interface TableOptions_DataGridPresence {
  onCellPresenceChange?: OnChangeFn<CellPresence[]>;
}

interface Table_DataGridPresence {
  getCellPresence: () => CellPresence[];
  setCellPresence: (updater: Updater<CellPresence[]>) => void;
  getCellPresenceByRowId: () => Map<string, Map<string, CellPresence>>;
}

interface Cell_DataGridPresence {
  getPresence: () => CellPresence | null;
}

interface TableState_DataGridCellErrors {
  cellErrors: CellError[];
}

interface TableOptions_DataGridCellErrors {
  onCellErrorsChange?: OnChangeFn<CellError[]>;
}

interface Table_DataGridCellErrors {
  getCellErrors: () => CellError[];
  setCellErrors: (updater: Updater<CellError[]>) => void;
  getCellErrorsByRowId: () => Map<string, Map<string, CellError>>;
}

interface Cell_DataGridCellErrors {
  getError: () => CellError | null;
}

interface TableState_DataGridSelection {
  cellDragAnchor: CellPosition | null;
  contextMenu: ContextMenuState;
}

interface TableOptions_DataGridSelection {
  enableSingleCellSelection?: boolean;
  enableColumnSelection?: boolean;
  onCellDragAnchorChange?: OnChangeFn<CellPosition | null>;
  onContextMenuChange?: OnChangeFn<ContextMenuState>;
}

interface Table_DataGridSelection {
  getHasCellRangeSelection: () => boolean;
  getHasRowSelection: () => boolean;
  getIsCellSelected: (rowId: string, columnId: string) => boolean;
  getSelectedRangeCellCount: () => number;
  clearSelection: () => void;
  clearRowSelection: () => void;
  selectAllDataCells: () => void;
  extendCellSelectionTo: (cell: CellPosition) => void;
  selectColumnCells: (columnId: string) => void;
  getCellDragAnchor: () => CellPosition | null;
  startCellDrag: (cell: CellPosition) => void;
  endCellDrag: () => void;
  getContextMenu: () => ContextMenuState;
  openContextMenu: (position: { x: number; y: number }) => void;
  closeContextMenu: () => void;
}

declare module "@tanstack/react-table" {
  interface Plugins {
    dataGridRowHeightFeature: TableFeature;
    dataGridCellEditingFeature: TableFeature;
    dataGridColumnOrderingFeature: TableFeature;
    dataGridDataFeature: TableFeature;
    dataGridNavigationFeature: TableFeature;
    dataGridClipboardFeature: TableFeature;
    dataGridSearchFeature: TableFeature;
    dataGridPresenceFeature: TableFeature;
    dataGridCellErrorsFeature: TableFeature;
    dataGridSelectionFeature: TableFeature;
  }

  interface TableState_FeatureMap {
    dataGridRowHeightFeature: TableState_DataGridRowHeight;
    dataGridCellEditingFeature: TableState_DataGridCellEditing;
    dataGridDataFeature: TableState_DataGridData;
    dataGridNavigationFeature: TableState_DataGridNavigation;
    dataGridClipboardFeature: TableState_DataGridClipboard;
    dataGridSearchFeature: TableState_DataGridSearch;
    dataGridPresenceFeature: TableState_DataGridPresence;
    dataGridCellErrorsFeature: TableState_DataGridCellErrors;
    dataGridSelectionFeature: TableState_DataGridSelection;
  }

  interface TableOptions_FeatureMap<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
  > {
    dataGridRowHeightFeature: TableOptions_DataGridRowHeight;
    dataGridCellEditingFeature: TableOptions_DataGridCellEditing;
    dataGridColumnOrderingFeature: TableOptions_DataGridColumnOrdering;
    dataGridDataFeature: TableOptions_DataGridData<TData>;
    dataGridNavigationFeature: TableOptions_DataGridNavigation;
    dataGridClipboardFeature: TableOptions_DataGridClipboard;
    dataGridSearchFeature: TableOptions_DataGridSearch;
    dataGridPresenceFeature: TableOptions_DataGridPresence;
    dataGridCellErrorsFeature: TableOptions_DataGridCellErrors;
    dataGridSelectionFeature: TableOptions_DataGridSelection;
  }

  interface ColumnDef_FeatureMap<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
    TValue extends CellData,
  > {
    dataGridCellEditingFeature: ColumnDef_DataGridCellEditing;
    dataGridColumnOrderingFeature: ColumnDef_DataGridColumnOrdering;
  }

  interface Table_FeatureMap<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
  > {
    dataGridRowHeightFeature: Table_DataGridRowHeight;
    dataGridCellEditingFeature: Table_DataGridCellEditing;
    dataGridDataFeature: Table_DataGridData<TData>;
    dataGridNavigationFeature: Table_DataGridNavigation;
    dataGridClipboardFeature: Table_DataGridClipboard;
    dataGridSearchFeature: Table_DataGridSearch;
    dataGridPresenceFeature: Table_DataGridPresence;
    dataGridCellErrorsFeature: Table_DataGridCellErrors;
    dataGridSelectionFeature: Table_DataGridSelection;
  }

  interface Column_FeatureMap<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
  > {
    dataGridCellEditingFeature: Column_DataGridCellEditing;
    dataGridColumnOrderingFeature: Column_DataGridColumnOrdering;
  }

  interface Cell_FeatureMap {
    dataGridCellEditingFeature: Cell_DataGridCellEditing;
    dataGridDataFeature: Cell_DataGridData;
    dataGridSearchFeature: Cell_DataGridSearch;
    dataGridPresenceFeature: Cell_DataGridPresence;
    dataGridCellErrorsFeature: Cell_DataGridCellErrors;
  }
}

const DEFAULT_ROW_HEIGHT: RowHeightValue = "short";

const dataGridRowHeightFeature: TableFeature = {
  getInitialState: (initialState) => ({
    rowHeight: DEFAULT_ROW_HEIGHT,
    ...initialState,
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataGridRowHeight = {
      onRowHeightChange: makeStateUpdater("rowHeight", table),
    };
    return options;
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table);

    const setRowHeight = (updater: Updater<RowHeightValue>) =>
      setStateSlice(instance, "rowHeight", updater);

    assignTableAPIs("dataGridRowHeightFeature", table, {
      table_getRowHeight: {
        fn: () => instance.atoms.rowHeight.get(),
      },
      table_getRowSize: {
        fn: () => getRowHeightValue(instance.atoms.rowHeight.get()),
      },
      table_getRowLineCount: {
        fn: () => getLineCount(instance.atoms.rowHeight.get()),
      },
      table_setRowHeight: { fn: setRowHeight },
      table_resetRowHeight: {
        fn: (defaultState?: boolean) =>
          setRowHeight(
            defaultState
              ? DEFAULT_ROW_HEIGHT
              : (instance.initialState.rowHeight ?? DEFAULT_ROW_HEIGHT),
          ),
      },
    });
  },
};

interface EditingDraft extends CellPosition {
  value: unknown;
}

const editingDrafts = new WeakMap<object, EditingDraft>();

const dataGridCellEditingFeature: TableFeature = {
  getInitialState: (initialState) => ({
    editingCell: null,
    ...initialState,
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataGridCellEditing = {
      onEditingCellChange: makeStateUpdater("editingCell", table),
    };
    return options;
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table);

    const setEditingCell = (updater: Updater<EditingCell | null>) => {
      const previous = instance.atoms.editingCell.get();
      const next = typeof updater === "function" ? updater(previous) : updater;
      if (
        previous?.rowId !== next?.rowId ||
        previous?.columnId !== next?.columnId
      ) {
        commitEditingDraft(instance);
        sealHistory(instance);
      }
      setStateSlice(instance, "editingCell", next);
    };

    assignTableAPIs("dataGridCellEditingFeature", table, {
      table_getCanEditCells: {
        fn: () =>
          !instance.options.readOnly &&
          instance.options.enableCellEditing !== false,
      },
      table_getEditingCell: {
        fn: () => instance.atoms.editingCell.get(),
      },
      table_setEditingCell: { fn: setEditingCell },
      table_resetEditingCell: {
        fn: (defaultState?: boolean) =>
          setEditingCell(
            defaultState ? null : (instance.initialState.editingCell ?? null),
          ),
      },
      table_stopEditing: {
        fn: (options?: StopEditingOptions) => {
          if (!instance.atoms.editingCell.get()) return;

          setEditingCell(null);

          const direction = options?.moveToNextRow
            ? "down"
            : options?.direction;
          if (direction) instance.navigate(direction);
        },
      },
      table_getEditingDraft: { fn: () => getEditingDraft(instance) },
      table_setEditingDraft: {
        fn: (value: unknown) => setEditingDraft(instance, value),
      },
      table_discardEditingDraft: {
        fn: () => {
          editingDrafts.delete(instance);
        },
      },
    });
  },
  assignColumnPrototype: (prototype, table) => {
    assignPrototypeAPIs("dataGridCellEditingFeature", prototype, table, {
      column_getCanEdit: { fn: getCanEditColumn },
    });
  },
  assignCellPrototype: (prototype, table) => {
    assignPrototypeAPIs("dataGridCellEditingFeature", prototype, table, {
      cell_getCanEdit: {
        fn: (cell: DataGridCellInstance) => getCanEditColumn(cell.column),
      },
      cell_getIsEditing: {
        fn: (cell: DataGridCellInstance) => {
          const editingCell = cell.table.atoms.editingCell.get();
          return (
            editingCell?.rowId === cell.row.id &&
            editingCell.columnId === cell.column.id
          );
        },
      },
      cell_startEditing: {
        fn: (cell: DataGridCellInstance, options?: StartEditingOptions) => {
          if (!getCanEditColumn(cell.column)) return;

          const { table } = cell;
          table.setFocusedCell(cell.row.id, cell.column.id);
          const editingCell: EditingCell = {
            rowId: cell.row.id,
            columnId: cell.column.id,
          };
          if (options?.pendingChar)
            editingCell.pendingChar = options.pendingChar;
          table.setEditingCell(editingCell);
        },
      },
    });
  },
};

function getCanEditColumn<TData extends RowData>(
  column: Column<DataGridFeatures, TData>,
) {
  return (
    column.table.getCanEditCells() &&
    column.columnDef.enableCellEditing !== false &&
    !getHasCustomCell(column)
  );
}

function getEditingDraft(table: DataGridInstance) {
  const draft = editingDrafts.get(table);
  const editingCell = table.atoms.editingCell.get();
  if (
    !draft ||
    draft.rowId !== editingCell?.rowId ||
    draft.columnId !== editingCell.columnId
  ) {
    return null;
  }
  return { value: draft.value };
}

function setEditingDraft(table: DataGridInstance, value: unknown) {
  const editingCell = table.atoms.editingCell.get();
  if (!editingCell) return;
  editingDrafts.set(table, {
    rowId: editingCell.rowId,
    columnId: editingCell.columnId,
    value,
  });
}

function commitEditingDraft(table: DataGridInstance) {
  const draft = editingDrafts.get(table);
  if (!draft) return;
  editingDrafts.delete(table);
  const row = table.getCoreRowModel().rowsById[draft.rowId];
  if (!row || Object.is(row.getValue(draft.columnId), draft.value)) return;
  updateEditableCells(table, {
    rowId: draft.rowId,
    columnId: draft.columnId,
    value: draft.value,
  });
}

const dataGridColumnOrderingFeature: TableFeature = {
  assignColumnPrototype: (prototype, table) => {
    assignPrototypeAPIs("dataGridColumnOrderingFeature", prototype, table, {
      column_getCanOrder: {
        fn: (column: { columnDef: ColumnDef_DataGridColumnOrdering }) =>
          column.columnDef.enableOrdering !== false,
      },
      column_getCanMove: {
        fn: (column: DataGridColumnInstance, step: number) =>
          getMovePath(column, step) !== null,
      },
      column_move: {
        fn: moveColumn,
      },
    });
  },
};

function getMovePath(column: DataGridColumnInstance, step: number) {
  if (!Number.isInteger(step) || step === 0) return null;
  const position = column.getIsPinned() || "center";
  const columns = column.table.getPinnedVisibleLeafColumns(position);
  const from = column.getIndex(position);
  const to = from + step;
  if (from < 0 || to < 0 || to >= columns.length) return null;

  const path = columns.slice(Math.min(from, to), Math.max(from, to) + 1);
  if (path.some((item) => !item.getCanOrder())) return null;
  return path;
}

function moveColumn(column: DataGridColumnInstance, step: number) {
  const path = getMovePath(column, step);
  if (!path) return;
  const { table } = column;
  const position = column.getIsPinned();
  const index = table.getCellSelectionColumnIndexes()[column.id];

  const replacements = new Map(
    path.map((item, i) => [
      item.id,
      path[i + Math.sign(step)]?.id ?? column.id,
    ]),
  );
  const reorder = (id: string) => replacements.get(id) ?? id;

  if (position) {
    table.setColumnPinning((prev) => ({
      ...prev,
      [position]: prev[position]?.map(reorder),
    }));
  } else {
    table.setColumnOrder(
      table.getAllLeafColumns().map(({ id }) => reorder(id)),
    );
  }

  if (index !== undefined)
    table.options.onColumnMove?.(column.id, index + step + 1);
}

const DEFAULT_BATCH_UPDATE_DELAY_MS = 500;
const DEFAULT_MAX_HISTORY = 100;
const HISTORY_MERGE_DELAY_MS = 300;

interface IndexedRow {
  row: RowData;
  index: number;
}

interface RowInsert {
  row: RowData;
  index?: number;
}

interface HistoryEntry {
  changes: CellChange[];
  addedRows: IndexedRow[];
  removedRows: IndexedRow[];
  timestamp: number;
  editingCellKey?: string;
}

type CellListeners = Set<() => void>;
type RowValues = Record<string, unknown>;

interface CellUpdateStore {
  listeners: Map<string, Map<string, CellListeners>>;
  queued: Map<string, RowValues>;
  deferred: Map<string, RowValues>;
  lateKeys: Set<string>;
  pending: Set<string>;
  copies: Map<string, { base: unknown; copy: RowValues }>;
  notify: Set<CellListeners>;
  recordedCells: Map<string, Set<string>>;
  reported: {
    from: readonly RowData[];
    data: RowData[];
    coreRowModelVersion: number | undefined;
  } | null;
  undoStack: HistoryEntry[];
  redoStack: HistoryEntry[];
  isHistorySealed: boolean;
  addedRowsEntry: HistoryEntry | null;
  rowIndexes: WeakMap<readonly RowData[], Map<string, number>>;
  reason: DataChangeReason | null;
  isFrameScheduled: boolean;
  frameHandle: ReturnType<typeof setTimeout> | number;
  commitTimer: ReturnType<typeof setTimeout> | null;
}

const dataGridDataFeature: TableFeature = {
  getInitialState: (initialState) => ({
    undoRedo: { canUndo: false, canRedo: false },
    ...initialState,
  }),
  getDefaultTableOptions: (table) => {
    const options: Pick<
      TableOptions_DataGridData<RowData>,
      "onUndoRedoChange"
    > = { onUndoRedoChange: makeStateUpdater("undoRedo", table) };
    return options;
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table);

    assignTableAPIs("dataGridDataFeature", table, {
      table_getIsReadOnly: {
        fn: () => !!instance.options.readOnly,
      },
      table_getCanAddRows: {
        fn: () => !instance.options.readOnly && !!instance.options.createRow,
      },
      table_getCanDeleteRows: {
        fn: () =>
          !instance.options.readOnly && !!instance.options.enableRowDeletion,
      },
      table_getIsUndoRedoEnabled: {
        fn: () => getIsUndoRedoEnabled(instance),
      },
      table_updateCells: {
        fn: (
          updates: CellUpdate | RowUpdate | (CellUpdate | RowUpdate)[],
          options?: UpdateCellsOptions,
        ) => updateCells(instance, updates, options),
      },
      table_commitCellUpdates: {
        fn: () => commitCellUpdates(instance, getCellUpdateStore(instance)),
      },
      table_subscribeCell: {
        fn: (rowId: string, columnId: string, listener: () => void) =>
          subscribeCell(instance, rowId, columnId, listener),
      },
      table_clearCells: {
        fn: (cells: CellPosition[]) =>
          updateEditableCells(
            instance,
            cells.map(({ rowId, columnId }) => ({
              rowId,
              columnId,
              value: getEmptyValueForColumn(instance, columnId),
            })),
          ),
      },
      table_addRows: {
        fn: (rows: RowData[], options?: AddRowsOptions | AddRowsOptions[]) =>
          runWithReason(instance, "add-rows", () =>
            addRows(instance, rows, options),
          ),
      },
      table_deleteRows: {
        fn: (rowIds: string[]) =>
          runWithReason(instance, "delete-rows", () =>
            deleteRows(instance, rowIds),
          ),
      },
      table_undo: {
        fn: () => runWithReason(instance, "undo", () => undo(instance)),
      },
      table_redo: {
        fn: () => runWithReason(instance, "redo", () => redo(instance)),
      },
      table_getCanUndo: {
        fn: () =>
          instance.atoms.undoRedo.get().canUndo &&
          !getIsHistoryStale(instance, getCellUpdateStore(instance)),
      },
      table_getCanRedo: {
        fn: () =>
          instance.atoms.undoRedo.get().canRedo &&
          !getIsHistoryStale(instance, getCellUpdateStore(instance)),
      },
      table_clearHistory: {
        fn: () => clearHistory(instance),
      },
      table_autoResetHistory: {
        fn: () => autoResetHistory(instance),
      },
    });
  },
  assignCellPrototype: (prototype, table) => {
    assignPrototypeAPIs("dataGridDataFeature", prototype, table, {
      cell_setValue: {
        fn: (cell: DataGridCellInstance, value: unknown) =>
          updateEditableCells(cell.table, {
            rowId: cell.row.id,
            columnId: cell.column.id,
            value,
          }),
      },
      cell_clearValue: {
        fn: (cell: DataGridCellInstance) => {
          const { table } = cell;
          updateEditableCells(table, {
            rowId: cell.row.id,
            columnId: cell.column.id,
            value: getEmptyValueForColumn(table, cell.column.id),
          });
        },
      },
    });
  },
};

function subscribeCell(
  table: DataGridInstance,
  rowId: string,
  columnId: string,
  listener: () => void,
) {
  const store = getCellUpdateStore(table);
  const { listeners } = store;

  const waiting = store.deferred.get(rowId);
  if (waiting) {
    store.deferred.delete(rowId);
    const current = table.getCoreRowModel().rowsById[rowId]?.original as
      | RowValues
      | undefined;
    let isRowChanged = false;
    for (const changedColumnId in waiting) {
      if (!Object.is(current?.[changedColumnId], waiting[changedColumnId])) {
        store.lateKeys.add(getCellKey(rowId, changedColumnId));
        isRowChanged = true;
      }
    }
    if (isRowChanged) {
      for (const dependentColumnId of getDependentColumnIds(table)) {
        store.lateKeys.add(getCellKey(rowId, dependentColumnId));
      }
    }
    applyRowValues(table, store, new Map([[rowId, waiting]]));
  }

  let rowListeners = listeners.get(rowId);
  if (!rowListeners) {
    rowListeners = new Map();
    listeners.set(rowId, rowListeners);
  }
  let cellListeners = rowListeners.get(columnId);
  if (!cellListeners) {
    cellListeners = new Set();
    rowListeners.set(columnId, cellListeners);
  }
  cellListeners.add(listener);
  if (
    store.lateKeys.size > 0 &&
    store.lateKeys.delete(getCellKey(rowId, columnId))
  ) {
    listener();
  }
  return () => {
    cellListeners.delete(listener);
    if (cellListeners.size > 0) return;
    rowListeners.delete(columnId);
    if (rowListeners.size === 0) listeners.delete(rowId);
  };
}

const cellUpdateStores = new WeakMap<object, CellUpdateStore>();

function getCellUpdateStore(table: DataGridInstance) {
  let store = cellUpdateStores.get(table);
  if (!store) {
    store = {
      listeners: new Map(),
      queued: new Map(),
      deferred: new Map(),
      lateKeys: new Set(),
      pending: new Set(),
      copies: new Map(),
      notify: new Set(),
      recordedCells: new Map(),
      rowIndexes: new WeakMap(),
      reason: null,
      reported: null,
      undoStack: [],
      redoStack: [],
      isHistorySealed: false,
      addedRowsEntry: null,
      isFrameScheduled: false,
      frameHandle: 0,
      commitTimer: null,
    };
    cellUpdateStores.set(table, store);
  }
  return store;
}

const dependentColumnIdsCache = new WeakMap<object, string[]>();

function getDependentColumnIds(table: DataGridInstance) {
  const columns = table.getAllLeafColumns();
  let columnIds = dependentColumnIdsCache.get(columns);
  if (!columnIds) {
    columnIds = [];
    for (const column of columns) {
      const { accessorKey } = column.columnDef as { accessorKey?: unknown };
      if (accessorKey !== column.id || getHasCustomCellContent(column)) {
        columnIds.push(column.id);
      }
    }
    dependentColumnIdsCache.set(columns, columnIds);
  }
  return columnIds;
}

function applyRowValues(
  table: DataGridInstance,
  store: CellUpdateStore,
  rows: Map<string, RowValues>,
) {
  const coreRowsById = table.getCoreRowModel().rowsById;
  const shownRowsById = table.getRowModel().rowsById;
  let dependentColumnIds: string[] | undefined;

  for (const [rowId, values] of rows) {
    const row = coreRowsById[rowId];
    if (!row) continue;

    const current = row.original as RowValues;
    const rowListeners = store.listeners.get(rowId);
    let copy: RowValues | null = null;

    if (rowListeners) {
      for (const columnId in values) {
        const value = values[columnId];
        if (Object.is(current[columnId], value)) continue;
        copy ??= getRowCopy(store, rowId, current);
        copy[columnId] = value;
        const cellListeners = rowListeners.get(columnId);
        if (cellListeners) store.notify.add(cellListeners);
      }
      if (!copy) continue;
      dependentColumnIds ??= getDependentColumnIds(table);
      for (const dependentColumnId of dependentColumnIds) {
        const cellListeners = rowListeners.get(dependentColumnId);
        if (cellListeners) store.notify.add(cellListeners);
      }
    } else {
      copy = Object.assign(getRowCopy(store, rowId, current), values);
    }

    const shownRow = shownRowsById[rowId];
    for (const target of shownRow && shownRow !== row
      ? [row, shownRow]
      : [row]) {
      target.original = copy;
      patchedRows.add(target);
      if (getHasKeys(target._valuesCache)) {
        target._valuesCache = makeObjectMap();
      }
      if (getHasKeys(target._uniqueValuesCache)) {
        target._uniqueValuesCache = makeObjectMap();
      }
    }
  }
}

function getRowCopy(store: CellUpdateStore, rowId: string, current: RowValues) {
  const shown = store.copies.get(rowId);
  const copy = { ...current };
  store.copies.set(rowId, {
    base: shown && current === shown.copy ? shown.base : current,
    copy,
  });
  store.pending.add(rowId);
  return copy;
}

function updateEditableCells(
  table: DataGridInstance,
  updates: CellUpdate | CellUpdate[],
) {
  if (!table.getCanEditCells()) return 0;
  const updateArray = Array.isArray(updates) ? updates : [updates];
  const editableUpdates = updateArray.filter(({ columnId }) =>
    getCanEditCell(table, columnId),
  );
  if (editableUpdates.length === 0) return 0;
  runWithReason(table, "edit", () => updateCells(table, editableUpdates));
  return editableUpdates.length;
}

function runWithReason<T>(
  table: DataGridInstance,
  reason: DataChangeReason,
  fn: () => T,
): T {
  const store = getCellUpdateStore(table);
  if (store.reason) return fn();
  commitCellUpdates(table, store);
  store.reason = reason;
  try {
    return fn();
  } finally {
    store.reason = null;
  }
}

function commitCellUpdates(table: DataGridInstance, store: CellUpdateStore) {
  const { addedRowsEntry } = store;
  store.addedRowsEntry = null;
  if (store.commitTimer !== null) {
    clearTimeout(store.commitTimer);
    store.commitTimer = null;
  }
  flushCellUpdates(table, store, true);
  if (store.pending.size === 0) {
    store.recordedCells.clear();
    return;
  }

  if (!table.options.onDataChange) {
    store.pending.clear();
    store.copies.clear();
    store.recordedCells.clear();
    store.lateKeys.clear();
    return;
  }

  const rowsById = table.getCoreRowModel().rowsById;
  const data = getCurrentData(table, store);
  const nextData = [...data];
  const changes: CellChange[] = [];
  const recordedChanges: CellChange[] = [];
  for (const rowId of store.pending) {
    const shown = store.copies.get(rowId);
    const index = getDataIndex(table, data, rowId);
    if (!shown || index === -1) continue;
    const base = shown.base as RowValues;
    const dataRow = (data[index] ?? rowsById[rowId]?.original) as RowValues;
    const recordedColumnIds = store.recordedCells.get(rowId);
    const isSameBase = shown.base === dataRow;
    const nextRow = isSameBase ? shown.copy : { ...dataRow };
    let isRowChanged = false;
    for (const columnId in shown.copy) {
      const newValue = shown.copy[columnId];
      if (Object.is(newValue, base[columnId])) continue;
      if (!isSameBase) nextRow[columnId] = newValue;
      if (Object.is(newValue, dataRow[columnId])) continue;
      const change = {
        rowId,
        columnId,
        previousValue: dataRow[columnId],
        newValue,
      };
      changes.push(change);
      if (recordedColumnIds?.has(columnId)) recordedChanges.push(change);
      isRowChanged = true;
    }
    if (isRowChanged) nextData[index] = nextRow;
  }
  store.pending.clear();
  store.copies.clear();
  store.recordedCells.clear();
  store.lateKeys.clear();
  if (changes.length === 0) return;

  reportDataChange(table, store, nextData, {
    changes,
    addedRows: [],
    removedRows: [],
  });
  if (recordedChanges.length > 0) {
    pushHistory(
      table,
      store,
      {
        changes: recordedChanges,
        addedRows: [],
        removedRows: [],
        timestamp: Date.now(),
        editingCellKey: getEditingCellKey(table, recordedChanges),
      },
      addedRowsEntry,
    );
  }
}

function flushCellUpdates(
  table: DataGridInstance,
  store: CellUpdateStore,
  isComplete = false,
) {
  if (store.isFrameScheduled) {
    cancelFrame(store.frameHandle);
    store.isFrameScheduled = false;
  }
  if (store.queued.size > 0) {
    const shown = new Map<string, RowValues>();
    for (const [rowId, values] of store.queued) {
      const waiting = store.deferred.get(rowId);
      if (waiting) Object.assign(waiting, values);
      if (isComplete || store.listeners.has(rowId)) {
        shown.set(rowId, waiting ?? values);
        if (waiting) store.deferred.delete(rowId);
      } else if (!waiting) {
        store.deferred.set(rowId, values);
      }
    }
    store.queued.clear();
    applyRowValues(table, store, shown);
  }
  if (isComplete && store.deferred.size > 0) {
    applyRowValues(table, store, store.deferred);
    store.deferred.clear();
  }
  notifyCells(store);
}

function cancelFrame(handle: ReturnType<typeof setTimeout> | number) {
  if (
    typeof cancelAnimationFrame === "function" &&
    typeof handle === "number"
  ) {
    cancelAnimationFrame(handle);
  } else {
    clearTimeout(handle);
  }
}

function notifyCells(store: CellUpdateStore) {
  const notify = [...store.notify];
  store.notify.clear();
  for (const cellListeners of notify) {
    for (const listener of cellListeners) listener();
  }
}

function getCurrentData(table: DataGridInstance, store: CellUpdateStore) {
  const { reported } = store;
  const { data } = table.options;
  return reported?.from === data &&
    reported.coreRowModelVersion === coreRowModelVersions.get(table)
    ? reported.data
    : data;
}

function getDataIndex(
  table: DataGridInstance,
  data: readonly RowData[],
  rowId: string,
) {
  if (data === table.options.data) {
    return table.getCoreRowModel().rowsById[rowId]?.index ?? -1;
  }
  const { rowIndexes } = getCellUpdateStore(table);
  let indexes = rowIndexes.get(data);
  if (!indexes) {
    indexes = new Map();
    for (let index = 0; index < data.length; index++) {
      const row = data[index];
      if (row !== undefined) indexes.set(table.getRowId(row, index), index);
    }
    rowIndexes.set(data, indexes);
  }
  return indexes.get(rowId) ?? -1;
}

function reportDataChange(
  table: DataGridInstance,
  store: CellUpdateStore,
  nextData: RowData[],
  details: Omit<DataChangeDetails<RowData>, "reason">,
) {
  table.getCoreRowModel();
  store.reported = {
    from: table.options.data,
    data: nextData,
    coreRowModelVersion: coreRowModelVersions.get(table),
  };
  table.options.onDataChange?.(nextData, {
    reason: store.reason ?? "update-cells",
    ...details,
  });
  clearPasteCellErrors(
    table,
    new Set(
      details.changes.map((change) =>
        getCellKey(change.rowId, change.columnId),
      ),
    ),
  );
}

const pasteCellErrors = new WeakSet<CellError>();

function clearPasteCellErrors(table: DataGridInstance, cellKeys: Set<string>) {
  const getIsCleared = (error: CellError) =>
    pasteCellErrors.has(error) &&
    cellKeys.has(getCellKey(error.rowId, error.columnId));
  if (cellKeys.size === 0 || !table.getCellErrors().some(getIsCleared)) return;
  table.setCellErrors((errors) =>
    errors.filter((error) => !getIsCleared(error)),
  );
}

function pushHistory(
  table: DataGridInstance,
  store: CellUpdateStore,
  entry: HistoryEntry,
  addedRowsEntry: HistoryEntry | null = null,
) {
  if (!getIsUndoRedoEnabled(table)) return;
  const last = store.undoStack.at(-1);
  if (last && last === addedRowsEntry && getIsCellsOnly(entry)) {
    mergeIntoAddedRowsEntry(table, last, entry);
    store.redoStack = [];
    setUndoRedoState(table, store);
    return;
  }
  const byKey = new Map(
    last?.changes.map((change) => [
      getCellKey(change.rowId, change.columnId),
      change,
    ]),
  );

  if (
    last &&
    !store.isHistorySealed &&
    getIsCellsOnly(last) &&
    getIsCellsOnly(entry) &&
    (entry.timestamp - last.timestamp < HISTORY_MERGE_DELAY_MS ||
      (entry.editingCellKey !== undefined &&
        entry.editingCellKey === last.editingCellKey)) &&
    entry.changes.every((change) => {
      const existing = byKey.get(getCellKey(change.rowId, change.columnId));
      return (
        existing !== undefined &&
        getIsSameCellValue(existing.newValue, change.previousValue)
      );
    })
  ) {
    for (const change of entry.changes) {
      const key = getCellKey(change.rowId, change.columnId);
      const existing = byKey.get(key);
      byKey.set(
        key,
        existing ? { ...existing, newValue: change.newValue } : change,
      );
    }
    last.changes = [...byKey.values()].filter(
      (change) => !Object.is(change.previousValue, change.newValue),
    );
    last.timestamp = entry.timestamp;
    if (last.changes.length === 0) store.undoStack.pop();
  } else {
    store.undoStack.push(entry);
    const maxHistory = table.options.maxHistory ?? DEFAULT_MAX_HISTORY;
    if (store.undoStack.length > maxHistory) store.undoStack.shift();
  }

  store.isHistorySealed = false;
  store.redoStack = [];
  setUndoRedoState(table, store);
}

function mergeIntoAddedRowsEntry(
  table: DataGridInstance,
  entry: HistoryEntry,
  cellsEntry: HistoryEntry,
) {
  const addedRowsById = new Map<
    string,
    { added: IndexedRow; values: RowValues }
  >(
    entry.addedRows.map((added) => [
      table.getRowId(added.row, added.index),
      { added, values: {} },
    ]),
  );
  for (const change of cellsEntry.changes) {
    const addedRow = addedRowsById.get(change.rowId);
    if (addedRow) addedRow.values[change.columnId] = change.newValue;
    else entry.changes.push(change);
  }
  for (const { added, values } of addedRowsById.values()) {
    if (getHasKeys(values)) {
      added.row = { ...(added.row as RowValues), ...values };
    }
  }
  entry.timestamp = cellsEntry.timestamp;
}

function getEditingCellKey(table: DataGridInstance, changes: CellChange[]) {
  const editingCell = table.atoms.editingCell.get();
  const [change] = changes;
  if (
    !change ||
    changes.length !== 1 ||
    change.rowId !== editingCell?.rowId ||
    change.columnId !== editingCell.columnId
  ) {
    return undefined;
  }
  return getCellKey(change.rowId, change.columnId);
}

function sealHistory(table: DataGridInstance) {
  getCellUpdateStore(table).isHistorySealed = true;
}

function getIsUndoRedoEnabled(table: DataGridInstance) {
  const { enableUndoRedo, readOnly } = table.options;
  return enableUndoRedo ?? !readOnly;
}

function getIsCellsOnly(step: HistoryEntry) {
  return step.addedRows.length === 0 && step.removedRows.length === 0;
}

function setUndoRedoState(table: DataGridInstance, store: CellUpdateStore) {
  const canUndo = store.undoStack.length > 0;
  const canRedo = store.redoStack.length > 0;
  const current = table.atoms.undoRedo?.get();
  if (current?.canUndo === canUndo && current.canRedo === canRedo) return;
  setStateSlice(table, "undoRedo", { canUndo, canRedo });
}

function getCanEditCell(table: DataGridInstance, columnId: string) {
  const column = table.getAllFlatColumnsById()[columnId];
  return column ? column.getCanEdit() : table.getCanEditCells();
}

function getEmptyValueForColumn(table: DataGridInstance, columnId: string) {
  const column = table.getAllFlatColumnsById()[columnId];
  return getEmptyCellValue(column?.columnDef.meta);
}

function addRows(
  table: DataGridInstance,
  rows: RowData[],
  options: AddRowsOptions | AddRowsOptions[] = {},
) {
  const store = getCellUpdateStore(table);
  const data = getCurrentData(table, store);

  const getAnchorIndex = (rowOptions: AddRowsOptions = {}) => {
    const { afterRowId, beforeRowId } = rowOptions;
    const anchorRowId = afterRowId ?? beforeRowId;
    if (anchorRowId === undefined) return data.length;
    const anchorIndex = getDataIndex(table, data, anchorRowId);
    if (anchorIndex === -1) return data.length;
    return afterRowId === undefined ? anchorIndex : anchorIndex + 1;
  };

  const inserts = rows
    .map((row, order) => ({
      row,
      order,
      index: getAnchorIndex(
        isAddRowsOptionsList(options) ? options[order] : options,
      ),
    }))
    .sort((a, b) => a.index - b.index);
  const indexes: number[] = [];
  for (const [offset, insert] of inserts.entries()) {
    insert.index += offset;
    indexes[insert.order] = insert.index;
  }

  applyRowChanges(table, store, inserts, []);
  return rows.map((row, order) => table.getRowId(row, indexes[order] ?? 0));
}

function isAddRowsOptionsList(
  options: AddRowsOptions | AddRowsOptions[],
): options is AddRowsOptions[] {
  return Array.isArray(options);
}

function applyRowChanges(
  table: DataGridInstance,
  store: CellUpdateStore,
  inserts: RowInsert[],
  removedRowIds: string[],
  history = true,
) {
  commitCellUpdates(table, store);
  const data = getCurrentData(table, store);

  const removedRows: IndexedRow[] = [];
  for (const rowId of removedRowIds) {
    const index = getDataIndex(table, data, rowId);
    const row = data[index];
    if (index !== -1 && row !== undefined) removedRows.push({ row, index });
  }
  removedRows.sort((a, b) => a.index - b.index);

  let remaining: RowData[] = [...data];
  if (removedRows.length > 0) {
    const removedIndexes = new Set(removedRows.map(({ index }) => index));
    remaining = data.filter((_, index) => !removedIndexes.has(index));
  }

  const addedRows: IndexedRow[] = inserts
    .map(({ row, index }) => ({
      row,
      index: Math.max(0, index ?? Number.POSITIVE_INFINITY),
    }))
    .sort((a, b) => a.index - b.index);
  const nextData: RowData[] = [];
  let insertAt = 0;
  for (let index = 0; index <= remaining.length; index++) {
    while (insertAt < addedRows.length) {
      const insert = addedRows[insertAt];
      if (!insert || insert.index > nextData.length) break;
      insert.index = nextData.length;
      nextData.push(insert.row);
      insertAt++;
    }
    if (index < remaining.length) nextData.push(remaining[index] as RowData);
  }
  for (; insertAt < addedRows.length; insertAt++) {
    const insert = addedRows[insertAt];
    if (!insert) continue;
    insert.index = nextData.length;
    nextData.push(insert.row);
  }

  if (addedRows.length === 0 && removedRows.length === 0) return addedRows;
  rowChangeHints.set(nextData, {
    from: data,
    removedIndexes: removedRows.map(({ index }) => index),
    insertedIndexes: addedRows.map(({ index }) => index),
  });
  reportDataChange(table, store, nextData, {
    changes: [],
    addedRows: addedRows.map(({ row }) => row),
    removedRows: removedRows.map(({ row }) => row),
  });
  if (history) {
    pushHistory(table, store, {
      changes: [],
      addedRows,
      removedRows,
      timestamp: Date.now(),
    });
    store.isHistorySealed = true;
  }
  return addedRows;
}

function deleteRows(table: DataGridInstance, rowIds: string[]) {
  if (rowIds.length === 0) return;

  const rowIdSet = new Set(rowIds);
  const rows = table.getRowModel().rows;
  const deletedRows: typeof rows = [];
  let firstDeletedIndex = -1;
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    if (!row || !rowIdSet.has(row.id)) continue;
    if (firstDeletedIndex === -1) firstDeletedIndex = index;
    deletedRows.push(row);
  }
  if (firstDeletedIndex === -1) return;

  let nextFocusedRow = rows[firstDeletedIndex - 1];
  for (let index = firstDeletedIndex + 1; index < rows.length; index++) {
    const row = rows[index];
    if (row && !rowIdSet.has(row.id)) {
      nextFocusedRow = row;
      break;
    }
  }
  const focusedColumn = table.getFocusedCell()?.column;
  const focusedColumnId =
    focusedColumn && !getIsDataColumn(focusedColumn)
      ? getDataColumnIds(table)[0]
      : focusedColumn?.id;

  applyRowChanges(
    table,
    getCellUpdateStore(table),
    [],
    deletedRows.map((row) => row.id),
  );

  table.resetEditingCell(true);
  table.resetRowSelection(true);
  if (nextFocusedRow && focusedColumnId) {
    table.setFocusedCell(nextFocusedRow.id, focusedColumnId);
    table.options.onCellFocus?.({
      rowId: nextFocusedRow.id,
      columnId: focusedColumnId,
    });
  } else {
    table.resetCellSelection(true);
  }
}

function undo(table: DataGridInstance) {
  const store = getCellUpdateStore(table);
  if (getIsHistoryStale(table, store)) {
    clearHistory(table);
    return 0;
  }
  const entry = store.undoStack.pop();
  if (!entry) return 0;
  return applyHistoryEntry(table, store, entry, "undo");
}

function getIsHistoryStale(table: DataGridInstance, store: CellUpdateStore) {
  return (
    !table.options.getRowId &&
    store.reported !== null &&
    getCurrentData(table, store) !== store.reported.data
  );
}

function clearHistory(table: DataGridInstance) {
  const store = getCellUpdateStore(table);
  store.undoStack = [];
  store.redoStack = [];
  setUndoRedoState(table, store);
}

function applyHistoryEntry(
  table: DataGridInstance,
  store: CellUpdateStore,
  entry: HistoryEntry,
  reason: UndoRedoSkip["reason"],
) {
  const isUndo = reason === "undo";
  const recordedCount = entry.changes.length;
  const applyCells = () => {
    const data = getCurrentData(table, store);
    entry.changes = entry.changes.filter(
      ({ rowId, columnId, previousValue, newValue }) => {
        const row = data[getDataIndex(table, data, rowId)] as
          | RowValues
          | undefined;
        return (
          !!row &&
          getIsSameCellValue(row[columnId], isUndo ? newValue : previousValue)
        );
      },
    );
    updateCells(
      table,
      entry.changes.map(({ rowId, columnId, previousValue, newValue }) => ({
        rowId,
        columnId,
        value: isUndo ? previousValue : newValue,
      })),
      { history: false },
    );
  };
  const getRowIds = (rows: IndexedRow[]) =>
    rows.map(({ row, index }) => table.getRowId(row, index));
  const getMissingRows = (rows: IndexedRow[]) => {
    if (!table.options.getRowId) return rows;
    const data = getCurrentData(table, store);
    return rows.filter(
      ({ row, index }) =>
        getDataIndex(table, data, table.getRowId(row, index)) === -1,
    );
  };
  const applyRows = () =>
    isUndo
      ? applyRowChanges(
          table,
          store,
          getMissingRows(entry.removedRows),
          getRowIds(entry.addedRows),
          false,
        )
      : applyRowChanges(
          table,
          store,
          getMissingRows(entry.addedRows),
          getRowIds(entry.removedRows),
          false,
        );

  if (isUndo) {
    applyCells();
    applyRows();
  } else {
    applyRows();
    applyCells();
  }

  const appliedCount =
    entry.changes.length + entry.addedRows.length + entry.removedRows.length;
  if (appliedCount > 0) {
    (isUndo ? store.redoStack : store.undoStack).push(entry);
  }
  store.isHistorySealed = true;
  setUndoRedoState(table, store);

  const skippedCount = recordedCount - entry.changes.length;
  if (skippedCount > 0) {
    table.options.onUndoRedoSkip?.({ reason, appliedCount, skippedCount });
  }
  return appliedCount;
}

function updateCells(
  table: DataGridInstance,
  updates: CellUpdate | RowUpdate | (CellUpdate | RowUpdate)[],
  options?: UpdateCellsOptions,
) {
  const updateArray = Array.isArray(updates) ? updates : [updates];
  if (updateArray.length === 0) return;
  const store = getCellUpdateStore(table);

  if (options?.history ?? !options?.batch) {
    for (const update of updateArray) {
      let columnIds = store.recordedCells.get(update.rowId);
      if (!columnIds) {
        columnIds = new Set();
        store.recordedCells.set(update.rowId, columnIds);
      }
      if ("values" in update) {
        for (const columnId in update.values) columnIds.add(columnId);
      } else {
        columnIds.add(update.columnId);
      }
    }
  }

  if (options?.batch) {
    mergeUpdates(updateArray, (rowId) =>
      store.listeners.has(rowId) ? store.queued : store.deferred,
    );
    if (store.queued.size > 0 && !store.isFrameScheduled) {
      store.isFrameScheduled = true;
      store.frameHandle = requestFrame(() => {
        store.isFrameScheduled = false;
        flushCellUpdates(table, store);
      });
    }
    store.commitTimer ??= setTimeout(
      () => commitCellUpdates(table, store),
      table.options.batchUpdateDelay ?? DEFAULT_BATCH_UPDATE_DELAY_MS,
    );
    return;
  }

  flushCellUpdates(table, store, true);
  const rows = new Map<string, RowValues>();
  mergeUpdates(updateArray, () => rows);
  applyRowValues(table, store, rows);
  commitCellUpdates(table, store);
}

function mergeUpdates(
  updates: (CellUpdate | RowUpdate)[],
  getTarget: (rowId: string) => Map<string, RowValues>,
) {
  for (const update of updates) {
    const target = getTarget(update.rowId);
    let values = target.get(update.rowId);
    if (!values) {
      values = {};
      target.set(update.rowId, values);
    }
    if ("values" in update) Object.assign(values, update.values);
    else values[update.columnId] = update.value;
  }
}

function requestFrame(callback: () => void) {
  return typeof requestAnimationFrame === "function"
    ? requestAnimationFrame(callback)
    : setTimeout(callback, 16);
}

function redo(table: DataGridInstance) {
  const store = getCellUpdateStore(table);
  if (getIsHistoryStale(table, store)) {
    clearHistory(table);
    return 0;
  }
  const entry = store.redoStack.pop();
  if (!entry) return 0;
  return applyHistoryEntry(table, store, entry, "redo");
}

function autoResetHistory(table: DataGridInstance) {
  if (getIsHistoryStale(table, getCellUpdateStore(table))) clearHistory(table);
}

const DEFAULT_PAGE_SIZE = 10;
const HORIZONTAL_PAGE_SIZE = 5;

const dataGridNavigationFeature: TableFeature = {
  getInitialState: (initialState) => ({
    focusedHeaderColumnId: null,
    ...initialState,
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataGridNavigation = {
      onFocusedHeaderColumnIdChange: makeStateUpdater(
        "focusedHeaderColumnId",
        table,
      ),
    };
    return options;
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table);

    assignTableAPIs("dataGridNavigationFeature", table, {
      table_getNavigationTarget: {
        fn: (
          from: CellPosition,
          direction: NavigationDirection,
          options?: NavigateOptions,
        ) => getNavigationTarget(instance, from, direction, options),
      },
      table_navigate: {
        fn: (direction: NavigationDirection, options?: NavigateOptions) =>
          navigate(instance, direction, options),
      },
      table_scrollToCell: {
        fn: (rowId: string, columnId: string) =>
          instance.options.onCellScroll?.({ rowId, columnId }),
      },
      table_getFocusedHeaderColumnId: {
        fn: () => instance.atoms.focusedHeaderColumnId.get(),
      },
      table_setFocusedHeaderColumnId: {
        fn: (updater: Updater<string | null>) =>
          setStateSlice(instance, "focusedHeaderColumnId", updater),
      },
    });
  },
};

function navigate(
  table: DataGridInstance,
  direction: NavigationDirection,
  options: NavigateOptions = {},
) {
  const ranges = table.atoms.cellSelection.get();
  const activeRange = ranges[ranges.length - 1];
  if (!activeRange) return null;

  if (!options.extend) {
    const target = getNavigationTarget(
      table,
      { rowId: activeRange.anchorRowId, columnId: activeRange.anchorColumnId },
      direction,
      options,
    );
    if (!target) return null;
    table.setFocusedCell(target.rowId, target.columnId);
    table.setEditingCell(null);
    return target;
  }

  const target = getNavigationTarget(
    table,
    { rowId: activeRange.focusRowId, columnId: activeRange.focusColumnId },
    direction,
    options,
  );
  if (!target) return null;
  table.setCellSelection([
    ...ranges.slice(0, -1),
    {
      ...activeRange,
      focusRowId: target.rowId,
      focusColumnId: target.columnId,
    },
  ]);
  return target;
}

function getNavigationTarget(
  table: DataGridInstance,
  from: CellPosition,
  direction: NavigationDirection,
  options: NavigateOptions = {},
): CellPosition | null {
  const rows = table.getRowModel().rows;
  const rowIndex = getRowDisplayIndex(table, from.rowId);
  if (rowIndex === -1) return null;

  const columnIds = getDisplayColumns(table).map((column) => column.id);
  const dataColumnIds = getDataColumnIds(table);
  const firstDataColumnId = dataColumnIds[0];
  const lastDataColumnId = dataColumnIds[dataColumnIds.length - 1];
  const lastRowIndex = rows.length - 1;
  const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;

  let nextRowIndex = rowIndex;
  let nextColumnId = from.columnId;

  switch (direction) {
    case "up":
      nextRowIndex = Math.max(0, rowIndex - 1);
      break;
    case "down":
      nextRowIndex = Math.min(lastRowIndex, rowIndex + 1);
      break;
    case "left":
    case "right": {
      const horizontalIds = options.extend ? dataColumnIds : columnIds;
      const columnIndex = horizontalIds.indexOf(from.columnId);
      const step =
        (direction === "right") !== (table.options.dir === "rtl") ? 1 : -1;
      const adjacentColumnId = horizontalIds[columnIndex + step];
      if (columnIndex !== -1 && adjacentColumnId) {
        nextColumnId = adjacentColumnId;
      }
      break;
    }
    case "home":
      nextColumnId = firstDataColumnId ?? from.columnId;
      break;
    case "end":
      nextColumnId = lastDataColumnId ?? from.columnId;
      break;
    case "ctrl+home":
      nextRowIndex = 0;
      nextColumnId = firstDataColumnId ?? from.columnId;
      break;
    case "ctrl+end":
      nextRowIndex = lastRowIndex;
      nextColumnId = lastDataColumnId ?? from.columnId;
      break;
    case "ctrl+up":
      nextRowIndex = 0;
      break;
    case "ctrl+down":
      nextRowIndex = lastRowIndex;
      break;
    case "pageup":
      nextRowIndex = Math.max(0, rowIndex - pageSize);
      break;
    case "pagedown":
      nextRowIndex = Math.min(lastRowIndex, rowIndex + pageSize);
      break;
    case "pageleft":
    case "pageright": {
      const columnIndex = dataColumnIds.indexOf(from.columnId);
      if (columnIndex === -1) break;
      const step =
        direction === "pageright"
          ? HORIZONTAL_PAGE_SIZE
          : -HORIZONTAL_PAGE_SIZE;
      nextColumnId =
        dataColumnIds[clamp(columnIndex + step, 0, dataColumnIds.length - 1)] ??
        from.columnId;
      break;
    }
    case "tab":
    case "shift+tab": {
      const dataColumnIdSet = new Set(dataColumnIds);
      const target = getTabTargetCell({
        rowIndex,
        columnId: from.columnId,
        columnIds,
        rowCount: rows.length,
        isBackward: direction === "shift+tab",
        getIsColumnTabbable: (columnId) => dataColumnIdSet.has(columnId),
      });
      if (!target) return null;
      nextRowIndex = target.rowIndex;
      nextColumnId = target.columnId;
      break;
    }
  }

  const nextRow = rows[nextRowIndex];
  if (!nextRow) return null;
  if (nextRow.id === from.rowId && nextColumnId === from.columnId) return null;

  return { rowId: nextRow.id, columnId: nextColumnId };
}

const DEFAULT_PASTE_DIALOG: PasteDialogState = {
  open: false,
  rowsNeeded: 0,
  clipboardText: "",
};
// Resolving 2,000 scattered ranges takes the table seconds.
const MAX_PASTED_RANGES = 100;
const ROWS_ADD_POLL_INTERVAL_MS = 100;
const ROWS_ADD_POLL_ATTEMPTS = 50;

const dataGridClipboardFeature: TableFeature = {
  getInitialState: (initialState) => ({
    cutCellGrid: [],
    pasteDialog: DEFAULT_PASTE_DIALOG,
    ...initialState,
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataGridClipboard = {
      onCutCellGridChange: makeStateUpdater("cutCellGrid", table),
      onPasteDialogChange: makeStateUpdater("pasteDialog", table),
    };
    return options;
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table);

    const setCutCellGrid = (updater: Updater<(CellPosition | null)[][]>) =>
      setStateSlice(instance, "cutCellGrid", updater);
    const setPasteDialog = (updater: Updater<PasteDialogState>) =>
      setStateSlice(instance, "pasteDialog", updater);

    assignTableAPIs("dataGridClipboardFeature", table, {
      table_getSelectedCells: {
        fn: () => getSelectedCells(instance),
      },
      table_getCanEditSelectedCells: {
        fn: () => getCanEditSelectedCells(instance),
      },
      table_getCanCut: {
        fn: () =>
          instance.getCanEditCells() && instance.options.enableCut !== false,
      },
      table_getCanPaste: {
        fn: () => instance.getCanEditCells() && !!instance.options.enablePaste,
      },
      table_getCutCellGrid: {
        fn: () => instance.atoms.cutCellGrid.get(),
      },
      table_setCutCellGrid: { fn: setCutCellGrid },
      table_resetCutCellGrid: {
        fn: (defaultState?: boolean) =>
          setCutCellGrid(
            defaultState ? [] : (instance.initialState.cutCellGrid ?? []),
          ),
      },
      table_getPasteDialog: {
        fn: () => instance.atoms.pasteDialog.get(),
      },
      table_setPasteDialog: { fn: setPasteDialog },
      table_resetPasteDialog: {
        fn: (defaultState?: boolean) =>
          setPasteDialog(
            defaultState
              ? DEFAULT_PASTE_DIALOG
              : (instance.initialState.pasteDialog ?? DEFAULT_PASTE_DIALOG),
          ),
      },
      table_copySelectedCells: {
        fn: () => writeSelectedCells(instance, false),
      },
      table_cutSelectedCells: {
        fn: () => writeSelectedCells(instance, true),
      },
      table_pasteCells: {
        fn: (options?: PasteCellsOptions) => pasteCells(instance, options),
      },
    });
  },
};

let gridClipboard: {
  text: string;
  numberTexts: Set<string>;
} | null = null;

async function writeSelectedCells(table: DataGridInstance, isCut: boolean) {
  const notify = table.options.onClipboardNotice;
  if (isCut && !(table.getCanCut() && table.getCanEditSelectedCells())) return;

  const serialized = serializeSelectedCells(table, isCut);
  if (!serialized) return;

  let cutCellGrid = isCut ? serialized.cellGrid : [];
  let cellCount = serialized.cellCount;
  if (isCut) {
    const columnIds = getDataColumnIds(table);
    const editableColumnIds = new Set(
      columnIds.filter((columnId) => getCanEditCell(table, columnId)),
    );
    if (editableColumnIds.size < columnIds.length) {
      cellCount = 0;
      cutCellGrid = serialized.cellGrid.map((row) =>
        row.map((cell) => {
          if (!cell || !editableColumnIds.has(cell.columnId)) return null;
          cellCount++;
          return cell;
        }),
      );
    }
  }

  try {
    await navigator.clipboard.writeText(serialized.text);
    gridClipboard = {
      text: serialized.text,
      numberTexts: getSelectedNumberTexts(table),
    };
    if (isCut) table.setCutCellGrid(cutCellGrid);
    else if (table.atoms.cutCellGrid.get().length > 0)
      table.resetCutCellGrid(true);
    notify?.({
      variant: "success",
      message: `${pluralizeCells(cellCount)} ${isCut ? "cut" : "copied"}`,
    });
  } catch (error) {
    notify?.({
      variant: "error",
      message:
        error instanceof Error
          ? error.message
          : `Failed to ${isCut ? "cut" : "copy"} to clipboard`,
    });
  }
}

function getSelectedNumberTexts(table: DataGridInstance) {
  const texts = new Set<string>();
  for (const { rowId, columnId } of getSelectedCells(table)) {
    const meta = table.getColumn(columnId)?.columnDef.meta;
    if (meta?.variant !== "number" || meta.formatValue) continue;
    const value = table.getRow(rowId, true)?.getValue(columnId);
    if (typeof value === "number" && Number.isFinite(value)) {
      texts.add(String(value));
    }
  }
  return texts;
}

function serializeSelectedCells(
  table: DataGridInstance,
  includeCellGrid: boolean,
) {
  const bounds = table.getCellSelectionBounds();
  const [bound] = bounds;
  if (bounds.length === 1 && bound) {
    return serializeCellRange(table, bound, includeCellGrid);
  }

  const cells = getSelectedCells(table);
  if (cells.length === 0) return null;

  const cellKeys = new Set(cells.map((c) => getCellKey(c.rowId, c.columnId)));
  const rowIds = new Set(cells.map((cell) => cell.rowId));
  const columnIdSet = new Set(cells.map((cell) => cell.columnId));
  const rows = table.getRowModel().rows.filter((row) => rowIds.has(row.id));
  const columnIds = getDataColumnIds(table).filter((id) => columnIdSet.has(id));

  const cellGrid = rows.map((row) =>
    columnIds.map((columnId) =>
      cellKeys.has(getCellKey(row.id, columnId))
        ? { rowId: row.id, columnId }
        : null,
    ),
  );

  const text = rows
    .map((row) => {
      const cellsByColumnId = row.getAllCellsByColumnId();
      return columnIds
        .map((columnId) => {
          if (!cellKeys.has(getCellKey(row.id, columnId))) return "";
          const cell = cellsByColumnId[columnId];
          return cell
            ? quoteTsvField(
                getCopiedText(cell.getValue(), cell.column.columnDef.meta),
              )
            : "";
        })
        .join("\t");
    })
    .join("\n");

  return { text, cellGrid, cellCount: cells.length };
}

function getCopiedText(value: unknown, meta: DataGridColumnMeta | undefined) {
  return value instanceof Date && !meta?.formatValue
    ? formatDateTimeToString(value)
    : serializeCellValue(value, meta);
}

function serializeCellRange(
  table: DataGridInstance,
  bound: ReturnType<DataGridInstance["getCellSelectionBounds"]>[number],
  includeCellGrid: boolean,
) {
  const columnIndexes = table.getCellSelectionColumnIndexes();
  const columns = getDataColumns(table).filter((column) => {
    const columnIndex = columnIndexes[column.id] ?? -1;
    return (
      columnIndex >= bound.minColumnIndex && columnIndex <= bound.maxColumnIndex
    );
  });
  const rows = table
    .getRowModel()
    .rows.slice(bound.minRowIndex, bound.maxRowIndex + 1);
  if (columns.length === 0 || rows.length === 0) return null;

  const readValues = columns.map(getColumnValueReader);
  const metas = columns.map((column) => column.columnDef.meta);
  const lines: string[] = [];
  for (const row of rows) {
    let line = "";
    for (let index = 0; index < columns.length; index++) {
      if (index > 0) line += "\t";
      line += quoteTsvField(
        getCopiedText(readValues[index]?.(row), metas[index]),
      );
    }
    lines.push(line);
  }

  return {
    text: lines.join("\n"),
    cellGrid: includeCellGrid
      ? rows.map((row) =>
          columns.map((column) => ({ rowId: row.id, columnId: column.id })),
        )
      : [],
    cellCount: rows.length * columns.length,
  };
}

function quoteTsvField(field: string) {
  return /[\t\n\r]/.test(field) || field.startsWith('"')
    ? `"${field.replaceAll('"', '""')}"`
    : field;
}

function getCanEditSelectedCells(table: DataGridInstance) {
  const bounds = table.getCellSelectionBounds();
  if (bounds.length === 0) return false;

  const rowCount = table.getRowModel().rows.length;
  const columnIds = getSelectionColumnIds(table);
  const dataColumnIds = new Set(getDataColumnIds(table));

  return bounds.some((bound) => {
    if (bound.minRowIndex >= rowCount) return false;
    for (
      let columnIndex = bound.minColumnIndex;
      columnIndex <= bound.maxColumnIndex;
      columnIndex++
    ) {
      const columnId = columnIds[columnIndex];
      if (
        columnId &&
        dataColumnIds.has(columnId) &&
        getCanEditCell(table, columnId)
      ) {
        return true;
      }
    }
    return false;
  });
}

function getSelectedCells(table: DataGridInstance) {
  const bounds = table.getCellSelectionBounds();
  if (bounds.length === 0) return [];

  const rows = table.getRowModel().rows;
  const columnIds = getSelectionColumnIds(table);
  const dataColumnIds = new Set(getDataColumnIds(table));

  const cells: CellPosition[] = [];
  for (const bound of bounds) {
    for (
      let rowIndex = bound.minRowIndex;
      rowIndex <= bound.maxRowIndex;
      rowIndex++
    ) {
      const rowId = rows[rowIndex]?.id;
      if (!rowId) continue;

      for (
        let columnIndex = bound.minColumnIndex;
        columnIndex <= bound.maxColumnIndex;
        columnIndex++
      ) {
        const columnId = columnIds[columnIndex];
        if (columnId && dataColumnIds.has(columnId)) {
          cells.push({ rowId, columnId });
        }
      }
    }
  }
  return cells;
}

function getSelectionColumnIds(table: DataGridInstance) {
  const columnIds: string[] = [];
  for (const [columnId, columnIndex] of Object.entries(
    table.getCellSelectionColumnIndexes(),
  )) {
    columnIds[columnIndex] = columnId;
  }
  return columnIds;
}

function getDataColumns(table: DataGridInstance) {
  return getDisplayColumns(table).filter(getIsDataColumn);
}

function getDataColumnIds(table: DataGridInstance) {
  return getDataColumns(table).map((column) => column.id);
}

function pluralizeCells(count: number) {
  return `${count} cell${count !== 1 ? "s" : ""}`;
}

async function pasteCells(
  table: DataGridInstance,
  { expandRows = false }: PasteCellsOptions = {},
) {
  const { createRow } = table.options;
  const notify = table.options.onClipboardNotice;
  if (!table.getCanEditCells()) return;

  const focusedCell = table.getFocusedCell();
  if (!focusedCell) return;

  const pasteDialog = table.atoms.pasteDialog.get();
  const dataColumnIds = getDataColumnIds(table);

  try {
    const clipboardText =
      pasteDialog.clipboardText || (await navigator.clipboard.readText());
    if (!clipboardText) return;

    const target = getPasteTarget(
      table,
      { rowId: focusedCell.row.id, columnId: focusedCell.column.id },
      parseTsv(clipboardText, dataColumnIds.length),
      dataColumnIds,
    );
    if (target.rowIndex === -1 || target.columnIndex === -1) return;

    const targetRowIds = table
      .getRowModel()
      .rows.slice(target.rowIndex, target.rowIndex + target.values.length)
      .map((row) => row.id);
    let addedRowCount = 0;
    let addedRowsEntry: HistoryEntry | undefined;
    const rowsNeeded = target.values.length - targetRowIds.length;

    if (rowsNeeded > 0 && createRow) {
      if (!expandRows && !pasteDialog.clipboardText) {
        table.setPasteDialog({ open: true, rowsNeeded, clipboardText });
        return;
      }
      if (expandRows) {
        const newRows: RowData[] = [];
        for (let i = 0; i < rowsNeeded; i++) {
          const row = await createRow({ reason: "paste" });
          if (row) newRows.push(row);
        }
        const store = getCellUpdateStore(table);
        const lastEntry = store.undoStack.at(-1);
        const previousRowIds = new Set(
          table.getCoreRowModel().rows.map((row) => row.id),
        );
        const addedRowIds = runWithReason(table, "paste", () =>
          table.addRows(newRows),
        );
        if (store.undoStack.at(-1) !== lastEntry) {
          addedRowsEntry = store.undoStack.at(-1);
        }
        addedRowCount = newRows.length;
        targetRowIds.push(
          ...(await waitForAddedRows(table, addedRowIds, previousRowIds)),
        );
      }
    }

    const cutCellGrid = table.atoms.cutCellGrid.get();
    const gridNumberTexts =
      clipboardText === gridClipboard?.text ? gridClipboard.numberTexts : null;
    const updates: CellUpdate[] = [];
    const cellErrors: CellError[] = [];
    let localeDecimalMark: ReturnType<typeof getLocaleDecimalMark> | undefined;
    const getPasteLocaleDecimalMark = () => {
      if (localeDecimalMark === undefined) {
        localeDecimalMark = getLocaleDecimalMark();
      }
      return localeDecimalMark;
    };
    const decimalMarks = new Map<
      number,
      ReturnType<typeof getPastedDecimalMark>
    >();
    const getColumnDecimalMark = (pasteColumnIndex: number) => {
      if (!decimalMarks.has(pasteColumnIndex)) {
        decimalMarks.set(
          pasteColumnIndex,
          getPastedDecimalMark(
            target.values.map((row) => row[pasteColumnIndex] ?? ""),
          ),
        );
      }
      return decimalMarks.get(pasteColumnIndex) ?? null;
    };
    const dateObjectColumns = new Map<string, boolean>();
    const getColumnHasDateObjects = (columnId: string) => {
      let hasDateObjects = dateObjectColumns.get(columnId);
      if (hasDateObjects === undefined) {
        hasDateObjects = getHasDateObjects(table, columnId);
        dateObjectColumns.set(columnId, hasDateObjects);
      }
      return hasDateObjects;
    };
    const writtenCellKeys = new Set<string>();
    const movedSourceCells: CellPosition[] = [];
    let skippedCount = 0;
    const startRowId = targetRowIds[0];
    if (!startRowId) return;
    const pastedRanges: CellSelectionState = [];
    let endColumnIndex = target.columnIndex;

    for (const [pasteRowIndex, pasteRow] of target.values.entries()) {
      const rowId = targetRowIds[pasteRowIndex];
      if (!rowId) break;

      for (const [pasteColumnIndex, text] of pasteRow.entries()) {
        const columnIndex = target.columnIndex + pasteColumnIndex;
        const columnId = dataColumnIds[columnIndex];
        if (!columnId) break;
        if (
          target.filledCellKeys &&
          !target.filledCellKeys.has(getCellKey(rowId, columnId))
        ) {
          continue;
        }

        const lastRange = pastedRanges.at(-1);
        if (
          lastRange?.anchorRowId === rowId &&
          lastRange.focusColumnId === dataColumnIds[columnIndex - 1]
        ) {
          lastRange.focusColumnId = columnId;
        } else {
          pastedRanges.push({
            anchorRowId: rowId,
            anchorColumnId: columnId,
            focusRowId: rowId,
            focusColumnId: columnId,
          });
        }
        endColumnIndex = Math.max(endColumnIndex, columnIndex);

        const column = table.getAllFlatColumnsById()[columnId];
        const canEdit = !!column?.getCanEdit();
        const parsed = canEdit
          ? parsePastedCellValue(text, column?.columnDef.meta, {
              isGridNumber: !!gridNumberTexts?.has(text),
              ...(column?.columnDef.meta?.variant === "number" && {
                decimalMark: getColumnDecimalMark(pasteColumnIndex),
                localeDecimalMark: getPasteLocaleDecimalMark(),
              }),
              ...(column?.columnDef.meta?.variant === "date" && {
                isDateObject: getColumnHasDateObjects(columnId),
              }),
            })
          : null;
        if (!parsed) {
          skippedCount++;
          if (canEdit) {
            cellErrors.push({
              rowId,
              columnId,
              message: getPasteErrorMessage(text),
            });
          }
          continue;
        }

        updates.push({ rowId, columnId, value: parsed.value });
        writtenCellKeys.add(getCellKey(rowId, columnId));

        const sourceCell = target.filledCellKeys
          ? cutCellGrid[0]?.[0]
          : cutCellGrid[pasteRowIndex]?.[pasteColumnIndex];
        if (sourceCell) movedSourceCells.push(sourceCell);
      }
    }

    if (updates.length > 0) {
      const clearedSourceUpdates = movedSourceCells
        .filter(
          (cell) => !writtenCellKeys.has(getCellKey(cell.rowId, cell.columnId)),
        )
        .map((cell) => ({
          ...cell,
          value: getEmptyValueForColumn(table, cell.columnId),
        }));
      table.resetCutCellGrid(true);
      runWithReason(table, "paste", () => {
        const store = getCellUpdateStore(table);
        store.addedRowsEntry = addedRowsEntry ?? null;
        try {
          updateEditableCells(table, [...updates, ...clearedSourceUpdates]);
        } finally {
          store.addedRowsEntry = null;
        }
      });

      const startColumnId = dataColumnIds[target.columnIndex];
      const endColumnId = dataColumnIds[endColumnIndex];
      const endRowId = pastedRanges.at(-1)?.anchorRowId;
      const startRange = pastedRanges[0];
      if (
        startRange &&
        (pastedRanges.length > 1 ||
          (target.filledCellKeys &&
            table.atoms.cellSelection.get().length > 1)) &&
        !getIsRowOrderFixed(table, targetRowIds)
      ) {
        const isFocusedCellFilled = target.filledCellKeys?.has(
          getCellKey(focusedCell.row.id, focusedCell.column.id),
        );
        const activeRange: CellSelectionState[number] = target.filledCellKeys
          ? {
              anchorRowId: focusedCell.row.id,
              anchorColumnId: focusedCell.column.id,
              focusRowId: focusedCell.row.id,
              focusColumnId: focusedCell.column.id,
              operation: isFocusedCellFilled ? "include" : "exclude",
            }
          : startRange;
        const checkedRows = table.atoms.rowSelection.get();
        const isCheckedRowsFill =
          (isFocusedCellFilled || !getIsDataColumn(focusedCell.column)) &&
          !!target.filledCellKeys &&
          pastedRanges.length ===
            table.getRowModel().rows.filter((row) => checkedRows[row.id])
              .length &&
          pastedRanges.every(
            (range) =>
              checkedRows[range.anchorRowId] &&
              range.anchorColumnId === dataColumnIds[0] &&
              range.focusColumnId === dataColumnIds.at(-1),
          );
        if (isCheckedRowsFill) {
          // `useDataGrid` rebuilds the cell selection from the checked rows here.
          table.setRowSelection((rowSelection) => rowSelection);
        } else {
          table.setCellSelection(
            pastedRanges.length > MAX_PASTED_RANGES
              ? [activeRange]
              : [...pastedRanges, activeRange],
          );
        }
      } else if (
        !target.filledCellKeys &&
        startColumnId &&
        endRowId &&
        endColumnId
      ) {
        table.selectCellRange({
          anchorRowId: startRowId,
          anchorColumnId: startColumnId,
          focusRowId: endRowId,
          focusColumnId: endColumnId,
        });
      }

      notify?.({
        variant: "success",
        message:
          skippedCount > 0
            ? `${pluralizeCells(updates.length)} pasted, ${skippedCount} skipped`
            : `${pluralizeCells(updates.length)} pasted`,
        paste: { cellCount: updates.length, addedRowCount, skippedCount },
      });
    } else if (skippedCount > 0) {
      notify?.({
        variant: "error",
        message: `${pluralizeCells(skippedCount)} skipped pasting for invalid data`,
      });
    }

    flagPasteCellErrors(table, cellErrors, writtenCellKeys);

    if (pasteDialog.open) table.resetPasteDialog(true);
  } catch (error) {
    notify?.({
      variant: "error",
      message:
        error instanceof Error
          ? error.message
          : "Failed to paste. Please try again.",
    });
  }
}

function getIsRowOrderFixed(table: DataGridInstance, rowIds: string[]) {
  const { rows } = table.getRowModel();
  if (
    table.atoms.sorting.get().length > 0 ||
    rows !== table.getCoreRowModel().rows
  ) {
    return false;
  }
  const startIndex = rows.findIndex((row) => row.id === rowIds[0]);
  return rowIds.every((rowId, index) => rows[startIndex + index]?.id === rowId);
}

function getPasteErrorMessage(text: string) {
  const shown = text.length > 40 ? `${text.slice(0, 40)}…` : text;
  return `Couldn't read “${shown}”.`;
}

function flagPasteCellErrors(
  table: DataGridInstance,
  cellErrors: CellError[],
  writtenCellKeys: Set<string>,
) {
  const flaggedKeys = new Set(
    cellErrors.map((error) => getCellKey(error.rowId, error.columnId)),
  );
  for (const error of cellErrors) pasteCellErrors.add(error);
  clearPasteCellErrors(table, new Set([...flaggedKeys, ...writtenCellKeys]));
  if (cellErrors.length > 0) {
    table.setCellErrors((errors) => [...cellErrors, ...errors]);
  }
}

function getPasteTarget(
  table: DataGridInstance,
  focusedCell: CellPosition,
  clipboardRows: string[][],
  dataColumnIds: string[],
) {
  const rows = table.getRowModel().rows;
  const start = getActiveRangeStart(table, dataColumnIds);
  const target = {
    rowIndex: start?.rowIndex ?? getRowDisplayIndex(table, focusedCell.rowId),
    columnIndex:
      start?.columnIndex ?? dataColumnIds.indexOf(focusedCell.columnId),
    values: clipboardRows,
    filledCellKeys: null as Set<string> | null,
  };

  const singleValue = clipboardRows[0]?.[0];
  const isSingleValue =
    clipboardRows.length === 1 && clipboardRows[0]?.length === 1;
  const selectedCells = getSelectedCells(table);
  if (!isSingleValue || singleValue === undefined || selectedCells.length < 2) {
    return target;
  }

  const rowIndexById = new Map(rows.map((row, index) => [row.id, index]));
  const filledCellKeys = new Set<string>();
  let minRow = Infinity;
  let maxRow = -Infinity;
  let minColumn = Infinity;
  let maxColumn = -Infinity;
  for (const { rowId, columnId } of selectedCells) {
    const rowIndex = rowIndexById.get(rowId) ?? -1;
    const columnIndex = dataColumnIds.indexOf(columnId);
    if (rowIndex === -1 || columnIndex === -1) continue;
    filledCellKeys.add(getCellKey(rowId, columnId));
    minRow = Math.min(minRow, rowIndex);
    maxRow = Math.max(maxRow, rowIndex);
    minColumn = Math.min(minColumn, columnIndex);
    maxColumn = Math.max(maxColumn, columnIndex);
  }
  if (minRow === Infinity) return target;

  return {
    rowIndex: minRow,
    columnIndex: minColumn,
    values: Array.from({ length: maxRow - minRow + 1 }, () =>
      Array.from({ length: maxColumn - minColumn + 1 }, () => singleValue),
    ),
    filledCellKeys,
  };
}

function getActiveRangeStart(table: DataGridInstance, dataColumnIds: string[]) {
  const activeRange = table.atoms.cellSelection.get().at(-1);
  if (!activeRange) return null;

  const anchorRowIndex = getRowDisplayIndex(table, activeRange.anchorRowId);
  const focusRowIndex = getRowDisplayIndex(table, activeRange.focusRowId);
  const anchorColumnIndex = dataColumnIds.indexOf(activeRange.anchorColumnId);
  const focusColumnIndex = dataColumnIds.indexOf(activeRange.focusColumnId);
  if (
    anchorRowIndex === -1 ||
    focusRowIndex === -1 ||
    anchorColumnIndex === -1 ||
    focusColumnIndex === -1
  ) {
    return null;
  }

  return {
    rowIndex: Math.min(anchorRowIndex, focusRowIndex),
    columnIndex: Math.min(anchorColumnIndex, focusColumnIndex),
  };
}

async function waitForAddedRows(
  table: DataGridInstance,
  addedRowIds: string[],
  previousRowIds: Set<string>,
) {
  const rowCount = previousRowIds.size + addedRowIds.length;
  for (
    let attempt = 0;
    attempt < ROWS_ADD_POLL_ATTEMPTS &&
    table.getCoreRowModel().rows.length < rowCount;
    attempt++
  ) {
    await new Promise((resolve) =>
      setTimeout(resolve, ROWS_ADD_POLL_INTERVAL_MS),
    );
  }

  const newRowIds = table
    .getCoreRowModel()
    .rows.map((row) => row.id)
    .filter((rowId) => !previousRowIds.has(rowId));
  const addedRowIdSet = new Set(addedRowIds);
  const ownRowIds = newRowIds.filter((rowId) => addedRowIdSet.has(rowId));
  return ownRowIds.length === addedRowIds.length ? ownRowIds : newRowIds;
}

type SearchRow = ReturnType<DataGridInstance["getRowModel"]>["rows"][number];

interface SearchResult {
  query: string;
  rows: SearchRow[];
  columnsKey: string;
  rowTexts: string[][];
  rowKeys: (number | string)[];
  matchedRows: number[];
  matches: CellPosition[];
  matchesByRowId: Map<string, Set<string>>;
}

interface SearchTextCache {
  columnsKey: string;
  textsByRow: WeakMap<object, string[]>;
  columnSets: Map<number | string, Set<string>>;
  result: SearchResult | null;
}

type SearchColumns = ReturnType<DataGridInstance["getVisibleLeafColumns"]>;

const dataGridSearchFeature: TableFeature = {
  getInitialState: (initialState) => ({
    searchOpen: false,
    searchQuery: "",
    searchMatchIndex: -1,
    ...initialState,
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataGridSearch = {
      onSearchOpenChange: makeStateUpdater("searchOpen", table),
      onSearchQueryChange: makeStateUpdater("searchQuery", table),
      onSearchMatchIndexChange: makeStateUpdater("searchMatchIndex", table),
    };
    return options;
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table);

    const searchTextCache: SearchTextCache = {
      columnsKey: "",
      textsByRow: new WeakMap(),
      columnSets: new Map(),
      result: null,
    };

    const setSearchQuery = (query: string) => {
      setStateSlice(instance, "searchQuery", query);
      const firstMatch = instance.getSearchMatches()[0];
      setStateSlice(instance, "searchMatchIndex", firstMatch ? 0 : -1);
      if (firstMatch) {
        instance.setFocusedCell(firstMatch.rowId, firstMatch.columnId);
        instance.scrollToCell(firstMatch.rowId, firstMatch.columnId);
      }
    };

    assignTableAPIs("dataGridSearchFeature", table, {
      table_getSearchOpen: {
        fn: () => instance.atoms.searchOpen.get(),
      },
      table_openSearch: {
        fn: () => {
          if (!instance.options.enableSearch) return;
          setStateSlice(instance, "searchOpen", true);
          warmSearchTextCache(instance, searchTextCache);
        },
      },
      table_closeSearch: {
        fn: () => {
          setStateSlice(instance, "searchQuery", "");
          setStateSlice(instance, "searchMatchIndex", -1);
          setStateSlice(instance, "searchOpen", false);
        },
      },
      table_getSearchQuery: {
        fn: () => instance.atoms.searchQuery.get(),
      },
      table_setSearchQuery: { fn: setSearchQuery },
      table_getSearchMatchIndex: {
        fn: () => instance.atoms.searchMatchIndex.get(),
      },
      table_getSearchMatches: {
        fn: (query: string, rows: SearchRow[], columns: SearchColumns) =>
          getSearchMatches(query, rows, columns, searchTextCache),
        memoDeps: () => [
          instance.atoms.searchQuery.get(),
          instance.getRowModel().rows,
          instance.getVisibleLeafColumns(),
        ],
      },
      table_getSearchMatchesByRowId: {
        fn: (matches: CellPosition[]) => {
          const { result } = searchTextCache;
          if (result?.matches === matches) return result.matchesByRowId;

          const matchesByRowId = new Map<string, Set<string>>();
          for (const { rowId, columnId } of matches) {
            let columnIds = matchesByRowId.get(rowId);
            if (!columnIds) {
              columnIds = new Set();
              matchesByRowId.set(rowId, columnIds);
            }
            columnIds.add(columnId);
          }
          return matchesByRowId;
        },
        memoDeps: () => [instance.getSearchMatches()],
      },
      table_getActiveSearchMatch: {
        fn: () =>
          instance.getSearchMatches()[instance.atoms.searchMatchIndex.get()] ??
          null,
      },
      table_goToNextSearchMatch: {
        fn: () => goToSearchMatch(instance, 1),
      },
      table_goToPrevSearchMatch: {
        fn: () => goToSearchMatch(instance, -1),
      },
    });
  },
  assignCellPrototype: (prototype, table) => {
    assignPrototypeAPIs("dataGridSearchFeature", prototype, table, {
      cell_getIsSearchMatch: {
        fn: (cell: DataGridCellInstance) =>
          cell.table
            .getSearchMatchesByRowId()
            .get(cell.row.id)
            ?.has(cell.column.id) ?? false,
      },
      cell_getIsActiveSearchMatch: {
        fn: (cell: DataGridCellInstance) => {
          const match = cell.table.getActiveSearchMatch();
          return (
            match?.rowId === cell.row.id && match.columnId === cell.column.id
          );
        },
      },
    });
  },
};

function warmSearchTextCache(table: DataGridInstance, cache: SearchTextCache) {
  if (typeof requestIdleCallback === "undefined") return;

  const rows = table.getRowModel().rows;
  const columns = table.getVisibleLeafColumns();
  getSearchColumnIds(columns, cache);
  const readers = columns.filter(getIsDataColumn).map(getSearchTextReader);
  const columnsKey = cache.columnsKey;
  const lowerByValue = new Map<unknown, string>();
  let index = 0;

  function onIdle(deadline: IdleDeadline) {
    if (!table.atoms.searchOpen.get() || cache.columnsKey !== columnsKey) {
      return;
    }
    while (index < rows.length && deadline.timeRemaining() > 1) {
      const row = rows[index++];
      if (row) getRowSearchTexts(row, readers, cache, lowerByValue);
    }
    if (index < rows.length) requestIdleCallback(onIdle);
  }

  requestIdleCallback(onIdle);
}

function getSearchMatches(
  query: string,
  rows: SearchRow[],
  columns: SearchColumns,
  cache: SearchTextCache,
) {
  const lowerQuery = query.trim().toLowerCase();
  if (!lowerQuery) return [];

  const dataColumnIds = getSearchColumnIds(columns, cache);
  const readers = columns.filter(getIsDataColumn).map(getSearchTextReader);
  const lowerByValue = new Map<unknown, string>();

  const previous = cache.result;
  const reusable =
    previous !== null &&
    previous.query === lowerQuery &&
    previous.columnsKey === cache.columnsKey
      ? previous
      : null;
  const isNarrowing =
    previous !== null &&
    previous.rows === rows &&
    previous.columnsKey === cache.columnsKey &&
    lowerQuery.includes(previous.query);
  const candidateCount = isNarrowing
    ? previous.matchedRows.length
    : rows.length;

  const hasSameRows =
    previous !== null &&
    previous.rows === rows &&
    previous.columnsKey === cache.columnsKey;
  const rowTexts: string[][] = hasSameRows ? previous.rowTexts : [];
  const useBitmask = dataColumnIds.length <= 31;

  const matches: CellPosition[] = [];
  const matchesByRowId = new Map<string, Set<string>>();
  const matchedRows: number[] = [];
  const rowKeys: (number | string)[] = [];

  for (let candidate = 0; candidate < candidateCount; candidate++) {
    const rowIndex = isNarrowing ? previous.matchedRows[candidate] : candidate;
    if (rowIndex === undefined) continue;
    const row = rows[rowIndex];
    if (!row) continue;

    if (reusable?.rows[rowIndex] === row && !patchedRows.has(row)) {
      const setKey = reusable.rowKeys[rowIndex];
      if (setKey === undefined) continue;
      const columnSet = cache.columnSets.get(setKey);
      if (columnSet) {
        for (const columnId of columnSet) {
          matches.push({ rowId: row.id, columnId });
        }
        matchesByRowId.set(row.id, columnSet);
        matchedRows.push(rowIndex);
        rowKeys[rowIndex] = setKey;
        continue;
      }
    }

    let texts = rowTexts[rowIndex];
    if (!texts) {
      texts = getRowSearchTexts(row, readers, cache, lowerByValue);
      rowTexts[rowIndex] = texts;
    }

    let mask = 0;
    let maskKey = "";
    for (let index = 0; index < texts.length; index++) {
      const columnId = dataColumnIds[index];
      if (columnId === undefined || !texts[index]?.includes(lowerQuery)) {
        continue;
      }
      matches.push({ rowId: row.id, columnId });
      if (useBitmask) mask |= 1 << index;
      else maskKey += `${index},`;
    }
    const setKey = useBitmask ? mask : maskKey;
    if (!setKey) continue;

    let columnSet = cache.columnSets.get(setKey);
    if (!columnSet) {
      columnSet = new Set(
        useBitmask
          ? dataColumnIds.filter((_, index) => mask & (1 << index))
          : maskKey
              .slice(0, -1)
              .split(",")
              .flatMap((index) => dataColumnIds[Number(index)] ?? []),
      );
      cache.columnSets.set(setKey, columnSet);
    }
    matchesByRowId.set(row.id, columnSet);
    matchedRows.push(rowIndex);
    rowKeys[rowIndex] = setKey;
  }

  cache.result = {
    query: lowerQuery,
    rows,
    columnsKey: cache.columnsKey,
    rowTexts,
    rowKeys,
    matchedRows,
    matches,
    matchesByRowId,
  };
  return matches;
}

function getSearchColumnIds(columns: SearchColumns, cache: SearchTextCache) {
  const dataColumnIds = columns
    .filter(getIsDataColumn)
    .map((column) => column.id);

  const columnsKey = dataColumnIds.join("\u0000");
  if (cache.columnsKey !== columnsKey) {
    cache.columnsKey = columnsKey;
    cache.textsByRow = new WeakMap();
    cache.columnSets = new Map();
    cache.result = null;
  }
  return dataColumnIds;
}

function getSearchTextReader(column: SearchColumns[number]) {
  return {
    readValue: getColumnValueReader(column),
    formatValue: column.columnDef.meta?.formatValue,
  };
}

function getRowSearchTexts(
  row: SearchRow,
  readers: ReturnType<typeof getSearchTextReader>[],
  cache: SearchTextCache,
  lowerByValue: Map<unknown, string>,
) {
  const original = row.original;
  const isCacheable = typeof original === "object" && original !== null;
  let texts = isCacheable ? cache.textsByRow.get(original) : undefined;
  if (texts) return texts;

  texts = readers.map(({ readValue, formatValue }) => {
    const value = readValue(row);
    if (formatValue) return formatValue(value).toLowerCase();
    let text = lowerByValue.get(value);
    if (text === undefined) {
      text = stringifyUnknown(value).toLowerCase();
      lowerByValue.set(value, text);
    }
    return text;
  });
  if (isCacheable) cache.textsByRow.set(original, texts);
  return texts;
}

function goToSearchMatch(table: DataGridInstance, step: 1 | -1) {
  const matches = table.getSearchMatches();
  if (matches.length === 0) return;

  const index =
    (table.atoms.searchMatchIndex.get() + step + matches.length) %
    matches.length;
  const match = matches[index];
  if (!match) return;

  setStateSlice(table, "searchMatchIndex", index);
  table.setFocusedCell(match.rowId, match.columnId);
  table.scrollToCell(match.rowId, match.columnId);
}

const EMPTY_CELL_PRESENCE: CellPresence[] = [];

const dataGridPresenceFeature: TableFeature = {
  getInitialState: (initialState) => ({
    cellPresence: EMPTY_CELL_PRESENCE,
    ...initialState,
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataGridPresence = {
      onCellPresenceChange: makeStateUpdater("cellPresence", table),
    };
    return options;
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table);

    assignTableAPIs("dataGridPresenceFeature", table, {
      table_getCellPresence: {
        fn: () => instance.atoms.cellPresence.get(),
      },
      table_setCellPresence: {
        fn: (updater: Updater<CellPresence[]>) =>
          setStateSlice(instance, "cellPresence", updater),
      },
      table_getCellPresenceByRowId: {
        fn: (cellPresence: CellPresence[]) => {
          const presenceByRowId = new Map<string, Map<string, CellPresence>>();
          for (const presence of cellPresence) {
            let presenceByColumnId = presenceByRowId.get(presence.rowId);
            if (!presenceByColumnId) {
              presenceByColumnId = new Map();
              presenceByRowId.set(presence.rowId, presenceByColumnId);
            }
            presenceByColumnId.set(presence.columnId, presence);
          }
          return presenceByRowId;
        },
        memoDeps: () => [instance.atoms.cellPresence.get()],
      },
    });
  },
  assignCellPrototype: (prototype, table) => {
    assignPrototypeAPIs("dataGridPresenceFeature", prototype, table, {
      cell_getPresence: {
        fn: (cell: DataGridCellInstance) =>
          cell.table
            .getCellPresenceByRowId()
            .get(cell.row.id)
            ?.get(cell.column.id) ?? null,
      },
    });
  },
};

const EMPTY_CELL_ERRORS: CellError[] = [];

const dataGridCellErrorsFeature: TableFeature = {
  getInitialState: (initialState) => ({
    cellErrors: EMPTY_CELL_ERRORS,
    ...initialState,
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataGridCellErrors = {
      onCellErrorsChange: makeStateUpdater("cellErrors", table),
    };
    return options;
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table);

    let previous = new Map<string, Map<string, CellError>>();

    assignTableAPIs("dataGridCellErrorsFeature", table, {
      table_getCellErrors: {
        fn: () => instance.atoms.cellErrors.get(),
      },
      table_setCellErrors: {
        fn: (updater: Updater<CellError[]>) =>
          setStateSlice(instance, "cellErrors", updater),
      },
      table_getCellErrorsByRowId: {
        fn: (cellErrors: CellError[]) => {
          const byRow = new Map<string, Map<string, CellError>>();
          for (const error of cellErrors) {
            let columns = byRow.get(error.rowId);
            if (!columns) {
              columns = new Map();
              byRow.set(error.rowId, columns);
            }
            if (!columns.has(error.columnId)) {
              columns.set(error.columnId, error);
            }
          }

          for (const [rowId, columns] of byRow) {
            const last = previous.get(rowId);
            if (last && hasSameErrors(last, columns)) byRow.set(rowId, last);
          }
          previous = byRow;
          return byRow;
        },
        memoDeps: () => [instance.atoms.cellErrors.get()],
      },
    });
  },
  assignCellPrototype: (prototype, table) => {
    assignPrototypeAPIs("dataGridCellErrorsFeature", prototype, table, {
      cell_getError: {
        fn: (cell: DataGridCellInstance) =>
          cell.table
            .getCellErrorsByRowId()
            .get(cell.row.id)
            ?.get(cell.column.id) ?? null,
      },
    });
  },
};

function hasSameErrors(
  previous: Map<string, CellError>,
  next: Map<string, CellError>,
) {
  if (previous.size !== next.size) return false;
  for (const [columnId, error] of next) {
    if (previous.get(columnId)?.message !== error.message) return false;
  }
  return true;
}

const DEFAULT_CONTEXT_MENU: ContextMenuState = { open: false, x: 0, y: 0 };

const dataGridSelectionFeature: TableFeature = {
  getInitialState: (initialState) => ({
    cellDragAnchor: null,
    contextMenu: DEFAULT_CONTEXT_MENU,
    ...initialState,
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataGridSelection = {
      onCellDragAnchorChange: makeStateUpdater("cellDragAnchor", table),
      onContextMenuChange: makeStateUpdater("contextMenu", table),
    };
    return options;
  },
  constructTableAPIs: (table) => {
    const instance = asDataGrid(table);

    const clearSelection = () => {
      const focusedCell = getFocusedCellPosition(
        instance.atoms.cellSelection.get(),
      );
      if (focusedCell) {
        instance.setFocusedCell(focusedCell.rowId, focusedCell.columnId);
      } else {
        instance.resetCellSelection(true);
      }
      clearRowSelection(instance);
      setStateSlice(instance, "cellDragAnchor", null);
    };

    assignTableAPIs("dataGridSelectionFeature", table, {
      table_getHasCellRangeSelection: {
        fn: () => getHasCellRangeSelection(instance.atoms.cellSelection.get()),
      },
      table_getHasRowSelection: {
        fn: () => getHasRowSelection(instance),
      },
      table_getIsCellSelected: {
        fn: (rowId: string, columnId: string) => {
          if (
            !instance.options.enableSingleCellSelection &&
            !getHasCellRangeSelection(instance.atoms.cellSelection.get())
          ) {
            return false;
          }
          const row = instance.getRowModel().rowsById[rowId];
          return (
            row?.getAllCellsByColumnId()[columnId]?.getIsSelected() ?? false
          );
        },
      },
      table_getSelectedRangeCellCount: {
        fn: () =>
          instance.options.enableSingleCellSelection ||
          getHasCellRangeSelection(instance.atoms.cellSelection.get())
            ? instance.getSelectedCellCount()
            : 0,
      },
      table_clearSelection: { fn: clearSelection },
      table_clearRowSelection: {
        fn: () => clearRowSelection(instance),
      },
      table_selectAllDataCells: {
        fn: () => selectAllDataCells(instance),
      },
      table_extendCellSelectionTo: {
        fn: (cell: CellPosition) => {
          instance.setCellSelection((ranges) => {
            const activeRange = ranges[ranges.length - 1];
            if (!activeRange) {
              return [
                {
                  anchorRowId: cell.rowId,
                  anchorColumnId: cell.columnId,
                  focusRowId: cell.rowId,
                  focusColumnId: cell.columnId,
                },
              ];
            }
            return [
              ...ranges.slice(0, -1),
              {
                ...activeRange,
                focusRowId: cell.rowId,
                focusColumnId: cell.columnId,
              },
            ];
          });
        },
      },
      table_selectColumnCells: {
        fn: (columnId: string) => {
          if (!instance.options.enableColumnSelection) {
            clearSelection();
            return;
          }
          const rows = instance.getRowModel().rows;
          const firstRowId = rows[0]?.id;
          const lastRowId = rows[rows.length - 1]?.id;
          if (!firstRowId || !lastRowId) return;
          instance.selectCellRange({
            anchorRowId: firstRowId,
            anchorColumnId: columnId,
            focusRowId: lastRowId,
            focusColumnId: columnId,
          });
        },
      },
      table_getCellDragAnchor: {
        fn: () => instance.atoms.cellDragAnchor.get(),
      },
      table_startCellDrag: {
        fn: (cell: CellPosition) => {
          clearRowSelection(instance);
          setStateSlice(instance, "cellDragAnchor", cell);
        },
      },
      table_endCellDrag: {
        fn: () => {
          if (instance.atoms.cellDragAnchor.get()) {
            setStateSlice(instance, "cellDragAnchor", null);
          }
        },
      },
      table_getContextMenu: {
        fn: () => instance.atoms.contextMenu.get(),
      },
      table_openContextMenu: {
        fn: ({ x, y }: { x: number; y: number }) =>
          setStateSlice(instance, "contextMenu", { open: true, x, y }),
      },
      table_closeContextMenu: {
        fn: () => {
          const contextMenu = instance.atoms.contextMenu.get();
          if (!contextMenu.open) return;
          setStateSlice(instance, "contextMenu", {
            ...contextMenu,
            open: false,
          });
        },
      },
    });
  },
};

function clearRowSelection(table: DataGridInstance) {
  if (getHasRowSelection(table)) makeStateUpdater("rowSelection", table)({});
}

function getHasRowSelection(table: DataGridInstance) {
  return Object.keys(table.atoms.rowSelection.get()).length > 0;
}

function selectAllDataCells(table: DataGridInstance) {
  const rows = table.getRowModel().rows;
  const dataColumnIds = getDataColumnIds(table);
  const firstRowId = rows[0]?.id;
  const lastRowId = rows[rows.length - 1]?.id;
  const firstColumnId = dataColumnIds[0];
  const lastColumnId = dataColumnIds[dataColumnIds.length - 1];
  if (!firstRowId || !lastRowId || !firstColumnId || !lastColumnId) return;

  const allRange = {
    anchorRowId: firstRowId,
    anchorColumnId: firstColumnId,
    focusRowId: lastRowId,
    focusColumnId: lastColumnId,
  };
  const focusedCell = getFocusedCellPosition(table.atoms.cellSelection.get());

  table.setCellSelection(
    focusedCell
      ? [
          allRange,
          {
            anchorRowId: focusedCell.rowId,
            anchorColumnId: focusedCell.columnId,
            focusRowId: focusedCell.rowId,
            focusColumnId: focusedCell.columnId,
          },
        ]
      : [allRange],
  );
}

function asDataGrid(table: object) {
  return table as DataGridInstance;
}

export const dataGridFeatures = tableFeatures({
  cellSelectionFeature,
  columnFilteringFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  rowSelectionFeature,
  rowSortingFeature,
  dataGridRowHeightFeature,
  dataGridCellEditingFeature,
  dataGridColumnOrderingFeature,
  dataGridDataFeature,
  dataGridNavigationFeature,
  dataGridClipboardFeature,
  dataGridSearchFeature,
  dataGridPresenceFeature,
  dataGridCellErrorsFeature,
  dataGridSelectionFeature,
  filteredRowModel: createDataGridFilteredRowModel(),
  coreRowModel: createDataGridCoreRowModel(),
  sortedRowModel: createDataGridSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    datetime: sortFn_datetime,
    text: sortFn_text,
  },
  columnMeta: metaHelper<DataGridColumnMeta>(),
});

export type DataGridFeatures = typeof dataGridFeatures;
