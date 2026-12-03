/**
 * This oracle owns the data grid's edit history and data reporting: the
 * controlled `data` after each edit, clear, row add, row delete, undo and
 * redo, the `onDataChange` calls each one makes, `getCanUndo`/`getCanRedo`,
 * and the rows `getRowModel()` shows under a sort and a filter. It owns the
 * data feature in `src/lib/data-grid-features.ts` and the sorted and
 * filtered row models in `src/lib/data-grid-row-models.ts`.
 *
 * ```ts
 * cell.setValue("bob"); table.undo() // → data is exactly what it was before the edit
 * table.undo(); table.redo() // → data is exactly what it was after the edit
 * cell.setValue("bob") // → onDataChange called once, with the whole new data and reason "edit"
 * table.setSorting([{ id: "score", desc: true }]) // → getRowModel() is the filtered data, stable-sorted, each row once
 * locked.setValue("x") // → nothing changes when the column has enableCellEditing: false
 * ```
 *
 * Why does a second quick edit sometimes undo together with the first, and
 * sometimes not? The history merges a cells-only step into the one before it
 * only when it lands less than 300 ms after that step, nothing sealed the
 * step (an undo, a redo, or a row add or delete), and it touches only cells
 * the step already holds. A merged step that ends where it started vanishes.
 *
 * The moving parts are the step stack (each step holds the data before and
 * after it), the seal, and the clock. The model keeps whole-data snapshots,
 * not cell deltas, so it cannot share a delta-replay mistake with
 * production: undo is "go back to the snapshot", whatever the step held.
 *
 * Laws. For every legal history of edits, clears, row adds and deletes,
 * undos, redos, sorts and filters on a controlled grid with `getRowId`:
 * (history) after each undo the data equals the snapshot before the undone
 * step, after each redo the snapshot after it, and `getCanUndo`/`getCanRedo`
 * say whether a step is there; (data-change) each action that changes the
 * data calls `onDataChange` exactly once with the full new data and the
 * action's reason, and an action that changes nothing calls it zero times;
 * (row-view) `getRowModel()` lists each row of the data that passes the name
 * filter exactly once, ordered by score with ties in data order. Authority:
 * the decisions in the spike brief by sadmann7, 2026-12-03, and the existing
 * `use-data-grid.test.tsx` cases under "undo and redo".
 *
 * The driver renders `useDataGrid` with React Testing Library, keeps `data`
 * in React state set from `onDataChange`, controls `Date.now`, and records
 * every `onDataChange` call before the check reads it. Limits: the return
 * values of `undo()`/`redo()`, batched updates, paste, typed editing
 * sessions, grids without `getRowId`, and a `null` score next to a `0`
 * score, whose order `compareBasic` leaves undefined.
 */
import {
  type ColumnDef,
  type Table,
  type Updater,
} from "@tanstack/react-table";
import { oracleProperty, differs, pass } from "@tanstack/oracles";
import { act, renderHook } from "@testing-library/react";
import fc from "fast-check";
import { useState } from "react";
import { vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { stringifyUnknown } from "@/lib/data-grid-utils";
import { useDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

type ColumnId = "name" | "score" | "locked";

interface GridRow {
  id: string;
  name: string;
  score: number | null;
  locked: string;
}

type Gap = { quick: boolean };

type HistoryAction =
  | (Gap & { kind: "edit"; row: number; column: ColumnId; value: number })
  | (Gap & { kind: "clear"; cells: Array<{ row: number; column: ColumnId }> })
  | (Gap & { kind: "add"; after: number | null })
  | (Gap & { kind: "delete"; rows: number[] })
  | (Gap & { kind: "undo" })
  | (Gap & { kind: "redo" })
  | (Gap & { kind: "sort"; direction: "none" | "asc" | "desc" })
  | (Gap & { kind: "filter"; query: "" | "a" | "n" });

interface GridHistory {
  rows: Array<{ name: number; score: number }>;
  maxHistory: number;
  actions: HistoryAction[];
}

type PlanAction =
  | { kind: "edit"; rowId: string; column: ColumnId; value: unknown }
  | { kind: "clear"; cells: Array<{ rowId: string; column: ColumnId }> }
  | { kind: "add"; row: GridRow; afterRowId: string | null }
  | { kind: "delete"; rowIds: string[] }
  | { kind: "undo" }
  | { kind: "redo" }
  | { kind: "sort"; direction: "none" | "asc" | "desc" }
  | { kind: "filter"; query: "" | "a" | "n" };

interface GridPlan {
  initial: GridRow[];
  maxHistory: number;
  steps: Array<{ action: PlanAction; advance: number }>;
}

const NAMES = ["ann", "bob", "nat", "", "Ann", "dan"];
const SCORES = [1, 2, 3, 4];
const QUICK_MS = 100;
const SLOW_MS = 1000;
const MERGE_WINDOW_MS = 300;
const COLUMN_IDS: ColumnId[] = ["name", "score", "locked"];

const columnArbitrary = fc.constantFrom<ColumnId>(...COLUMN_IDS);
const pick = fc.nat({ max: 9 });

const actionArbitrary: fc.Arbitrary<HistoryAction> = fc.oneof(
  {
    weight: 6,
    arbitrary: fc.record({
      kind: fc.constant("edit" as const),
      row: pick,
      column: columnArbitrary,
      value: fc.nat({ max: 5 }),
      quick: fc.boolean(),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      kind: fc.constant("clear" as const),
      cells: fc.array(fc.record({ row: pick, column: columnArbitrary }), {
        minLength: 1,
        maxLength: 3,
      }),
      quick: fc.boolean(),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      kind: fc.constant("add" as const),
      after: fc.option(pick, { nil: null }),
      quick: fc.boolean(),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      kind: fc.constant("delete" as const),
      rows: fc.array(pick, { minLength: 1, maxLength: 3 }),
      quick: fc.boolean(),
    }),
  },
  {
    weight: 4,
    arbitrary: fc.record({
      kind: fc.constant("undo" as const),
      quick: fc.boolean(),
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({
      kind: fc.constant("redo" as const),
      quick: fc.boolean(),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      kind: fc.constant("sort" as const),
      direction: fc.constantFrom("none" as const, "asc" as const, "desc" as const),
      quick: fc.boolean(),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      kind: fc.constant("filter" as const),
      query: fc.constantFrom("" as const, "a" as const, "n" as const),
      quick: fc.boolean(),
    }),
  },
);

const historyArbitrary: fc.Arbitrary<GridHistory> = fc.record({
  rows: fc.array(
    fc.record({ name: fc.nat({ max: 5 }), score: fc.nat({ max: 3 }) }),
    { minLength: 1, maxLength: 6 },
  ),
  maxHistory: fc.integer({ min: 1, max: 6 }),
  actions: fc.array(actionArbitrary, { maxLength: 14 }),
});

function valueFor(column: ColumnId, value: number): unknown {
  if (column === "score") return SCORES[value % SCORES.length];
  if (column === "name") return NAMES[value % NAMES.length];
  return `locked-${value}`;
}

/**
 * Row references pick from every id the history has created so far, so an
 * action can name a row that was deleted, which the contract makes a no-op.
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
  let added = 0;
  const steps = history.actions.map((action) => {
    const advance = action.quick ? QUICK_MS : SLOW_MS;
    let planned: PlanAction;
    switch (action.kind) {
      case "edit":
        planned = {
          kind: "edit",
          rowId: idAt(action.row),
          column: action.column,
          value: valueFor(action.column, action.value),
        };
        break;
      case "clear":
        planned = {
          kind: "clear",
          cells: action.cells.map((cell) => ({
            rowId: idAt(cell.row),
            column: cell.column,
          })),
        };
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
        planned = { kind: "sort", direction: action.direction };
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
  rows: string[];
  canUndo: boolean;
  canRedo: boolean;
}

interface Snapshot {
  before: GridRow[];
  after: GridRow[];
  cellsOnly: boolean;
  timestamp: number;
}

const EMPTY_VALUES: Record<ColumnId, unknown> = {
  name: "",
  score: null,
  locked: "",
};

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
 * Rows the grid shows: each row whose name contains the query, ignoring
 * case, once, sorted by score (a cleared `null` score below every number)
 * with equal scores kept in data order in both directions.
 */
function shownRowIds(
  data: GridRow[],
  query: string,
  direction: "none" | "asc" | "desc",
) {
  const shown = data
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => row.name.toLowerCase().includes(query.toLowerCase()));
  if (direction !== "none") {
    const sign = direction === "desc" ? -1 : 1;
    shown.sort(
      (a, b) =>
        sign * compareScores(a.row.score, b.row.score) || a.index - b.index,
    );
  }
  return shown.map(({ row }) => row.id);
}

function model(plan: GridPlan): ExpectedStep[] {
  let data = plan.initial.map((row) => ({ ...row }));
  let undoStack: Snapshot[] = [];
  let redoStack: Snapshot[] = [];
  let isSealed = false;
  let now = 0;
  let query: "" | "a" | "n" = "";
  let direction: "none" | "asc" | "desc" = "none";
  const expected: ExpectedStep[] = [];

  const record = (next: GridRow[], cellsOnly: boolean) => {
    const top = undoStack.at(-1);
    const touched = changedCells(data, next);
    const canMerge =
      cellsOnly &&
      top !== undefined &&
      top.cellsOnly &&
      !isSealed &&
      now - top.timestamp < MERGE_WINDOW_MS &&
      [...touched].every((key) =>
        changedCells(top.before, top.after).has(key),
      );
    if (canMerge && top) {
      top.after = next;
      top.timestamp = now;
      if (changedCells(top.before, top.after).size === 0) undoStack.pop();
    } else {
      undoStack.push({ before: data, after: next, cellsOnly, timestamp: now });
      if (undoStack.length > plan.maxHistory) undoStack.shift();
    }
    redoStack = [];
    isSealed = !cellsOnly;
  };

  for (const { action, advance } of plan.steps) {
    now += advance;
    const calls: ExpectedStep["calls"] = [];
    const change = (next: GridRow[], reason: string, cellsOnly: boolean) => {
      record(next, cellsOnly);
      data = next;
      calls.push({ reason, data: next });
    };
    const setCells = (
      cells: Array<{ rowId: string; column: ColumnId; value: unknown }>,
    ) => {
      const next = data.map((row) => ({ ...row }));
      let isChanged = false;
      for (const { rowId, column, value } of cells) {
        const row = next.find((candidate) => candidate.id === rowId);
        if (!row || column === "locked" || Object.is(row[column], value)) {
          continue;
        }
        Object.assign(row, { [column]: value });
        isChanged = true;
      }
      return isChanged ? next : null;
    };

    switch (action.kind) {
      case "edit": {
        const next = setCells([action]);
        if (next) change(next, "edit", true);
        break;
      }
      case "clear": {
        const next = setCells(
          action.cells.map((cell) => ({
            ...cell,
            value: EMPTY_VALUES[cell.column],
          })),
        );
        if (next) change(next, "edit", true);
        break;
      }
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
        const shown = new Set(shownRowIds(data, query, direction));
        const removed = new Set(action.rowIds.filter((id) => shown.has(id)));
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
          undoStack.push(step);
          data = step.after;
          calls.push({ reason: "redo", data });
          isSealed = true;
        }
        break;
      }
      case "sort":
        direction = action.direction;
        break;
      case "filter":
        query = action.query;
        break;
    }

    expected.push({
      data,
      calls,
      rows: shownRowIds(data, query, direction),
      canUndo: undoStack.length > 0,
      canRedo: redoStack.length > 0,
    });
  }
  return expected;
}

const columns: ColumnDef<DataGridFeatures, GridRow>[] = [
  {
    id: "name",
    accessorKey: "name",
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
 * Each step runs in its own `act`, so React commits the `data` that
 * `onDataChange` set before the driver reads it, as a user's next action
 * would see it.
 */
async function driver(
  plan: GridPlan,
  observe: (checkpoint: string, value: unknown) => void,
) {
  let now = 0;
  const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
  const frame = vi
    .spyOn(window, "requestAnimationFrame")
    .mockImplementation(() => 0);
  const calls: Array<{ reason: string; data: GridRow[] }> = [];
  const { result, unmount } = renderHook(() => {
    const [data, setData] = useState(plan.initial);
    const grid = useDataGrid<GridRow>({
      data,
      columns,
      getRowId: (row) => row.id,
      maxHistory: plan.maxHistory,
      onDataChange: (next, details) => {
        calls.push({ reason: details.reason, data: project(next) });
        setData(next);
      },
    });
    return { table: grid.table, data };
  });
  const table = () => result.current.table as Table<DataGridFeatures, GridRow>;

  try {
    for (const { action, advance } of plan.steps) {
      now += advance;
      calls.length = 0;
      act(() => {
        switch (action.kind) {
          case "edit": {
            const row = table().getCoreRowModel().rowsById[action.rowId];
            row?.getAllCellsByColumnId()[action.column]?.setValue(action.value);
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
            table().setSorting(
              (action.direction === "none"
                ? []
                : [
                    { id: "score", desc: action.direction === "desc" },
                  ]) as Updater<never>,
            );
            break;
          case "filter":
            table().setColumnFilters(
              (action.query === ""
                ? []
                : [{ id: "name", value: action.query }]) as Updater<never>,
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
      if (action.kind === "undo" || action.kind === "redo") {
        observe("reach", action.kind);
      }
    }
  } finally {
    unmount();
    clock.mockRestore();
    frame.mockRestore();
  }
}

type Observed = ExpectedStep;

function steps(observations: ReadonlyArray<{ checkpoint: string; value: unknown }>) {
  return observations
    .filter((observation) => observation.checkpoint === "step")
    .map((observation) => observation.value as Observed);
}

const histories = {
  arbitrary: historyArbitrary,
  runs: 60,
  fixedSeeds: [20261203],
  measured: ["undo", "redo"],
};

const owns = [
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
] as const;

oracleProperty({
  id: "data-grid-history",
  law: {
    statement:
      "For every legal history, after each step the controlled data equals the model's snapshot (undo restores the snapshot before the undone step, redo the one after it), and getCanUndo/getCanRedo say whether a step is on each stack.",
    authority:
      "Decision by sadmann7 (GitHub sadmann7), 2026-12-03: undo after any edit sequence restores the exact previous data, and redo re-applies it. The 300 ms merge and maxHistory trimming follow use-data-grid.test.tsx, 'undo and redo'.",
    limits:
      "No batched updates, paste, typed editing sessions, or grids without getRowId. undo()/redo() return values are not checked.",
  },
  histories,
  resolve,
  model: (plan) => model(plan),
  driver,
  check: (_plan, observations, expected) => {
    const observed = steps(observations);
    for (let index = 0; index < expected.length; index++) {
      const want = expected[index];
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
      corrupt: (trace) => {
        const index = trace.findIndex(
          (entry, position) =>
            entry.checkpoint === "step" &&
            trace[position + 1]?.checkpoint === "reach" &&
            trace[position + 1]?.value === "undo" &&
            (entry.value as Observed).calls.length > 0,
        );
        const previous = trace
          .slice(0, index)
          .findLast((entry) => entry.checkpoint === "step");
        if (index === -1 || !previous) return undefined;
        const copy = [...trace];
        copy[index] = {
          checkpoint: "step",
          value: {
            ...(trace[index]?.value as Observed),
            data: (previous.value as Observed).data,
          },
        };
        return copy;
      },
    },
  ],
  owns,
});

oracleProperty({
  id: "data-grid-data-change",
  law: {
    statement:
      "For every legal history, each step that changes the data calls onDataChange exactly once, with the full new data and the step's reason (edit, add-rows, delete-rows, undo, redo), and a step that changes nothing, including an edit to a column with enableCellEditing: false, calls it zero times.",
    authority:
      "Decision by sadmann7 (GitHub sadmann7), 2026-12-03: onDataChange fires once per user change with the full new data. Reasons follow use-data-grid.test.tsx, 'reports why the data changed'.",
    limits:
      "Reasons for paste and update-cells are not generated. The call's details.changes/addedRows/removedRows are not checked.",
  },
  histories,
  resolve,
  model: (plan) => model(plan),
  driver,
  check: (_plan, observations, expected) => {
    const observed = steps(observations);
    for (let index = 0; index < expected.length; index++) {
      const verdict = differs(
        `step ${index} onDataChange calls`,
        "data-change",
        observed[index]?.calls,
        expected[index]?.calls,
      );
      if (verdict) return verdict;
    }
    return pass;
  },
  calibrations: [
    {
      name: "a change reported twice",
      law: "data-change",
      corrupt: (trace) => {
        const index = trace.findIndex(
          (entry) =>
            entry.checkpoint === "step" &&
            (entry.value as Observed).calls.length === 1,
        );
        if (index === -1) return undefined;
        const value = trace[index]?.value as Observed;
        const copy = [...trace];
        copy[index] = {
          checkpoint: "step",
          value: { ...value, calls: [...value.calls, ...value.calls] },
        };
        return copy;
      },
    },
  ],
  owns,
});

oracleProperty({
  id: "data-grid-row-view",
  law: {
    statement:
      "For every legal history, after each step getRowModel() lists every row of the data whose name contains the filter text (ignoring case) exactly once, sorted by score with a cleared null score below every number and equal scores in data order, in both directions.",
    authority:
      "Decision by sadmann7 (GitHub sadmann7), 2026-12-03: filtering or sorting never loses or duplicates rows. Stable ties follow TanStack Table's sorting docs (ties keep their original order).",
    limits:
      "One sort column with scores 1 to 4 and null; 0 next to null is left out because compareBasic orders them inconsistently.",
  },
  histories,
  resolve,
  model: (plan) => model(plan),
  driver,
  check: (_plan, observations, expected) => {
    const observed = steps(observations);
    for (let index = 0; index < expected.length; index++) {
      const verdict = differs(
        `step ${index} shown rows`,
        "row-view",
        observed[index]?.rows,
        expected[index]?.rows,
      );
      if (verdict) return verdict;
    }
    return pass;
  },
  calibrations: [
    {
      name: "a row shown twice",
      law: "row-view",
      corrupt: (trace) => {
        const index = trace.findIndex(
          (entry) =>
            entry.checkpoint === "step" &&
            (entry.value as Observed).rows.length > 0,
        );
        if (index === -1) return undefined;
        const value = trace[index]?.value as Observed;
        const copy = [...trace];
        copy[index] = {
          checkpoint: "step",
          value: { ...value, rows: [...value.rows, value.rows[0]] },
        };
        return copy;
      },
    },
  ],
  owns,
});
