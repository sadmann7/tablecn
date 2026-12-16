// oxlint-disable -- Throwaway spike code that never ships, so style rules are off.
import { layout, type PreparedText, prepare } from "@chenglou/pretext";

export type ResizeStrategy = "pair" | "lines" | "full";

export interface RowHeightPredictorOptions {
  texts: string[][];
  widths: number[];
  font: string;
  lineHeight: number;
  cellInlineChrome: number;
  rowBlockChrome: number;
  shareDuplicates?: boolean;
}

export interface RowHeightPredictor {
  heights: Float64Array;
  lines: Uint16Array[];
  prepareRange: (start: number, end: number) => void;
  layoutAll: () => void;
  resizeColumn: (
    column: number,
    width: number,
    strategy: ResizeStrategy,
  ) => number;
  rebuildPairs: () => void;
  getContentWidth: (column: number) => number;
  predictCellLines: (column: number, row: number) => number;
  uniqueTexts: () => number;
}

export function createRowHeightPredictor(
  options: RowHeightPredictorOptions,
): RowHeightPredictor {
  const {
    texts,
    font,
    lineHeight,
    cellInlineChrome,
    rowBlockChrome,
    shareDuplicates = true,
  } = options;
  const widths = [...options.widths];
  const columnCount = texts.length;
  const rowCount = texts[0]?.length ?? 0;
  const prepared: PreparedText[][] = texts.map(() => new Array(rowCount));
  const lines = texts.map(() => new Uint16Array(rowCount));
  const top1Column = new Int8Array(rowCount).fill(-1);
  const top1 = new Uint16Array(rowCount);
  const top2 = new Uint16Array(rowCount);
  const heights = new Float64Array(rowCount);
  const shared = new Map<string, PreparedText>();

  function getContentWidth(column: number) {
    return (widths[column] ?? 0) - cellInlineChrome;
  }

  function toHeight(lineCount: number) {
    return Math.max(1, lineCount) * lineHeight + rowBlockChrome;
  }

  function prepareRange(start: number, end: number) {
    for (let column = 0; column < columnCount; column++) {
      const columnTexts = texts[column] as string[];
      const columnPrepared = prepared[column] as PreparedText[];
      for (let row = start; row < end; row++) {
        const text = columnTexts[row] as string;
        if (!shareDuplicates) {
          columnPrepared[row] = prepare(text, font);
          continue;
        }
        let handle = shared.get(text);
        if (!handle) {
          handle = prepare(text, font);
          shared.set(text, handle);
        }
        columnPrepared[row] = handle;
      }
    }
  }

  function layoutColumn(column: number) {
    const width = getContentWidth(column);
    const columnPrepared = prepared[column] as PreparedText[];
    const columnLines = lines[column] as Uint16Array;
    for (let row = 0; row < rowCount; row++) {
      columnLines[row] = layout(
        columnPrepared[row] as PreparedText,
        width,
        lineHeight,
      ).lineCount;
    }
  }

  function rebuildPair(row: number) {
    let first = 0;
    let second = 0;
    let firstColumn = -1;
    for (let column = 0; column < columnCount; column++) {
      const value = (lines[column] as Uint16Array)[row] as number;
      if (value > first || firstColumn === -1) {
        second = first;
        first = value;
        firstColumn = column;
      } else if (value > second) {
        second = value;
      }
    }
    top1Column[row] = firstColumn;
    top1[row] = first;
    top2[row] = second;
    heights[row] = toHeight(first);
  }

  function rebuildPairs() {
    for (let row = 0; row < rowCount; row++) rebuildPair(row);
  }

  function layoutAll() {
    for (let column = 0; column < columnCount; column++) layoutColumn(column);
    rebuildPairs();
  }

  function resizeColumn(
    column: number,
    width: number,
    strategy: ResizeStrategy,
  ) {
    widths[column] = width;
    if (strategy === "full") {
      layoutAll();
      return rowCount;
    }
    layoutColumn(column);
    const columnLines = lines[column] as Uint16Array;
    let changed = 0;
    for (let row = 0; row < rowCount; row++) {
      let max: number;
      if (strategy === "pair") {
        const others = top1Column[row] === column ? top2[row] : top1[row];
        max = Math.max(columnLines[row] as number, others as number);
      } else {
        max = 0;
        for (let other = 0; other < columnCount; other++) {
          const value = (lines[other] as Uint16Array)[row] as number;
          if (value > max) max = value;
        }
      }
      const height = toHeight(max);
      if (height !== heights[row]) {
        heights[row] = height;
        changed++;
      }
    }
    return changed;
  }

  return {
    heights,
    lines,
    prepareRange,
    layoutAll,
    resizeColumn,
    rebuildPairs,
    getContentWidth,
    predictCellLines: (column, row) =>
      (lines[column] as Uint16Array)[row] as number,
    uniqueTexts: () => shared.size,
  };
}
