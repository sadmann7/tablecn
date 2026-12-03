/**
 * This oracle owns the data grid's cell selection, keyboard moves, and
 * paste targets: the cells `getIsCellSelected` reports, the active cell
 * `getFocusedCell` reports after clicks, Shift-clicks, Ctrl/Cmd-clicks and
 * arrow keys, and the cells `pasteCells` writes. It owns `navigate`,
 * `getNavigationTarget`, `pasteCells` and `getPasteTarget` in
 * `src/lib/data-grid-features.ts`.
 *
 * ```ts
 * table.setFocusedCell("r0", "a"); table.extendCellSelectionTo({ rowId: "r1", columnId: "b" }) // → r0..r1 × a..b selected
 * table.selectCellRange(cell, { mode: "include" }) // → Ctrl-click adds one cell, "exclude" removes it
 * table.navigate("down") // → active cell one row down, never past the last shown row
 * table.pasteCells() // → a block lands right and down from the active cell, clipped to the grid, skipping read-only columns
 * table.pasteCells() // → one value with two or more cells selected fills exactly the selected editable cells
 * ```
 *
 * Why can a fill paste touch a cell nobody selected? Ctrl/Cmd-click builds
 * a selection out of several ranges, some of which subtract, so the
 * selected cells need not form a rectangle. A fill that writes the
 * rectangle around them writes cells the user never selected.
 *
 * The moving parts are the range list (each range has an anchor, a focus,
 * and include or exclude), the shown rows (a filter hides some), and the
 * active range, the last one, whose anchor is the active cell.
 *
 * A lone one-cell range is the active cell, not a selection:
 * `getIsCellSelected` reports nothing until a second cell joins.
 *
 * Laws. For every legal history of clicks, Shift-clicks, Ctrl-clicks,
 * keyboard moves, filters and pastes: (selection) the selected cells are
 * the ranges folded in order, each include range adding the shown cells
 * between its anchor and focus and each exclude range removing them, with a
 * range whose end is hidden adding or removing nothing, and the active cell
 * is the last range's anchor; a plain move goes from the active cell, a
 * Shift move moves the last range's focus, each by the usual spreadsheet
 * rule, and neither leaves the shown rows or columns. (paste) A pasted
 * block lands right and down from the active cell among the shown rows,
 * clipped to the grid, and never writes a column with
 * `enableCellEditing: false`; a single pasted value with two or more cells
 * selected writes exactly the selected editable cells. Authority: the
 * decisions in the spike brief by sadmann7, 2026-12-03, the Ctrl/Cmd-click
 * handler in `use-data-grid.ts` (`onCellClick`), and TanStack Table's
 * `selectCellRange` include and exclude modes.
 *
 * The driver renders `useDataGrid`, calls the same table APIs the pointer
 * and keyboard handlers call, and serves the clipboard from the plan.
 * Limits: no sorting, column hiding, Tab, paging, row expansion on paste,
 * cut, or ragged clipboard text, which `parseTsv` reads as multi-line
 * cells; the selection after a fill paste is the rectangle around the
 * selected cells, as production sets it.
 */
import type { ColumnDef, Table } from "@tanstack/react-table";

import { differs, oracleProperty, pass, violation } from "@tanstack/oracles";
import { act, renderHook } from "@testing-library/react";
import fc from "fast-check";
import { useState } from "react";
import { vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";
import type { NavigationDirection } from "@/lib/data-grid-types";

import { stringifyUnknown } from "@/lib/data-grid-utils";
import { useDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const COLUMN_IDS = ["a", "b", "lock", "c"] as const;
type ColumnId = (typeof COLUMN_IDS)[number];
const DIRECTIONS = [
  "up",
  "down",
  "left",
  "right",
  "home",
  "end",
  "ctrl+home",
  "ctrl+end",
  "ctrl+up",
  "ctrl+down",
] as const;
type Direction = (typeof DIRECTIONS)[number];
const A_VALUES = ["ax", "by", "az", "q"];

interface GridRow {
  id: string;
  a: string;
  b: string;
  lock: string;
  c: string;
}

type CellPick = { row: number; column: number };

type SelectionAction =
  | ({ kind: "click" } & CellPick)
  | ({ kind: "shift" } & CellPick)
  | ({ kind: "ctrl" } & CellPick)
  | { kind: "key"; direction: Direction; extend: boolean }
  | { kind: "filter"; query: "" | "a" }
  | { kind: "paste"; width: number; height: number; seed: number };

interface SelectionHistory {
  rows: number[];
  actions: SelectionAction[];
}

interface Cell {
  rowId: string;
  columnId: ColumnId;
}

type PlanAction =
  | { kind: "click" | "shift" | "ctrl"; cell: Cell }
  | { kind: "key"; direction: Direction; extend: boolean }
  | { kind: "filter"; query: "" | "a" }
  | { kind: "paste"; text: string; values: string[][] };

interface SelectionPlan {
  initial: GridRow[];
  steps: PlanAction[];
}

interface Range {
  anchor: Cell;
  focus: Cell;
  exclude: boolean;
}

interface ExpectedStep {
  selected: string[];
  focused: Cell | null;
  data: GridRow[];
}

const cellPick = { row: fc.nat({ max: 5 }), column: fc.nat({ max: 3 }) };

const historyArbitrary: fc.Arbitrary<SelectionHistory> = fc.record({
  rows: fc.array(fc.nat({ max: 3 }), { minLength: 2, maxLength: 5 }),
  actions: fc.array(
    fc.oneof(
      {
        weight: 3,
        arbitrary: fc.record({
          kind: fc.constant("click" as const),
          ...cellPick,
        }),
      },
      {
        weight: 2,
        arbitrary: fc.record({
          kind: fc.constant("shift" as const),
          ...cellPick,
        }),
      },
      {
        weight: 3,
        arbitrary: fc.record({
          kind: fc.constant("ctrl" as const),
          ...cellPick,
        }),
      },
      {
        weight: 4,
        arbitrary: fc.record({
          kind: fc.constant("key" as const),
          direction: fc.constantFrom<Direction>(...DIRECTIONS),
          extend: fc.boolean(),
        }),
      },
      {
        weight: 1,
        arbitrary: fc.record({
          kind: fc.constant("filter" as const),
          query: fc.constantFrom("" as const, "a" as const),
        }),
      },
      {
        weight: 3,
        arbitrary: fc.record({
          kind: fc.constant("paste" as const),
          width: fc.integer({ min: 1, max: 3 }),
          height: fc.integer({ min: 1, max: 3 }),
          seed: fc.nat({ max: 9 }),
        }),
      },
    ),
    { maxLength: 12 },
  ),
});

function resolve(history: SelectionHistory): SelectionPlan {
  const initial = history.rows.map((value, index) => ({
    id: `r${index}`,
    a: A_VALUES[value] ?? "q",
    b: `b${index}`,
    lock: `lock${index}`,
    c: `c${index}`,
  }));
  const cellAt = (pick: CellPick): Cell => ({
    rowId: `r${pick.row % initial.length}`,
    columnId: COLUMN_IDS[pick.column % COLUMN_IDS.length] ?? "a",
  });
  const steps = history.actions.map((action): PlanAction => {
    switch (action.kind) {
      case "click":
      case "shift":
      case "ctrl":
        return { kind: action.kind, cell: cellAt(action) };
      case "paste": {
        const values = Array.from({ length: action.height }, (_, i) =>
          Array.from(
            { length: action.width },
            (_, j) => `p${(action.seed + i * 3 + j) % 10}`,
          ),
        );
        return {
          kind: "paste",
          values,
          text: values.map((row) => row.join("\t")).join("\n"),
        };
      }
      default:
        return action;
    }
  });
  return { initial, steps };
}

function key(cell: Cell) {
  return `${cell.rowId}:${cell.columnId}`;
}

function model(plan: SelectionPlan): ExpectedStep[] {
  let data = plan.initial.map((row) => ({ ...row }));
  let query = "";
  let ranges: Range[] = [];
  const expected: ExpectedStep[] = [];

  const shownRows = () =>
    data
      .filter((row) => row.a.toLowerCase().includes(query))
      .map((row) => row.id);
  const single = (cell: Cell, exclude = false): Range => ({
    anchor: cell,
    focus: cell,
    exclude,
  });
  const selectedKeys = () => {
    const rows = shownRows();
    const selected = new Set<string>();
    for (const range of ranges) {
      const rowIndexes = [range.anchor.rowId, range.focus.rowId].map((id) =>
        rows.indexOf(id),
      );
      const columnIndexes = [range.anchor.columnId, range.focus.columnId].map(
        (id) => COLUMN_IDS.indexOf(id),
      );
      if ([...rowIndexes, ...columnIndexes].some((index) => index < 0))
        continue;
      for (let r = Math.min(...rowIndexes); r <= Math.max(...rowIndexes); r++) {
        for (
          let c = Math.min(...columnIndexes);
          c <= Math.max(...columnIndexes);
          c++
        ) {
          const cellKey = `${rows[r]}:${COLUMN_IDS[c]}`;
          if (range.exclude) selected.delete(cellKey);
          else selected.add(cellKey);
        }
      }
    }
    return selected;
  };
  const shownSelection = () => {
    const [first, second] = ranges;
    const isSingleCell =
      first !== undefined &&
      second === undefined &&
      key(first.anchor) === key(first.focus);
    return isSingleCell ? new Set<string>() : selectedKeys();
  };
  const move = (from: Cell, direction: Direction): Cell | null => {
    const rows = shownRows();
    const rowIndex = rows.indexOf(from.rowId);
    if (rowIndex === -1) return null;
    const last = rows.length - 1;
    const columnIndex = COLUMN_IDS.indexOf(from.columnId);
    const targets: Record<Direction, [number, number]> = {
      up: [Math.max(0, rowIndex - 1), columnIndex],
      down: [Math.min(last, rowIndex + 1), columnIndex],
      left: [rowIndex, Math.max(0, columnIndex - 1)],
      right: [rowIndex, Math.min(COLUMN_IDS.length - 1, columnIndex + 1)],
      home: [rowIndex, 0],
      end: [rowIndex, COLUMN_IDS.length - 1],
      "ctrl+home": [0, 0],
      "ctrl+end": [last, COLUMN_IDS.length - 1],
      "ctrl+up": [0, columnIndex],
      "ctrl+down": [last, columnIndex],
    };
    const [nextRow, nextColumn] = targets[direction];
    const target = {
      rowId: rows[nextRow] ?? from.rowId,
      columnId: COLUMN_IDS[nextColumn] ?? from.columnId,
    };
    return key(target) === key(from) ? null : target;
  };
  const paste = (values: string[][]) => {
    const active = ranges.at(-1);
    if (!active) return;
    const rows = shownRows();
    const selected = selectedKeys();
    const isFill = values.length === 1 && values[0]?.length === 1;
    const writes = new Map<string, string>();
    if (isFill && selected.size >= 2) {
      const at = [...selected].map((cellKey) => {
        const [rowId = "", columnId = ""] = cellKey.split(":");
        return [rows.indexOf(rowId), COLUMN_IDS.indexOf(columnId as ColumnId)];
      });
      for (const cellKey of selected) {
        if (!cellKey.endsWith(":lock"))
          writes.set(cellKey, values[0]?.[0] ?? "");
      }
      if (writes.size > 0) {
        const rowIndexes = at.map(([r]) => r ?? 0);
        const columnIndexes = at.map(([, c]) => c ?? 0);
        ranges = [
          {
            anchor: {
              rowId: rows[Math.min(...rowIndexes)] ?? "",
              columnId: COLUMN_IDS[Math.min(...columnIndexes)] ?? "a",
            },
            focus: {
              rowId: rows[Math.max(...rowIndexes)] ?? "",
              columnId: COLUMN_IDS[Math.max(...columnIndexes)] ?? "a",
            },
            exclude: false,
          },
        ];
      }
    } else {
      const rowIndex = rows.indexOf(active.anchor.rowId);
      const columnIndex = COLUMN_IDS.indexOf(active.anchor.columnId);
      if (rowIndex === -1) return;
      let endRow = rowIndex;
      let endColumn = columnIndex;
      values.forEach((line, i) => {
        const rowId = rows[rowIndex + i];
        if (!rowId) return;
        line.forEach((text, j) => {
          const columnId = COLUMN_IDS[columnIndex + j];
          if (!columnId) return;
          endRow = Math.max(endRow, rowIndex + i);
          endColumn = Math.max(endColumn, columnIndex + j);
          if (columnId !== "lock") writes.set(`${rowId}:${columnId}`, text);
        });
      });
      if (writes.size > 0) {
        ranges = [
          {
            anchor: active.anchor,
            focus: {
              rowId: rows[endRow] ?? active.anchor.rowId,
              columnId: COLUMN_IDS[endColumn] ?? active.anchor.columnId,
            },
            exclude: false,
          },
        ];
      }
    }
    data = data.map((row) => {
      const next = { ...row };
      for (const columnId of COLUMN_IDS) {
        const value = writes.get(`${row.id}:${columnId}`);
        if (value !== undefined) next[columnId] = value;
      }
      return next;
    });
    return isFill && selected.size >= 2;
  };

  for (const action of plan.steps) {
    switch (action.kind) {
      case "click":
        ranges = [single(action.cell)];
        break;
      case "shift": {
        const active = ranges.at(-1);
        ranges = active
          ? [...ranges.slice(0, -1), { ...active, focus: action.cell }]
          : [single(action.cell)];
        break;
      }
      case "ctrl":
        ranges = [
          ...ranges,
          single(action.cell, shownSelection().has(key(action.cell))),
        ];
        break;
      case "key": {
        const active = ranges.at(-1);
        if (!active) break;
        const target = move(
          action.extend ? active.focus : active.anchor,
          action.direction,
        );
        if (!target) break;
        ranges = action.extend
          ? [...ranges.slice(0, -1), { ...active, focus: target }]
          : [single(target)];
        break;
      }
      case "filter":
        query = action.query;
        break;
      case "paste":
        paste(action.values);
        break;
    }
    expected.push({
      selected: [...shownSelection()].sort(),
      focused: ranges.at(-1)?.anchor ?? null,
      data,
    });
  }
  return expected;
}

const columns: ColumnDef<DataGridFeatures, GridRow>[] = [
  {
    id: "a",
    accessorKey: "a",
    filterFn: (row, columnId, filterValue: string) =>
      stringifyUnknown(row.getValue(columnId))
        .toLowerCase()
        .includes(filterValue),
  },
  { id: "b", accessorKey: "b" },
  { id: "lock", accessorKey: "lock", enableCellEditing: false },
  { id: "c", accessorKey: "c" },
];

async function driver(
  plan: SelectionPlan,
  observe: (checkpoint: string, value: unknown) => void,
) {
  let clipboard = "";
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      readText: () => Promise.resolve(clipboard),
      writeText: (text: string) => {
        clipboard = text;
        return Promise.resolve();
      },
    },
  });
  const frame = vi
    .spyOn(window, "requestAnimationFrame")
    .mockImplementation(() => 0);
  const { result, unmount } = renderHook(() => {
    const [data, setData] = useState(plan.initial);
    const grid = useDataGrid<GridRow>({
      data,
      columns,
      getRowId: (row) => row.id,
      onDataChange: setData,
      onClipboardNotice: () => {},
    });
    return { table: grid.table, data };
  });
  const table = () => result.current.table as Table<DataGridFeatures, GridRow>;

  try {
    for (const action of plan.steps) {
      if (action.kind === "paste") {
        clipboard = action.text;
        await act(async () => {
          await table().pasteCells();
        });
      } else {
        act(() => {
          switch (action.kind) {
            case "click":
              table().setFocusedCell(action.cell.rowId, action.cell.columnId);
              break;
            case "shift":
              table().extendCellSelectionTo(action.cell);
              break;
            case "ctrl": {
              const { rowId, columnId } = action.cell;
              table().selectCellRange(
                {
                  anchorRowId: rowId,
                  anchorColumnId: columnId,
                  focusRowId: rowId,
                  focusColumnId: columnId,
                },
                {
                  mode: table().getIsCellSelected(rowId, columnId)
                    ? "exclude"
                    : "include",
                },
              );
              break;
            }
            case "key":
              table().navigate(action.direction as NavigationDirection, {
                extend: action.extend,
              });
              break;
            case "filter":
              table().setColumnFilters(
                action.query === "" ? [] : [{ id: "a", value: action.query }],
              );
              break;
          }
        });
      }
      const shown = table()
        .getRowModel()
        .rows.map((row) => row.id);
      const focused = table().getFocusedCell();
      observe("step", {
        selected: shown
          .flatMap((rowId) =>
            COLUMN_IDS.filter((columnId) =>
              table().getIsCellSelected(rowId, columnId),
            ).map((columnId) => `${rowId}:${columnId}`),
          )
          .sort(),
        focused: focused
          ? { rowId: focused.row.id, columnId: focused.column.id }
          : null,
        data: result.current.data.map((row) => ({ ...row })),
      });
      if (action.kind === "ctrl") observe("reach", "ctrl");
      if (action.kind === "paste") observe("reach", "paste");
    }
  } catch (error) {
    observe("error", error instanceof Error ? error.message : String(error));
  } finally {
    unmount();
    frame.mockRestore();
  }
}

type Trace = ReadonlyArray<{ checkpoint: string; value: unknown }>;

function steps(trace: Trace) {
  return trace
    .filter((entry) => entry.checkpoint === "step")
    .map((entry) => entry.value as ExpectedStep);
}

function thrown(trace: Trace, law: string) {
  const error = trace.find((entry) => entry.checkpoint === "error");
  return error
    ? violation("error", `a step threw: ${String(error.value)}`, law)
    : undefined;
}

const constructed = [
  {
    name: "fill paste into two Ctrl-clicked cells",
    enters: ["ctrl", "paste"],
    build: (base: SelectionHistory): SelectionHistory => ({
      ...base,
      actions: [
        { kind: "click", row: 0, column: 0 },
        { kind: "ctrl", row: 1, column: 3 },
        { kind: "paste", width: 1, height: 1, seed: 7 },
      ],
    }),
  },
  {
    name: "a block pasted over the read-only column at the bottom edge",
    enters: ["paste"],
    build: (base: SelectionHistory): SelectionHistory => ({
      ...base,
      actions: [
        { kind: "click", row: base.rows.length - 1, column: 1 },
        { kind: "paste", width: 3, height: 2, seed: 1 },
      ],
    }),
  },
];

const histories = {
  arbitrary: historyArbitrary,
  runs: 80,
  fixedSeeds: [20261203],
  constructed,
  states: ["ctrl", "paste"],
};

oracleProperty({
  id: "data-grid-selection",
  law: {
    statement:
      "For every legal history, after each step the selected cells are the ranges folded in order (include adds, exclude removes, a range with a hidden end does nothing), the active cell is the last range's anchor, and keyboard moves follow the spreadsheet rules without leaving the shown rows or columns.",
    authority:
      "Decision by sadmann7 (GitHub sadmann7), 2026-12-03: keyboard moves never put the active cell outside the visible rows and columns. Include and exclude follow onCellClick in use-data-grid.ts and TanStack Table's selectCellRange modes.",
    limits:
      "No sorting, column hiding, Tab, paging or select-all. The selection after a fill paste follows production.",
  },
  histories,
  resolve,
  model: (plan) => model(plan),
  driver,
  check: (_plan, observations, expected) => {
    const error = thrown(observations, "selection");
    if (error) return error;
    const observed = steps(observations);
    for (let index = 0; index < expected.length; index++) {
      const verdict =
        differs(
          `step ${index} active cell`,
          "selection",
          observed[index]?.focused,
          expected[index]?.focused,
        ) ??
        differs(
          `step ${index} selected cells`,
          "selection",
          observed[index]?.selected,
          expected[index]?.selected,
        );
      if (verdict) return verdict;
    }
    return pass;
  },
  calibrations: [
    {
      name: "a Ctrl-click that clears the earlier selection",
      law: "selection",
      history: { constructed: "fill paste into two Ctrl-clicked cells" },
      corrupt: (trace) => {
        const index = trace.findIndex(
          (entry, position) =>
            entry.checkpoint === "reach" &&
            entry.value === "ctrl" &&
            position > 0,
        );
        const step = trace[index - 1];
        if (index === -1 || !step) return undefined;
        const value = step.value as ExpectedStep;
        const copy = [...trace];
        copy[index - 1] = {
          checkpoint: "step",
          value: { ...value, selected: value.selected.slice(-1) },
        };
        return copy;
      },
    },
  ],
  owns: [
    "src/lib/data-grid-features.ts#navigate",
    "src/lib/data-grid-features.ts#getNavigationTarget",
  ],
});

oracleProperty({
  id: "data-grid-paste",
  law: {
    statement:
      "For every legal history, a pasted block lands right and down from the active cell among the shown rows, clipped to the grid, and never writes a column with enableCellEditing: false; a single pasted value with two or more cells selected writes exactly the selected editable cells.",
    authority:
      "Decision by sadmann7 (GitHub sadmann7), 2026-12-03: paste never writes outside the grid or into read-only columns. A fill writes the selection, per the Ctrl/Cmd-click selection in onCellClick, use-data-grid.ts.",
    limits:
      "No row expansion on paste (no createRow), cut, quoted TSV, or typed columns.",
  },
  histories,
  resolve,
  model: (plan) => model(plan),
  driver,
  check: (_plan, observations, expected) => {
    const error = thrown(observations, "paste");
    if (error) return error;
    const observed = steps(observations);
    for (let index = 0; index < expected.length; index++) {
      const verdict = differs(
        `step ${index} data`,
        "paste",
        observed[index]?.data,
        expected[index]?.data,
      );
      if (verdict) return verdict;
    }
    return pass;
  },
  calibrations: [
    {
      name: "a paste that also writes the read-only column",
      law: "paste",
      history: {
        constructed:
          "a block pasted over the read-only column at the bottom edge",
      },
      corrupt: (trace) => {
        const position = trace
          .map((entry) => entry.checkpoint)
          .lastIndexOf("step");
        const step = trace[position];
        if (!step) return undefined;
        const value = step.value as ExpectedStep;
        const copy = [...trace];
        copy[position] = {
          checkpoint: "step",
          value: {
            ...value,
            data: value.data.map((row) => ({ ...row, lock: "p3" })),
          },
        };
        return copy;
      },
    },
  ],
  owns: [
    "src/lib/data-grid-features.ts#pasteCells",
    "src/lib/data-grid-features.ts#getPasteTarget",
  ],
});
