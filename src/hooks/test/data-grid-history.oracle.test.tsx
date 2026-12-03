/**
 * This oracle owns the data grid's edit history and data reporting: the
 * controlled `data` after each edit, clear, batched update, row add, row
 * delete, undo and redo, the `onDataChange` calls each one makes,
 * `getCanUndo`/`getCanRedo`, and the rows `getRowModel()` shows under a sort
 * and a filter. It owns the data feature in `src/lib/data-grid-features.ts`
 * and the row models in `src/lib/data-grid-row-models.ts`.
 *
 * ```ts
 * cell.setValue("bob"); table.undo() // → data is exactly what it was before the edit
 * table.undo(); table.redo() // → data is exactly what it was after the edit
 * cell.setValue("bob") // → onDataChange called once, with the whole new data and reason "edit"
 * table.updateCells(updates, { batch: true, history: true }) // → one "update-cells" call 500 ms later, or before the next action
 * table.setSorting([{ id: "name", desc: true }]) // → getRowModel() is the filtered data, stable-sorted, each row once
 * ```
 *
 * Why does a second quick edit sometimes undo together with the first, and
 * sometimes not? The history merges a cells-only step into the one before it
 * only when it lands less than 300 ms after that step, nothing sealed the
 * step (an undo, a redo, or a row add or delete), and it touches only cells
 * the step already holds. A merged step that ends where it started vanishes.
 * A batched update joins the history when it commits, not when it is made.
 *
 * The moving parts are the step stack (each step holds the data before and
 * after it), the seal, the clock, and the pending batch. The model keeps
 * whole-data snapshots, not cell deltas, so it cannot share a delta-replay
 * mistake with production: undo is "go back to the snapshot". That holds
 * only while every change is recorded, so batched updates here always pass
 * `history: true`.
 *
 * Laws. For every legal history on a controlled grid with `getRowId`:
 * (history) after each step the data equals the model's snapshot, so an undo
 * restores the data before the undone step and a redo the data after it, and
 * `getCanUndo`/`getCanRedo` say whether a step is on each stack;
 * (data-change) each change calls `onDataChange` exactly once with the full
 * new data and its reason, a pending batch commits as its own
 * "update-cells" call before any other data action, and a step that changes
 * nothing calls it zero times; (row-view) with no batch pending,
 * `getRowModel()` lists each row whose name contains the filter text
 * (ignoring case) exactly once, sorted by the sort column with ties in data
 * order. Every step returns without throwing. Authority: the decisions in
 * the spike brief by sadmann7, 2026-12-03, and `use-data-grid.test.tsx`
 * under "undo and redo".
 *
 * The driver renders `useDataGrid` with React Testing Library under fake
 * timers, keeps `data` in React state set from `onDataChange`, and records
 * each call. Limits: `undo()`/`redo()` return values, unrecorded batches
 * (undo then reverts only recorded cells, which a snapshot cannot express),
 * paste, typed editing sessions, grids without `getRowId`, and a `null`
 * score next to a `0` score, whose order `compareBasic` leaves undefined.
 */
import type { ColumnDef, Table } from "@tanstack/react-table";

import { differs, oracleProperty, pass, violation } from "@tanstack/oracles";
import { act, renderHook } from "@testing-library/react";
import fc from "fast-check";
import { useState } from "react";
import { vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { stringifyUnknown } from "@/lib/data-grid-utils";
import { useDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

type ColumnId = "name" | "score" | "locked";
type SortColumnId = "name" | "score";
type Direction = "none" | "asc" | "desc";
type Query = "" | "a" | "n" | "1";

interface GridRow {
  id: string;
  name: string;
  score: number | null;
  locked: string;
}

type Gap = { quick: boolean };
type CellRef = { row: number; column: ColumnId; value: number };

type HistoryAction =
  | (Gap & { kind: "edit" } & CellRef)
  | (Gap & { kind: "clear"; cells: Array<{ row: number; column: ColumnId }> })
  | (Gap & { kind: "batch"; cells: CellRef[] })
  | (Gap & { kind: "add"; after: number | null })
  | (Gap & { kind: "delete"; rows: number[] })
  | (Gap & { kind: "undo" })
  | (Gap & { kind: "redo" })
  | (Gap & { kind: "sort"; column: SortColumnId; direction: Direction })
  | (Gap & { kind: "flip" })
  | (Gap & { kind: "filter"; query: Query });

interface GridHistory {
  rows: Array<{ name: number; score: number }>;
  maxHistory: number;
  actions: HistoryAction[];
}

interface CellValue {
  rowId: string;
  column: ColumnId;
  value: unknown;
}

type PlanAction =
  | { kind: "edit"; cell: CellValue }
  | { kind: "clear"; cells: CellValue[] }
  | { kind: "batch"; cells: CellValue[] }
  | { kind: "add"; row: GridRow; afterRowId: string | null }
  | { kind: "delete"; rowIds: string[] }
  | { kind: "undo" }
  | { kind: "redo" }
  | { kind: "sort"; column: SortColumnId; direction: Direction }
  | { kind: "flip" }
  | { kind: "filter"; query: Query };

interface GridPlan {
  initial: GridRow[];
  maxHistory: number;
  steps: Array<{ action: PlanAction; advance: number }>;
}

const NAMES = ["ann", "bob", "nat", "", "Ann", "a2", "a10", "b1"];
const SCORES = [1, 2, 3, 4];
const QUICK_MS = 100;
const SLOW_MS = 1000;
const MERGE_WINDOW_MS = 300;
const BATCH_DELAY_MS = 500;
const COLUMN_IDS: ColumnId[] = ["name", "score", "locked"];
const EMPTY_VALUES: Record<ColumnId, unknown> = {
  name: "",
  score: null,
  locked: "",
};

const columnArbitrary = fc.constantFrom<ColumnId>(...COLUMN_IDS);
const pick = fc.nat({ max: 9 });
const cellArbitrary = fc.record({
  row: pick,
  column: columnArbitrary,
  value: fc.nat({ max: 7 }),
});

function withGap<T>(arbitrary: fc.Arbitrary<T>) {
  return fc.tuple(arbitrary, fc.boolean()).map(
    ([action, quick]) => ({ ...action, quick }),
    (value) => {
      const { quick, ...action } = value as T & Gap;
      if (typeof quick !== "boolean") throw new Error("not an action");
      return [action as T, quick];
    },
  );
}

const actionArbitrary = fc.oneof(
  {
    weight: 6,
    arbitrary: withGap(
      fc.record({
        kind: fc.constant("edit" as const),
        row: pick,
        column: columnArbitrary,
        value: fc.nat({ max: 7 }),
      }),
    ),
  },
  {
    weight: 2,
    arbitrary: withGap(
      fc.record({
        kind: fc.constant("clear" as const),
        cells: fc.array(fc.record({ row: pick, column: columnArbitrary }), {
          minLength: 1,
          maxLength: 3,
        }),
      }),
    ),
  },
  {
    weight: 2,
    arbitrary: withGap(
      fc.record({
        kind: fc.constant("batch" as const),
        cells: fc.array(cellArbitrary, { minLength: 1, maxLength: 3 }),
      }),
    ),
  },
  {
    weight: 2,
    arbitrary: withGap(
      fc.record({
        kind: fc.constant("add" as const),
        after: fc.option(pick, { nil: null }),
      }),
    ),
  },
  {
    weight: 2,
    arbitrary: withGap(
      fc.record({
        kind: fc.constant("delete" as const),
        rows: fc.array(pick, { minLength: 1, maxLength: 3 }),
      }),
    ),
  },
  {
    weight: 4,
    arbitrary: withGap(fc.record({ kind: fc.constant("undo" as const) })),
  },
  {
    weight: 3,
    arbitrary: withGap(fc.record({ kind: fc.constant("redo" as const) })),
  },
  {
    weight: 2,
    arbitrary: withGap(
      fc.record({
        kind: fc.constant("sort" as const),
        column: fc.constantFrom<SortColumnId>("name", "score"),
        direction: fc.constantFrom<Direction>("none", "asc", "desc"),
      }),
    ),
  },
  {
    weight: 2,
    arbitrary: withGap(fc.record({ kind: fc.constant("flip" as const) })),
  },
  {
    weight: 2,
    arbitrary: withGap(
      fc.record({
        kind: fc.constant("filter" as const),
        query: fc.constantFrom<Query>("", "a", "n", "1"),
      }),
    ),
  },
) as fc.Arbitrary<HistoryAction>;

const historyArbitrary: fc.Arbitrary<GridHistory> = fc.record({
  rows: fc.array(
    fc.record({ name: fc.nat({ max: 7 }), score: fc.nat({ max: 3 }) }),
    { minLength: 1, maxLength: 6 },
  ),
  maxHistory: fc.integer({ min: 1, max: 6 }),
  actions: fc.array(actionArbitrary, { maxLength: 16 }),
});

function valueFor(column: ColumnId, value: number): unknown {
  if (column === "score") return SCORES[value % SCORES.length];
  if (column === "name") return NAMES[value % NAMES.length];
  return `locked-${value}`;
}

/**
 * Row references pick from every id the history has created so far, so an
 * action can name a deleted row, which the contract makes a no-op.
 */
function resolve(history: GridHistory): GridPlan {
  const initial: GridRow[] = history.rows.map((row, index) => ({
    id: `r${index}`,
    name: NAMES[row.name % NAMES.length] ?? "",
    score: SCORES[row.score % SCORES.length] ?? 1,
    locked: `locked-${index}`,
  }));
  const ids = initial.map((row) => row.id);
  const idAt = (index: number) => ids[index % ids.length] ?? "r0";
  const cellAt = (cell: CellRef): CellValue => ({
    rowId: idAt(cell.row),
    column: cell.column,
    value: valueFor(cell.column, cell.value),
  });
  let added = 0;
  const steps = history.actions.map((action) => {
    const advance = action.quick ? QUICK_MS : SLOW_MS;
    let planned: PlanAction;
    switch (action.kind) {
      case "edit":
        planned = { kind: "edit", cell: cellAt(action) };
        break;
      case "clear":
        planned = {
          kind: "clear",
          cells: action.cells.map((cell) => ({
            rowId: idAt(cell.row),
            column: cell.column,
            value: EMPTY_VALUES[cell.column],
          })),
        };
        break;
      case "batch":
        planned = { kind: "batch", cells: action.cells.map(cellAt) };
        break;
      case "add": {
        const id = `n${added++}`;
        planned = {
          kind: "add",
          row: { id, name: "", score: null, locked: `locked-${id}` },
          afterRowId: action.after === null ? null : idAt(action.after),
        };
        ids.push(id);
        break;
      }
      case "delete":
        planned = { kind: "delete", rowIds: action.rows.map(idAt) };
        break;
      case "sort":
        planned = {
          kind: "sort",
          column: action.column,
          direction: action.direction,
        };
        break;
      case "filter":
        planned = { kind: "filter", query: action.query };
        break;
      default:
        planned = { kind: action.kind };
    }
    return { action: planned, advance };
  });
  return { initial, maxHistory: history.maxHistory, steps };
}

interface ExpectedStep {
  data: GridRow[];
  calls: Array<{ reason: string; data: GridRow[] }>;
  rows: string[] | null;
  canUndo: boolean;
  canRedo: boolean;
}

interface Expected {
  steps: ExpectedStep[];
  reach: string[];
}

interface Snapshot {
  before: GridRow[];
  after: GridRow[];
  cellsOnly: boolean;
  timestamp: number;
}

function changedCells(before: GridRow[], after: GridRow[]) {
  const keys = new Set<string>();
  const beforeById = new Map(before.map((row) => [row.id, row]));
  for (const row of after) {
    const previous = beforeById.get(row.id);
    if (!previous) continue;
    for (const column of COLUMN_IDS) {
      if (!Object.is(previous[column], row[column])) {
        keys.add(`${row.id}:${column}`);
      }
    }
  }
  return keys;
}

function compareScores(a: number | null, b: number | null) {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  return a - b;
}

/**
 * Natural order, ignoring case: runs of digits compare as numbers, so "a2"
 * comes before "a10", and a name that is a prefix of another comes first.
 */
function compareNames(a: string, b: string) {
  const chunks = (text: string) => text.toLowerCase().match(/\d+|\D+/g) ?? [];
  const left = chunks(a);
  const right = chunks(b);
  for (let index = 0; index < Math.min(left.length, right.length); index++) {
    const x = left[index] ?? "";
    const y = right[index] ?? "";
    const isNumber = /\d/.test(x) && /\d/.test(y);
    const order = isNumber ? Number(x) - Number(y) : x < y ? -1 : x > y ? 1 : 0;
    if (order !== 0) return order;
  }
  return left.length - right.length;
}

function shownRowIds(
  data: GridRow[],
  query: string,
  sort: { column: SortColumnId; direction: Direction },
) {
  const shown = data
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => row.name.toLowerCase().includes(query));
  if (sort.direction !== "none") {
    const sign = sort.direction === "desc" ? -1 : 1;
    const compare =
      sort.column === "score"
        ? (a: GridRow, b: GridRow) => compareScores(a.score, b.score)
        : (a: GridRow, b: GridRow) => compareNames(a.name, b.name);
    shown.sort((a, b) => sign * compare(a.row, b.row) || a.index - b.index);
  }
  return shown.map(({ row }) => row.id);
}

function applyCells(data: GridRow[], cells: CellValue[], isEdit: boolean) {
  const next = data.map((row) => ({ ...row }));
  for (const { rowId, column, value } of cells) {
    const row = next.find((candidate) => candidate.id === rowId);
    if (!row || (isEdit && column === "locked")) continue;
    Object.assign(row, { [column]: value });
  }
  return changedCells(data, next).size > 0 ? next : null;
}

function model(plan: GridPlan): Expected {
  let data = plan.initial.map((row) => ({ ...row }));
  let undoStack: Snapshot[] = [];
  let redoStack: Snapshot[] = [];
  let isSealed = false;
  let now = 0;
  let query: Query = "";
  let sort: { column: SortColumnId; direction: Direction } = {
    column: "score",
    direction: "none",
  };
  let batch: { since: number; cells: CellValue[] } | null = null;
  const reach = new Set<string>();
  const steps: ExpectedStep[] = [];
  let calls: ExpectedStep["calls"] = [];

  const record = (next: GridRow[], cellsOnly: boolean) => {
    const top = undoStack.at(-1);
    const canMerge =
      cellsOnly &&
      top !== undefined &&
      top.cellsOnly &&
      !isSealed &&
      now - top.timestamp < MERGE_WINDOW_MS &&
      [...changedCells(data, next)].every((key) =>
        changedCells(top.before, top.after).has(key),
      );
    if (canMerge && top) {
      reach.add("merged");
      top.after = next;
      top.timestamp = now;
      if (changedCells(top.before, top.after).size === 0) undoStack.pop();
    } else {
      undoStack.push({ before: data, after: next, cellsOnly, timestamp: now });
      if (undoStack.length > plan.maxHistory) {
        reach.add("trimmed");
        undoStack.shift();
      }
    }
    redoStack = [];
    isSealed = !cellsOnly;
  };
  const change = (next: GridRow[] | null, reason: string, cellsOnly = true) => {
    if (!next) return;
    record(next, cellsOnly);
    data = next;
    calls.push({ reason, data: next });
  };
  const commitBatch = () => {
    if (!batch) return;
    const { cells } = batch;
    batch = null;
    change(applyCells(data, cells, false), "update-cells");
  };

  for (const { action, advance } of plan.steps) {
    calls = [];
    const target = now + advance;
    if (batch && batch.since + BATCH_DELAY_MS <= target) {
      reach.add("batch-timer");
      now = batch.since + BATCH_DELAY_MS;
      commitBatch();
    }
    now = target;
    const isDataAction =
      action.kind === "edit"
        ? data.some((row) => row.id === action.cell.rowId)
        : ["clear", "add", "delete", "undo", "redo"].includes(action.kind);
    if (isDataAction && batch) {
      reach.add("batch-flushed");
      commitBatch();
    }

    switch (action.kind) {
      case "edit":
        change(applyCells(data, [action.cell], true), "edit");
        break;
      case "clear":
        change(applyCells(data, action.cells, true), "edit");
        break;
      case "batch":
        if (batch) batch.cells.push(...action.cells);
        else batch = { since: now, cells: [...action.cells] };
        break;
      case "add": {
        const anchor =
          action.afterRowId === null
            ? -1
            : data.findIndex((row) => row.id === action.afterRowId);
        const at = anchor === -1 ? data.length : anchor + 1;
        change(
          [...data.slice(0, at), { ...action.row }, ...data.slice(at)],
          "add-rows",
          false,
        );
        break;
      }
      case "delete": {
        const shown = new Set(shownRowIds(data, query, sort));
        const removed = new Set(action.rowIds.filter((id) => shown.has(id)));
        if (action.rowIds.some((id) => !shown.has(id)))
          reach.add("hidden-delete");
        if (removed.size > 0) {
          change(
            data.filter((row) => !removed.has(row.id)),
            "delete-rows",
            false,
          );
        }
        break;
      }
      case "undo": {
        const step = undoStack.pop();
        if (step) {
          reach.add("undo");
          redoStack.push(step);
          data = step.before;
          calls.push({ reason: "undo", data });
          isSealed = true;
        }
        break;
      }
      case "redo": {
        const step = redoStack.pop();
        if (step) {
          reach.add("redo");
          undoStack.push(step);
          data = step.after;
          calls.push({ reason: "redo", data });
          isSealed = true;
        }
        break;
      }
      case "sort":
        sort = { column: action.column, direction: action.direction };
        break;
      case "flip":
        if (sort.direction !== "none") {
          reach.add("flip");
          sort = {
            ...sort,
            direction: sort.direction === "asc" ? "desc" : "asc",
          };
        }
        break;
      case "filter":
        query = action.query;
        break;
    }

    steps.push({
      data,
      calls,
      rows: batch ? null : shownRowIds(data, query, sort),
      canUndo: undoStack.length > 0,
      canRedo: redoStack.length > 0,
    });
  }
  return { steps, reach: [...reach] };
}

const columns: ColumnDef<DataGridFeatures, GridRow>[] = [
  {
    id: "name",
    accessorKey: "name",
    sortFn: "alphanumeric",
    filterFn: (row, columnId, filterValue: string) =>
      stringifyUnknown(row.getValue(columnId))
        .toLowerCase()
        .includes(filterValue.toLowerCase()),
  },
  { id: "score", accessorKey: "score", meta: { variant: "number" } },
  { id: "locked", accessorKey: "locked", enableCellEditing: false },
];

function project(rows: readonly GridRow[]): GridRow[] {
  return rows.map(({ id, name, score, locked }) => ({
    id,
    name,
    score,
    locked,
  }));
}

/**
 * Time moves only through the fake clock, before each action, so a pending
 * batch commits from its own timer exactly when the model says it does.
 */
async function driver(
  plan: GridPlan,
  observe: (checkpoint: string, value: unknown) => void,
) {
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "Date",
      "requestAnimationFrame",
      "cancelAnimationFrame",
    ],
    now: 0,
  });
  const calls: Array<{ reason: string; data: GridRow[] }> = [];
  const { result, unmount } = renderHook(() => {
    const [data, setData] = useState(plan.initial);
    const grid = useDataGrid<GridRow>({
      data,
      columns,
      getRowId: (row) => row.id,
      maxHistory: plan.maxHistory,
      batchUpdateDelay: BATCH_DELAY_MS,
      onDataChange: (next, details) => {
        calls.push({ reason: details.reason, data: project(next) });
        setData(next);
      },
    });
    return { table: grid.table, data };
  });
  const table = () => result.current.table as Table<DataGridFeatures, GridRow>;
  const setSorting = (column: SortColumnId, direction: Direction) =>
    table().setSorting(
      direction === "none" ? [] : [{ id: column, desc: direction === "desc" }],
    );

  try {
    for (const { action, advance } of plan.steps) {
      calls.length = 0;
      act(() => {
        vi.advanceTimersByTime(advance);
      });
      act(() => {
        switch (action.kind) {
          case "edit": {
            const { rowId, column, value } = action.cell;
            const row = table().getCoreRowModel().rowsById[rowId];
            row?.getAllCellsByColumnId()[column]?.setValue(value);
            break;
          }
          case "clear":
            table().clearCells(
              action.cells.map(({ rowId, column }) => ({
                rowId,
                columnId: column,
              })),
            );
            break;
          case "batch":
            table().updateCells(
              action.cells.map(({ rowId, column, value }) => ({
                rowId,
                columnId: column,
                value,
              })),
              { batch: true, history: true },
            );
            break;
          case "add":
            table().addRows(
              [action.row],
              action.afterRowId === null
                ? undefined
                : { afterRowId: action.afterRowId },
            );
            break;
          case "delete":
            table().deleteRows(action.rowIds);
            break;
          case "undo":
            table().undo();
            break;
          case "redo":
            table().redo();
            break;
          case "sort":
            setSorting(action.column, action.direction);
            break;
          case "flip": {
            const [current] = table().atoms.sorting.get();
            if (current) {
              setSorting(
                current.id as SortColumnId,
                current.desc ? "asc" : "desc",
              );
            }
            break;
          }
          case "filter":
            table().setColumnFilters(
              action.query === "" ? [] : [{ id: "name", value: action.query }],
            );
            break;
        }
      });
      observe("step", {
        data: project(result.current.data),
        calls: calls.map((call) => ({ ...call })),
        rows: table()
          .getRowModel()
          .rows.map((row) => row.id),
        canUndo: table().getCanUndo(),
        canRedo: table().getCanRedo(),
      });
    }
  } catch (error) {
    observe("error", error instanceof Error ? error.message : String(error));
  } finally {
    unmount();
    vi.useRealTimers();
  }
}

type Trace = ReadonlyArray<{ checkpoint: string; value: unknown }>;

function steps(trace: Trace) {
  return trace
    .filter((observation) => observation.checkpoint === "step")
    .map((observation) => observation.value as ExpectedStep);
}

function thrown(trace: Trace, law: string) {
  const error = trace.find((observation) => observation.checkpoint === "error");
  return error
    ? violation("error", `a step threw: ${String(error.value)}`, law)
    : undefined;
}

function corruptStep(
  trace: Trace,
  isTarget: (step: ExpectedStep, index: number) => boolean,
  corrupt: (
    step: ExpectedStep,
    previous: ExpectedStep | undefined,
  ) => ExpectedStep,
) {
  const positions = trace.flatMap((entry, position) =>
    entry.checkpoint === "step" ? [position] : [],
  );
  const all = steps(trace);
  const index = all.findIndex(isTarget);
  const position = positions[index];
  const step = all[index];
  if (index === -1 || position === undefined || !step) return undefined;
  const copy = [...trace];
  copy[position] = { checkpoint: "step", value: corrupt(step, all[index - 1]) };
  return copy;
}

function firstRow(base: GridHistory) {
  const [first = { name: 0, score: 0 }, ...rest] = base.rows;
  return { first, rows: [first, ...rest] };
}

const constructed = [
  {
    name: "quick edits to one cell merge into one step",
    enters: ["merged", "undo"],
    build: (base: GridHistory): GridHistory => {
      const { first, rows } = firstRow(base);
      return {
        ...base,
        rows,
        actions: [
          {
            kind: "edit",
            row: 0,
            column: "name",
            value: (first.name + 1) % 8,
            quick: false,
          },
          {
            kind: "edit",
            row: 0,
            column: "name",
            value: (first.name + 2) % 8,
            quick: true,
          },
          { kind: "undo", quick: false },
        ],
      };
    },
  },
  {
    name: "undo then redo an edit",
    enters: ["undo", "redo"],
    build: (base: GridHistory): GridHistory => {
      const { first, rows } = firstRow(base);
      return {
        ...base,
        rows,
        actions: [
          {
            kind: "edit",
            row: 0,
            column: "score",
            value: first.score + 1,
            quick: false,
          },
          { kind: "undo", quick: false },
          { kind: "redo", quick: false },
        ],
      };
    },
  },
  {
    name: "a sort flipped after an edit under a filter",
    enters: ["flip"],
    build: (base: GridHistory): GridHistory => ({
      ...base,
      actions: [
        { kind: "filter", query: "a", quick: false },
        { kind: "sort", column: "name", direction: "asc", quick: false },
        { kind: "edit", row: 0, column: "name", value: 5, quick: false },
        { kind: "flip", quick: true },
        { kind: "filter", query: "", quick: false },
        { kind: "flip", quick: true },
      ],
    }),
  },
  {
    name: "a batch commits from its timer",
    enters: ["batch-timer", "undo"],
    build: (base: GridHistory): GridHistory => {
      const { first, rows } = firstRow(base);
      return {
        ...base,
        rows,
        actions: [
          {
            kind: "batch",
            cells: [{ row: 0, column: "score", value: first.score + 1 }],
            quick: false,
          },
          { kind: "undo", quick: false },
        ],
      };
    },
  },
  {
    name: "an edit flushes a pending batch first",
    enters: ["batch-flushed"],
    build: (base: GridHistory): GridHistory => {
      const { first, rows } = firstRow(base);
      return {
        ...base,
        rows,
        actions: [
          {
            kind: "batch",
            cells: [{ row: 0, column: "score", value: first.score + 1 }],
            quick: false,
          },
          {
            kind: "edit",
            row: 0,
            column: "name",
            value: (first.name + 1) % 8,
            quick: true,
          },
        ],
      };
    },
  },
];

const histories = {
  arbitrary: historyArbitrary,
  runs: 60,
  fixedSeeds: [20261203],
  constructed,
  states: ["merged", "undo", "redo", "flip", "batch-timer", "batch-flushed"],
  measured: ["trimmed", "hidden-delete"],
};

const reached = (_plan: GridPlan, _trace: Trace, expected: Expected) =>
  expected.reach;

oracleProperty({
  id: "data-grid-history",
  law: {
    statement:
      "For every legal history, after each step the controlled data equals the model's snapshot (undo restores the snapshot before the undone step, redo the one after it), getCanUndo/getCanRedo say whether a step is on each stack, and no step throws.",
    authority:
      "Decision by sadmann7 (GitHub sadmann7), 2026-12-03: undo after any edit sequence restores the exact previous data, and redo re-applies it. The 300 ms merge and maxHistory trimming follow use-data-grid.test.tsx, 'undo and redo'.",
    limits:
      "Every batch passes history: true; unrecorded batches, paste, typed editing sessions and grids without getRowId are not generated. undo()/redo() return values are not checked.",
  },
  histories,
  resolve,
  model: (plan) => model(plan),
  reached,
  driver,
  check: (_plan, observations, expected) => {
    const error = thrown(observations, "history");
    if (error) return error;
    const observed = steps(observations);
    for (let index = 0; index < expected.steps.length; index++) {
      const want = expected.steps[index];
      const got = observed[index];
      const verdict =
        differs(`step ${index} data`, "history", got?.data, want?.data) ??
        differs(
          `step ${index} can undo/redo`,
          "history",
          { canUndo: got?.canUndo, canRedo: got?.canRedo },
          { canUndo: want?.canUndo, canRedo: want?.canRedo },
        );
      if (verdict) return verdict;
    }
    return pass;
  },
  calibrations: [
    {
      name: "an undo that leaves the data as it was",
      law: "history",
      history: { constructed: "undo then redo an edit" },
      corrupt: (trace) =>
        corruptStep(
          trace,
          (step) => step.calls.some((call) => call.reason === "undo"),
          (step, previous) => ({ ...step, data: previous?.data ?? [] }),
        ),
    },
  ],
  owns: [
    "src/lib/data-grid-features.ts#updateCells",
    "src/lib/data-grid-features.ts#updateEditableCells",
    "src/lib/data-grid-features.ts#addRows",
    "src/lib/data-grid-features.ts#deleteRows",
    "src/lib/data-grid-features.ts#undo",
    "src/lib/data-grid-features.ts#redo",
    "src/lib/data-grid-features.ts#pushHistory",
    "src/lib/data-grid-features.ts#getIsHistoryStale",
    "src/lib/data-grid-row-models.ts#createDataGridSortedRowModel",
    "src/lib/data-grid-row-models.ts#createDataGridFilteredRowModel",
    "src/lib/data-grid-row-models.ts#createDataGridCoreRowModel",
  ],
});

oracleProperty({
  id: "data-grid-data-change",
  law: {
    statement:
      "For every legal history, each change calls onDataChange exactly once with the full new data and its reason (edit, update-cells, add-rows, delete-rows, undo, redo), a pending batch commits as its own update-cells call when its 500 ms delay passes or before any other data action, and a step that changes nothing, including an edit to a column with enableCellEditing: false, calls it zero times.",
    authority:
      "Decision by sadmann7 (GitHub sadmann7), 2026-12-03: onDataChange fires once per user change with the full new data. Reasons follow use-data-grid.test.tsx, 'reports why the data changed'.",
    limits:
      "Paste reasons are not generated. details.changes/addedRows/removedRows are not checked.",
  },
  histories,
  resolve,
  model: (plan) => model(plan),
  reached,
  driver,
  check: (_plan, observations, expected) => {
    const error = thrown(observations, "data-change");
    if (error) return error;
    const observed = steps(observations);
    for (let index = 0; index < expected.steps.length; index++) {
      const verdict = differs(
        `step ${index} onDataChange calls`,
        "data-change",
        observed[index]?.calls,
        expected.steps[index]?.calls,
      );
      if (verdict) return verdict;
    }
    return pass;
  },
  calibrations: [
    {
      name: "a change reported twice",
      law: "data-change",
      history: { constructed: "an edit flushes a pending batch first" },
      corrupt: (trace) =>
        corruptStep(
          trace,
          (step) => step.calls.length > 0,
          (step) => ({
            ...step,
            calls: [...step.calls.slice(0, 1), ...step.calls],
          }),
        ),
    },
  ],
  owns: [
    "src/lib/data-grid-features.ts#updateCells",
    "src/lib/data-grid-features.ts#updateEditableCells",
    "src/lib/data-grid-features.ts#addRows",
    "src/lib/data-grid-features.ts#deleteRows",
    "src/lib/data-grid-features.ts#undo",
    "src/lib/data-grid-features.ts#redo",
    "src/lib/data-grid-features.ts#commitCellUpdates",
  ],
});

oracleProperty({
  id: "data-grid-row-view",
  law: {
    statement:
      "For every legal history, after each step with no batch pending, getRowModel() lists every row of the data whose name contains the filter text (ignoring case) exactly once, sorted by the sort column (score with a cleared null below every number, or name in natural order ignoring case) with equal values in data order, in both directions.",
    authority:
      "Decision by sadmann7 (GitHub sadmann7), 2026-12-03: filtering or sorting never loses or duplicates rows. Stable ties and the alphanumeric order follow TanStack Table's sorting guide.",
    limits:
      "One sort column; scores 1 to 4 and null, since compareBasic orders 0 and null inconsistently. Rows while a batch is pending are not checked.",
  },
  histories,
  resolve,
  model: (plan) => model(plan),
  reached,
  driver,
  check: (_plan, observations, expected) => {
    const error = thrown(observations, "row-view");
    if (error) return error;
    const observed = steps(observations);
    for (let index = 0; index < expected.steps.length; index++) {
      const want = expected.steps[index]?.rows;
      if (want === null) continue;
      const verdict = differs(
        `step ${index} shown rows`,
        "row-view",
        observed[index]?.rows,
        want,
      );
      if (verdict) return verdict;
    }
    return pass;
  },
  calibrations: [
    {
      name: "a row shown twice",
      law: "row-view",
      history: { constructed: "a sort flipped after an edit under a filter" },
      corrupt: (trace) =>
        corruptStep(
          trace,
          (step) => (step.rows?.length ?? 0) > 0,
          (step) => ({
            ...step,
            rows: [...(step.rows ?? []), step.rows?.[0] ?? ""],
          }),
        ),
    },
  ],
  owns: [
    "src/lib/data-grid-row-models.ts#createDataGridSortedRowModel",
    "src/lib/data-grid-row-models.ts#createDataGridFilteredRowModel",
    "src/lib/data-grid-row-models.ts#createDataGridCoreRowModel",
    "src/lib/data-grid-features.ts#deleteRows",
  ],
});
