"use client";

// oxlint-disable -- Throwaway spike code that never ships, so style rules are off.

import { useVirtualizer } from "@tanstack/react-virtual";
import * as React from "react";

import { cn } from "@/lib/utils";

import {
  createRowHeightPredictor,
  type ResizeStrategy,
  type RowHeightPredictor,
} from "../lib/row-height-predictor";
import { createSpikeData, type SpikeData } from "../lib/spike-data";

export type SpikeMode = "clamp" | "measure" | "predict";

const LINE_HEIGHT = 20;
const CELL_INLINE_CHROME = 17;
const ROW_BLOCK_CHROME = 16;
const INDEX_WIDTH = 72;
const CLAMP_ROW_HEIGHT = 76;
const MEASURE_ESTIMATE = 36;

const CELL_CLASS =
  "h-full shrink-0 border-e px-2 pt-1.75 pb-2 text-start text-sm **:data-[slot=data-grid-cell-content]:w-fit **:data-[slot=data-grid-cell-content]:max-w-full **:data-[slot=data-grid-cell-content]:wrap-anywhere";
const CLAMP_CLASS = "**:data-[slot=data-grid-cell-content]:line-clamp-3";
const CONTENT_CLASS = "size-full overflow-hidden outline-none";
const ROW_CLASS = "absolute top-0 left-0 flex border-b bg-background";

interface RowHeightSpikeProps {
  mode: SpikeMode;
  rowCount: number;
}

function readFont(element: HTMLElement) {
  const style = getComputedStyle(element);
  return {
    font: `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`,
    lineHeight: Number.parseFloat(style.lineHeight),
  };
}

function nextFrame() {
  return new Promise<number>((resolve) => requestAnimationFrame(resolve));
}

function heapUsed() {
  const gc = (window as unknown as { gc?: () => void }).gc;
  gc?.();
  const memory = (
    performance as unknown as { memory?: { usedJSHeapSize: number } }
  ).memory;
  return memory?.usedJSHeapSize ?? Number.NaN;
}

function buildPredictor(data: SpikeData, widths: number[], font: string) {
  return createRowHeightPredictor({
    texts: data.texts,
    widths,
    font,
    lineHeight: LINE_HEIGHT,
    cellInlineChrome: CELL_INLINE_CHROME,
    rowBlockChrome: ROW_BLOCK_CHROME,
  });
}

function sumHeights(heights: Float64Array, end: number) {
  let total = 0;
  for (let index = 0; index < end; index++) total += heights[index] as number;
  return total;
}

export function RowHeightSpike({ mode, rowCount }: RowHeightSpikeProps) {
  const data = React.useMemo(() => createSpikeData(rowCount), [rowCount]);
  const [widths, setWidths] = React.useState(() =>
    data.columns.map((column) => column.width),
  );
  const widthsRef = React.useRef(widths);
  widthsRef.current = widths;
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const probeRef = React.useRef<HTMLDivElement>(null);
  const hudRef = React.useRef<HTMLDivElement>(null);
  const predictorRef = React.useRef<RowHeightPredictor | null>(null);
  const [isReady, setIsReady] = React.useState(mode !== "predict");
  const statsRef = React.useRef<Record<string, unknown>>({});

  const virtualizer = useVirtualizer({
    count: isReady ? rowCount : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) =>
      mode === "predict"
        ? (predictorRef.current?.heights[index] ?? MEASURE_ESTIMATE)
        : mode === "clamp"
          ? CLAMP_ROW_HEIGHT
          : MEASURE_ESTIMATE,
    overscan: 10,
  });
  const virtualizerRef = React.useRef(virtualizer);
  virtualizerRef.current = virtualizer;

  React.useEffect(() => {
    if (mode !== "predict") return;
    let isCanceled = false;
    void (async () => {
      const probe = probeRef.current;
      if (!probe) return;
      const { font } = readFont(probe);
      await document.fonts.load(font, "abc").catch(() => undefined);
      await document.fonts.ready;
      if (isCanceled) return;
      const heapBefore = heapUsed();
      const start = performance.now();
      const predictor = buildPredictor(data, widthsRef.current, font);
      predictor.prepareRange(0, data.rowCount);
      const prepared = performance.now();
      predictor.layoutAll();
      const laidOut = performance.now();
      predictorRef.current = predictor;
      statsRef.current = {
        font,
        prepareMs: prepared - start,
        layoutMs: laidOut - prepared,
        uniqueTexts: predictor.uniqueTexts(),
        heapDelta: heapUsed() - heapBefore,
      };
      setIsReady(true);
    })();
    return () => {
      isCanceled = true;
    };
  }, [mode, data]);

  const onColumnResize = React.useCallback(
    (column: number, width: number) => {
      const predictor = predictorRef.current;
      const scrollElement = scrollRef.current;
      if (mode === "predict" && predictor && scrollElement) {
        const instance = virtualizerRef.current;
        const anchor = instance.getVirtualItemForOffset(
          scrollElement.scrollTop,
        );
        const inset = anchor ? scrollElement.scrollTop - anchor.start : 0;
        predictor.resizeColumn(column, width, "pair");
        pendingAnchorRef.current = anchor
          ? { index: anchor.index, inset }
          : null;
      }
      setWidths((prev) =>
        prev.map((value, i) => (i === column ? width : value)),
      );
    },
    [mode],
  );

  const pendingAnchorRef = React.useRef<{
    index: number;
    inset: number;
  } | null>(null);

  React.useLayoutEffect(() => {
    const predictor = predictorRef.current;
    const pending = pendingAnchorRef.current;
    pendingAnchorRef.current = null;
    if (!predictor || !pending || !widths) return;
    const instance = virtualizerRef.current;
    instance.measure();
    instance.scrollToOffset(
      sumHeights(predictor.heights, pending.index) + pending.inset,
    );
  }, [widths]);

  const onColumnResizeEnd = React.useCallback(() => {
    predictorRef.current?.rebuildPairs();
  }, []);

  React.useEffect(() => {
    const scrollElement = scrollRef.current;
    if (!scrollElement) return;
    let frame = 0;
    const update = () => {
      const hud = hudRef.current;
      if (hud) {
        const range = scrollElement.scrollHeight - scrollElement.clientHeight;
        const first = virtualizerRef.current.getVirtualItemForOffset(
          scrollElement.scrollTop,
        );
        hud.textContent = `mode ${mode} · rows ${rowCount.toLocaleString()} · top row ${first ? first.index + 1 : "-"} · thumb ${range > 0 ? ((scrollElement.scrollTop / range) * 100).toFixed(2) : "0"}% · scrollHeight ${scrollElement.scrollHeight.toLocaleString()}px`;
      }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [mode, rowCount]);

  React.useEffect(() => {
    const api = createBenchApi({
      data,
      mode,
      getScrollElement: () => scrollRef.current,
      getProbe: () => probeRef.current,
      getVirtualizer: () => virtualizerRef.current,
      getPredictor: () => predictorRef.current,
      getWidths: () => widthsRef.current,
      getStats: () => statsRef.current,
      onColumnResize,
      onColumnResizeEnd,
    });
    (window as unknown as { __spike: unknown }).__spike = api;
  }, [data, mode, onColumnResize, onColumnResizeEnd]);

  const totalWidth =
    INDEX_WIDTH + widths.reduce((sum, width) => sum + width, 0);

  return (
    <div className="container flex flex-col gap-3 py-6">
      <div
        ref={probeRef}
        aria-hidden
        className={cn(CELL_CLASS, "invisible absolute")}
      />
      <div
        ref={hudRef}
        data-slot="spike-hud"
        className="rounded-md border bg-muted px-3 py-2 font-mono text-xs tabular-nums"
      />
      <div
        ref={scrollRef}
        data-slot="spike-scroll"
        className="relative h-[600px] overflow-auto rounded-md border"
      >
        <div
          className="sticky top-0 z-10 flex border-b bg-muted text-sm font-medium"
          style={{ width: totalWidth }}
        >
          <div className={CELL_CLASS} style={{ width: INDEX_WIDTH }}>
            #
          </div>
          {data.columns.map((column, index) => (
            <ColumnHeader
              key={column.id}
              label={column.label}
              width={widths[index] as number}
              onResize={(width) => onColumnResize(index, width)}
              onResizeEnd={onColumnResizeEnd}
            />
          ))}
        </div>
        <div
          className="relative"
          style={{ height: virtualizer.getTotalSize(), width: totalWidth }}
        >
          {virtualizer.getVirtualItems().map((item) => (
            <div
              key={item.key}
              ref={mode === "measure" ? virtualizer.measureElement : undefined}
              data-index={item.index}
              data-slot="spike-row"
              className={ROW_CLASS}
              style={{
                width: totalWidth,
                transform: `translateY(${item.start}px)`,
                height: mode === "measure" ? undefined : item.size,
              }}
            >
              <div
                className={cn(CELL_CLASS, mode === "measure" && "h-auto")}
                style={{ width: INDEX_WIDTH }}
              >
                <div
                  data-slot="data-grid-cell-content"
                  className={CONTENT_CLASS}
                >
                  {item.index + 1}
                </div>
              </div>
              {data.columns.map((column, columnIndex) => (
                <div
                  key={column.id}
                  className={cn(
                    CELL_CLASS,
                    mode === "clamp" && CLAMP_CLASS,
                    mode === "measure" && "h-auto",
                  )}
                  style={{ width: widths[columnIndex] }}
                >
                  <div
                    data-slot="data-grid-cell-content"
                    dir="auto"
                    className={CONTENT_CLASS}
                  >
                    {data.texts[columnIndex]?.[item.index]}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface ColumnHeaderProps {
  label: string;
  width: number;
  onResize: (width: number) => void;
  onResizeEnd: () => void;
}

function ColumnHeader({
  label,
  width,
  onResize,
  onResizeEnd,
}: ColumnHeaderProps) {
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const startX = event.clientX;
    const startWidth = width;
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const onMove = (moveEvent: PointerEvent) => {
      onResize(
        Math.max(60, Math.round(startWidth + moveEvent.clientX - startX)),
      );
    };
    const onUp = () => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onUp);
      onResizeEnd();
    };
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onUp);
  };

  return (
    <div className={cn(CELL_CLASS, "relative")} style={{ width }}>
      {label}
      <div
        data-slot="spike-resize-handle"
        className="absolute inset-y-0 end-0 w-2 cursor-col-resize bg-border/60 hover:bg-primary"
        onPointerDown={onPointerDown}
      />
    </div>
  );
}

interface BenchApiOptions {
  data: SpikeData;
  mode: SpikeMode;
  getScrollElement: () => HTMLDivElement | null;
  getProbe: () => HTMLDivElement | null;
  getVirtualizer: () => ReturnType<
    typeof useVirtualizer<HTMLDivElement, Element>
  >;
  getPredictor: () => RowHeightPredictor | null;
  getWidths: () => number[];
  getStats: () => Record<string, unknown>;
  onColumnResize: (column: number, width: number) => void;
  onColumnResizeEnd: () => void;
}

function createBenchApi(options: BenchApiOptions) {
  const { data, getScrollElement, getProbe, getVirtualizer } = options;
  let truth: RowHeightPredictor | null = null;

  function getFont(override?: string) {
    const probe = getProbe();
    if (!probe) throw new Error("No probe");
    return override ?? readFont(probe).font;
  }

  function getTruth() {
    if (!truth) {
      truth = buildPredictor(data, options.getWidths(), getFont());
      truth.prepareRange(0, data.rowCount);
      truth.layoutAll();
    }
    return truth;
  }

  function predictAll(
    params: { shareDuplicates?: boolean; chunk?: number } = {},
  ) {
    const font = getFont();
    const heapBefore = heapUsed();
    const start = performance.now();
    const predictor = createRowHeightPredictor({
      texts: data.texts,
      widths: options.getWidths(),
      font,
      lineHeight: LINE_HEIGHT,
      cellInlineChrome: CELL_INLINE_CHROME,
      rowBlockChrome: ROW_BLOCK_CHROME,
      shareDuplicates: params.shareDuplicates ?? true,
    });
    const chunk = params.chunk ?? data.rowCount;
    let longestChunkMs = 0;
    for (let row = 0; row < data.rowCount; row += chunk) {
      const chunkStart = performance.now();
      predictor.prepareRange(row, Math.min(data.rowCount, row + chunk));
      longestChunkMs = Math.max(longestChunkMs, performance.now() - chunkStart);
    }
    const prepared = performance.now();
    predictor.layoutAll();
    const laidOut = performance.now();
    const heapAfter = heapUsed();
    const result = {
      rows: data.rowCount,
      cells: data.rowCount * data.columns.length,
      uniqueTexts: predictor.uniqueTexts(),
      prepareMs: prepared - start,
      layoutMs: laidOut - prepared,
      totalMs: laidOut - start,
      longestChunkMs,
      heapDeltaMB: (heapAfter - heapBefore) / 1048576,
    };
    truth = predictor;
    return result;
  }

  function resizeBench(column: number, steps: number[]) {
    const predictor = getTruth();
    const results: Record<ResizeStrategy, number[]> = {
      pair: [],
      lines: [],
      full: [],
    };
    for (const strategy of ["pair", "lines", "full"] as ResizeStrategy[]) {
      predictor.rebuildPairs();
      for (const width of steps) {
        const start = performance.now();
        predictor.resizeColumn(column, width, strategy);
        results[strategy].push(performance.now() - start);
      }
    }
    const rebuildStart = performance.now();
    predictor.rebuildPairs();
    const rebuildMs = performance.now() - rebuildStart;
    const virtualizer = getVirtualizer();
    const measureStart = performance.now();
    virtualizer.measure();
    virtualizer.getTotalSize();
    const virtualizerMs = performance.now() - measureStart;
    return { ...results, rebuildMs, virtualizerMs };
  }

  async function uiResizeBench(column: number, steps: number[]) {
    const frames: number[] = [];
    for (const width of steps) {
      const start = performance.now();
      options.onColumnResize(column, width);
      await nextFrame();
      frames.push(performance.now() - start);
    }
    options.onColumnResizeEnd();
    return frames;
  }

  function accuracy(
    params: {
      sample?: number;
      widths?: number[];
      fontOverride?: string;
      scale?: number;
    } = {},
  ) {
    const sample = Math.min(params.sample ?? 2000, data.rowCount);
    const widths = params.widths ?? options.getWidths();
    const font = getFont();
    const predictFont = params.fontOverride ?? font;
    const probe = getProbe();
    const lineHeight = probe ? readFont(probe).lineHeight : LINE_HEIGHT;
    const scale = params.scale ?? 1;
    let lineExact = 0;
    const stride = Math.max(1, Math.floor(data.rowCount / sample));
    const rows: number[] = [];
    for (
      let row = 0;
      row < data.rowCount && rows.length < sample;
      row += stride
    ) {
      rows.push(row);
    }
    const texts = data.texts.map((column) =>
      rows.map((row) => column[row] as string),
    );
    const predictor = createRowHeightPredictor({
      texts,
      widths,
      font: predictFont,
      lineHeight,
      cellInlineChrome:
        (CELL_INLINE_CHROME - 1) * (lineHeight / LINE_HEIGHT) + 1,
      rowBlockChrome: ROW_BLOCK_CHROME,
    });
    predictor.prepareRange(0, rows.length);
    predictor.layoutAll();

    const host = document.createElement("div");
    host.style.cssText =
      "position:absolute;top:0;left:0;visibility:hidden;pointer-events:none;contain:layout";
    getScrollElement()?.parentElement?.appendChild(host);
    const totalWidth =
      INDEX_WIDTH + widths.reduce((sum, width) => sum + width, 0);
    const rowElements: HTMLDivElement[] = [];
    const contentElements: HTMLDivElement[][] = [];
    for (let i = 0; i < rows.length; i++) {
      const row = document.createElement("div");
      row.className = ROW_CLASS.replace("absolute top-0 left-0 ", "");
      row.style.width = `${totalWidth}px`;
      const indexCell = document.createElement("div");
      indexCell.className = CELL_CLASS;
      indexCell.style.width = `${INDEX_WIDTH}px`;
      indexCell.textContent = String((rows[i] as number) + 1);
      row.appendChild(indexCell);
      const contents: HTMLDivElement[] = [];
      for (let column = 0; column < data.columns.length; column++) {
        const cell = document.createElement("div");
        cell.className = CELL_CLASS;
        cell.style.width = `${widths[column]}px`;
        const content = document.createElement("div");
        content.dataset.slot = "data-grid-cell-content";
        content.dir = "auto";
        content.className = CONTENT_CLASS;
        content.textContent = texts[column]?.[i] ?? "";
        cell.appendChild(content);
        row.appendChild(cell);
        contents.push(content);
      }
      host.appendChild(row);
      rowElements.push(row);
      contentElements.push(contents);
    }

    const byKind: Record<
      string,
      { cells: number; exact: number; maxError: number }
    > = {};
    let rowExact = 0;
    let rowMaxError = 0;
    let rowErrorSum = 0;
    let cellCount = 0;
    let cellExact = 0;
    let cellMaxError = 0;
    const misses: {
      row: number;
      column: string;
      kind: string;
      predicted: number;
      actual: number;
      text: string;
    }[] = [];
    for (let i = 0; i < rows.length; i++) {
      const actualRow = (
        rowElements[i] as HTMLDivElement
      ).getBoundingClientRect().height;
      const predictedRow = predictor.heights[i] as number;
      const rowError = Math.abs(actualRow - predictedRow);
      if (rowError < 0.5) rowExact++;
      rowMaxError = Math.max(rowMaxError, rowError);
      rowErrorSum += rowError;
      for (let column = 0; column < data.columns.length; column++) {
        const kind = data.kinds[column]?.[rows[i] as number] as string;
        const text = texts[column]?.[i] ?? "";
        if (text === "") continue;
        const content = contentElements[i]?.[column];
        if (!content) continue;
        const actual = content.getBoundingClientRect().height;
        const predictedLines = predictor.predictCellLines(column, i);
        if (Math.round(actual / (lineHeight * scale)) === predictedLines)
          lineExact++;
        const predicted = predictedLines * LINE_HEIGHT;
        const error = Math.abs(actual - predicted);
        const bucket = (byKind[kind] ??= { cells: 0, exact: 0, maxError: 0 });
        bucket.cells++;
        cellCount++;
        if (error < 0.5) {
          bucket.exact++;
          cellExact++;
        } else if (misses.length < 20) {
          misses.push({
            row: rows[i] as number,
            column: data.columns[column]?.id ?? "",
            kind,
            predicted,
            actual,
            text: text.slice(0, 120),
          });
        }
        bucket.maxError = Math.max(bucket.maxError, error);
        cellMaxError = Math.max(cellMaxError, error);
      }
    }
    host.remove();
    return {
      font,
      predictFont,
      widths,
      devicePixelRatio: window.devicePixelRatio,
      rows: rows.length,
      rowExactPct: (rowExact / rows.length) * 100,
      rowMaxError,
      rowMeanError: rowErrorSum / rows.length,
      cells: cellCount,
      cellExactPct: (cellExact / cellCount) * 100,
      cellLinesExactPct: (lineExact / cellCount) * 100,
      lineHeight,
      cellMaxError,
      byKind: Object.fromEntries(
        Object.entries(byKind).map(([kind, bucket]) => [
          kind,
          {
            cells: bucket.cells,
            exactPct: (bucket.exact / bucket.cells) * 100,
            maxError: bucket.maxError,
          },
        ]),
      ),
      misses,
    };
  }

  function clipStats() {
    const predictor = getTruth();
    let clipped = 0;
    const histogram: Record<number, number> = {};
    for (let row = 0; row < data.rowCount; row++) {
      const lines = Math.round(
        ((predictor.heights[row] as number) - ROW_BLOCK_CHROME) / LINE_HEIGHT,
      );
      histogram[lines] = (histogram[lines] ?? 0) + 1;
      if (lines > 3) clipped++;
    }
    return {
      rowsClippedAtTallPct: (clipped / data.rowCount) * 100,
      lineHistogram: histogram,
      trueTotalHeight: sumHeights(predictor.heights, data.rowCount),
      meanRowHeight:
        sumHeights(predictor.heights, data.rowCount) / data.rowCount,
    };
  }

  function firstVisibleRow(scrollElement: HTMLDivElement) {
    const top = scrollElement.getBoundingClientRect().top + 37;
    let best: { index: number; top: number } | null = null;
    for (const row of scrollElement.querySelectorAll<HTMLElement>(
      "[data-slot=spike-row]",
    )) {
      const rect = row.getBoundingClientRect();
      if (rect.bottom > top && (best === null || rect.top < best.top)) {
        best = { index: Number(row.dataset.index), top: rect.top };
      }
    }
    return best;
  }

  function rowTop(scrollElement: HTMLDivElement, index: number) {
    const row = scrollElement.querySelector<HTMLElement>(
      `[data-slot=spike-row][data-index="${index}"]`,
    );
    return row ? row.getBoundingClientRect().top : null;
  }

  function thumb(scrollElement: HTMLDivElement) {
    const range = scrollElement.scrollHeight - scrollElement.clientHeight;
    return range > 0 ? scrollElement.scrollTop / range : 0;
  }

  async function settle(frames = 10) {
    for (let i = 0; i < frames; i++) await nextFrame();
  }

  async function reset() {
    const scrollElement = getScrollElement();
    if (!scrollElement) return;
    getVirtualizer().measure();
    scrollElement.scrollTop = 0;
    await settle(10);
  }

  async function jumpTest(fraction = 0.5, frames = 60) {
    const scrollElement = getScrollElement();
    if (!scrollElement) throw new Error("No scroll element");
    const truthHeights = getTruth().heights;
    const trueTotal = sumHeights(truthHeights, data.rowCount);
    const scrollHeightBefore = scrollElement.scrollHeight;
    scrollElement.scrollTop =
      fraction * (scrollElement.scrollHeight - scrollElement.clientHeight);
    await nextFrame();
    const anchor = firstVisibleRow(scrollElement);
    if (!anchor) throw new Error("No anchor");
    const thumbStart = thumb(scrollElement);
    let anchorDrift = 0;
    let scrollTopChanges = 0;
    let lastScrollTop = scrollElement.scrollTop;
    for (let i = 0; i < frames; i++) {
      await nextFrame();
      const top = rowTop(scrollElement, anchor.index);
      if (top !== null)
        anchorDrift = Math.max(anchorDrift, Math.abs(top - anchor.top));
      if (scrollElement.scrollTop !== lastScrollTop) scrollTopChanges++;
      lastScrollTop = scrollElement.scrollTop;
    }
    const thumbEnd = thumb(scrollElement);
    const anchorTrueFraction =
      sumHeights(truthHeights, anchor.index) /
      (trueTotal - scrollElement.clientHeight + 37);
    return {
      anchorIndex: anchor.index,
      anchorDrift,
      scrollTopChanges,
      thumbStart,
      thumbEnd,
      thumbDriftPct: (thumbEnd - thumbStart) * 100,
      anchorTrueFraction,
      thumbVsTruePct: (thumbStart - anchorTrueFraction) * 100,
      scrollHeightBefore,
      scrollHeightAfter: scrollElement.scrollHeight,
      trueTotal,
    };
  }

  async function flingTest(delta: number, frames: number) {
    const scrollElement = getScrollElement();
    if (!scrollElement) throw new Error("No scroll element");
    const scrollHeightBefore = scrollElement.scrollHeight;
    const thumbBefore = thumb(scrollElement);
    let jitterFrames = 0;
    let jitterMax = 0;
    let jitterSum = 0;
    const longFrames: number[] = [];
    let last = performance.now();
    for (let i = 0; i < frames; i++) {
      const anchor = firstVisibleRow(scrollElement);
      const before = scrollElement.scrollTop;
      scrollElement.scrollTop = before + delta;
      const applied = scrollElement.scrollTop - before;
      const now = await nextFrame();
      longFrames.push(now - last);
      last = now;
      if (!anchor) continue;
      const top = rowTop(scrollElement, anchor.index);
      if (top === null) continue;
      const jitter = Math.abs(top - (anchor.top - applied));
      if (jitter > 0.5) jitterFrames++;
      jitterMax = Math.max(jitterMax, jitter);
      jitterSum += jitter;
    }
    await settle(20);
    longFrames.sort((a, b) => a - b);
    return {
      delta,
      frames,
      jitterFrames,
      jitterMax,
      jitterSum,
      p95FrameMs: longFrames[Math.floor(longFrames.length * 0.95)],
      scrollHeightBefore,
      scrollHeightAfter: scrollElement.scrollHeight,
      thumbBefore,
      thumbAfter: thumb(scrollElement),
    };
  }

  return {
    mode: options.mode,
    stats: options.getStats,
    predictAll,
    resizeBench,
    uiResizeBench,
    accuracy,
    clipStats,
    jumpTest,
    flingTest,
    reset,
    settle,
    heapUsed,
    domNodes: () => document.getElementsByTagName("*").length,
    measuredCount: () =>
      (getVirtualizer() as unknown as { itemSizeCache: Map<unknown, number> })
        .itemSizeCache.size,
  };
}
