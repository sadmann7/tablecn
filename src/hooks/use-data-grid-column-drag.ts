"use client";

import type { Column, RowData, Table } from "@tanstack/react-table";

import { clamp } from "@base-ui/utils/clamp";
import { ownerDocument, ownerWindow } from "@base-ui/utils/owner";
import * as React from "react";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { getIsPointOnScrollbar } from "@/lib/data-grid-utils";

const DRAG_THRESHOLD = 6;
const TOUCH_HOLD_MS = 250;
const GLIDE_END_MS = 150;
const SCROLL_EDGE = 40;
const MAX_SCROLL_SPEED = 16;
const DROP_HYSTERESIS = 4;

interface DragParts {
  indicator: HTMLElement;
  ghost: HTMLElement;
  source: HTMLElement;
}

export function useDataGridColumnDrag<TData extends RowData>(
  tableRef: React.RefObject<Table<DataGridFeatures, TData> | null>,
  headerRef: React.RefObject<HTMLDivElement | null>,
) {
  const cancelRef = React.useRef<(() => void) | null>(null);

  const lastScrollRef = React.useRef(-Infinity);

  const scrollListenerRef = React.useRef<{
    roots: Node[];
    controller: AbortController;
  } | null>(null);

  React.useEffect(
    () => () => {
      cancelRef.current?.();
      scrollListenerRef.current?.controller.abort();
      scrollListenerRef.current = null;
    },
    [],
  );

  // Scroll events stay inside a shadow root or frame, and the header can mount after the hook.
  React.useEffect(() => {
    const header = headerRef.current;
    const roots = header
      ? [
          ...new Set(
            getRenderedAncestors(header).map((node) => node.getRootNode()),
          ),
        ]
      : [document];
    const current = scrollListenerRef.current;
    if (
      current?.roots.length === roots.length &&
      roots.every((root, index) => current.roots[index] === root)
    )
      return;
    current?.controller.abort();

    const controller = new AbortController();
    function onScroll(event: Event) {
      const header = headerRef.current;
      if (header && getRenderedAncestors(header).includes(event.target as Node))
        lastScrollRef.current = performance.now();
    }
    for (const root of roots) {
      root.addEventListener("scroll", onScroll, {
        capture: true,
        passive: true,
        signal: controller.signal,
      });
    }
    scrollListenerRef.current = { roots, controller };
  });

  const onColumnPointerDown = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const header = headerRef.current;
      if (
        event.defaultPrevented ||
        !event.isPrimary ||
        event.button !== 0 ||
        event.ctrlKey ||
        cancelRef.current ||
        !header ||
        !(event.target instanceof Element) ||
        !header.contains(event.target)
      )
        return;

      const grid = event.currentTarget;
      const parts = getDragParts(header);
      const trigger = event.target.closest<HTMLElement>("[data-column-drag]");
      const id = trigger?.dataset.columnDrag;
      const column = id ? tableRef.current?.getColumn(id) : undefined;
      if (
        !parts ||
        !trigger ||
        !column ||
        !column.getCanOrder() ||
        getIsPointOnScrollbar(grid, event.clientX, event.clientY)
      )
        return;

      // Wait for a click before opening menus that normally open on press.
      event.preventDefault();
      // The browser keeps a touch that lands mid-glide, and would cancel the drag.
      if (
        event.pointerType === "touch" &&
        performance.now() - lastScrollRef.current < GLIDE_END_MS
      )
        return;

      trigger.setPointerCapture(event.pointerId);
      cancelRef.current = startDrag(
        event.nativeEvent,
        column,
        trigger,
        header,
        grid,
        parts,
        () => {
          cancelRef.current = null;
        },
      );
    },
    [headerRef, tableRef],
  );

  return { cancelColumnDragRef: cancelRef, onColumnPointerDown };
}

function getRenderedAncestors(node: Node) {
  const ancestors: Node[] = [];
  for (let current: Node | null = node; current;) {
    ancestors.push(current);
    current =
      (current as Element).assignedSlot ??
      current.parentNode ??
      (current as ShadowRoot).host ??
      null;
  }
  return ancestors;
}

function getDragParts(header: HTMLElement): DragParts | null {
  const indicator = header.querySelector<HTMLElement>(
    '[data-slot="data-grid-column-drop"]',
  );
  const ghost = header.querySelector<HTMLElement>(
    '[data-slot="data-grid-column-ghost"]',
  );
  const source = header.querySelector<HTMLElement>(
    '[data-slot="data-grid-column-source"]',
  );
  return indicator && ghost && source ? { indicator, ghost, source } : null;
}

function startDrag<TData extends RowData>(
  event: PointerEvent,
  column: Column<DataGridFeatures, TData>,
  trigger: HTMLElement,
  header: HTMLElement,
  grid: HTMLElement,
  { indicator, ghost, source }: DragParts,
  onEnd: () => void,
) {
  const { pointerId, clientX: startX } = event;
  const win = ownerWindow(header);
  const doc = ownerDocument(header);
  const isTouch = event.pointerType === "touch";
  const cellRect = getHeaderCell(header, column.id)?.getBoundingClientRect();
  const width = cellRect?.width ?? column.getSize();
  const grabOffset = cellRect ? startX - cellRect.left : width / 2;
  const controller = new AbortController();
  const { signal } = controller;
  let holdTimer = 0;
  let frame = 0;
  let x = startX;
  let y = event.clientY;
  let isDragging = false;
  let dropStep = 0;

  function cancel() {
    controller.abort();
    win.clearTimeout(holdTimer);
    win.cancelAnimationFrame(frame);
    indicator.hidden = true;
    ghost.hidden = true;
    source.hidden = true;
    delete header.dataset.dragging;
    delete trigger.dataset.dragging;
    onEnd();
  }

  function activate() {
    if (!trigger.isConnected || !trigger.hasPointerCapture(pointerId)) {
      cancel();
      return;
    }
    isDragging = true;
    // The virtualizer can unmount the trigger while the grid scrolls.
    header.setPointerCapture(pointerId);
    header.dataset.dragging = "";
    trigger.dataset.dragging = "";
    // Pinned headers stack at 20 and the drop line at 30.
    ghost.style.zIndex = column.getIsPinned() ? "25" : "";
    draw();
  }

  function onPointerMove(move: PointerEvent) {
    if (move.pointerId !== pointerId) return;
    x = move.clientX;
    y = move.clientY;
    if (!isDragging) {
      if (Math.hypot(x - startX, y - event.clientY) < DRAG_THRESHOLD) return;
      if (isTouch) {
        cancel();
        return;
      }
      activate();
    }
    scheduleUpdate();
  }

  function scheduleUpdate() {
    if (isDragging && !frame) frame = win.requestAnimationFrame(update);
  }

  function update() {
    frame = 0;
    const rect = grid.getBoundingClientRect();
    const region = getRegion(column, header, grid);
    if (!column.getIsPinned() && y >= rect.top && y <= rect.bottom) {
      const { left, right } = region;
      const edge = Math.min(SCROLL_EDGE, (right - left) / 2);
      const distance =
        x < left + edge ? x - left - edge : Math.max(0, x - right + edge);
      if (distance && edge > 0) {
        const before = grid.scrollLeft;
        grid.scrollLeft +=
          Math.sign(distance) *
          MAX_SCROLL_SPEED *
          Math.min(1, Math.abs(distance) / edge);
        if (grid.scrollLeft !== before)
          frame = win.requestAnimationFrame(update);
      }
    }

    draw(region);
  }

  function draw(region = getRegion(column, header, grid)) {
    let { left, right } = region;
    // End pins can cover start pins without making their drop targets unreachable.
    if (column.getIsPinned() === "start") {
      const end = column.table.getEndVisibleLeafColumns()[0];
      const rect =
        end && getHeaderCell(header, end.id)?.getBoundingClientRect();
      if (rect) {
        if (column.table.options.dir === "rtl")
          left = Math.max(left, rect.right);
        else right = Math.min(right, rect.left);
      }
    }
    const headerRect = header.getBoundingClientRect();
    const height = `${grid.clientHeight}px`;

    // Keep the full leading edge for drops even when the visible box stops at a pin.
    const bounds = getGhost(headerRect);
    const ghostWidth = clamp(right - left, 0, width);
    const ghostLeft = clamp(bounds.left, left, right - ghostWidth);
    ghost.hidden = ghostWidth === 0;
    ghost.style.left = `${ghostLeft - headerRect.left}px`;
    ghost.style.width = `${ghostWidth}px`;
    ghost.style.height = height;

    const sourceRect = getHeaderCell(
      header,
      column.id,
    )?.getBoundingClientRect();
    const sourceLeft = sourceRect ? Math.max(sourceRect.left, left) : 0;
    const sourceRight = sourceRect ? Math.min(sourceRect.right, right) : 0;
    source.hidden = sourceRight <= sourceLeft;
    source.style.left = `${sourceLeft - headerRect.left}px`;
    source.style.width = `${Math.max(0, sourceRight - sourceLeft)}px`;
    source.style.height = height;

    const drop = getDrop(
      column,
      header,
      grid,
      bounds,
      { x, y },
      dropStep,
      region,
    );
    dropStep = drop?.step ?? 0;
    indicator.hidden = !drop;
    if (drop) {
      // A target cell partly under a pinned column would put the line over that column.
      indicator.style.left = `${clamp(drop.left, left - headerRect.left, right - headerRect.left)}px`;
      indicator.style.height = height;
    }
  }

  // Past the header's edges the ghost would make the grid scroll further.
  function getGhost(headerRect: DOMRect) {
    const left =
      headerRect.left +
      clamp(x - grabOffset - headerRect.left, 0, headerRect.width - width);
    return { left, right: left + width };
  }

  function onPointerUp(up: PointerEvent) {
    if (up.pointerId !== pointerId) return;
    x = up.clientX;
    y = up.clientY;
    const drop =
      isDragging &&
      getDrop(
        column,
        header,
        grid,
        getGhost(header.getBoundingClientRect()),
        { x, y },
        dropStep,
      );
    cancel();
    if (drop) column.move(drop.step);
  }

  function onPointerCancel(cancelEvent: PointerEvent) {
    if (cancelEvent.pointerId === pointerId) cancel();
  }

  if (isTouch) {
    holdTimer = win.setTimeout(activate, TOUCH_HOLD_MS);
    // Touch events keep targeting the original trigger even after it scrolls out of the DOM.
    trigger.addEventListener(
      "touchmove",
      (move) => {
        if (isDragging && move.cancelable) move.preventDefault();
      },
      { passive: false, signal },
    );
    header.addEventListener("contextmenu", (menu) => menu.preventDefault(), {
      signal,
    });
  }

  header.addEventListener("pointermove", onPointerMove, { signal });
  grid.addEventListener("scroll", scheduleUpdate, { passive: true, signal });
  doc.addEventListener("pointerup", onPointerUp, { signal });
  doc.addEventListener("pointercancel", onPointerCancel, { signal });
  doc.addEventListener(
    "lostpointercapture",
    (lost) => {
      if (
        lost.target === doc ||
        lost.target === (isDragging ? header : trigger)
      )
        onPointerCancel(lost);
    },
    { signal },
  );
  win.addEventListener("blur", cancel, { signal });
  return () => {
    if (!isDragging && trigger.hasPointerCapture(pointerId))
      header.setPointerCapture(pointerId);
    cancel();
  };
}

function getRegion<TData extends RowData>(
  column: Column<DataGridFeatures, TData>,
  header: HTMLElement,
  grid: HTMLElement,
) {
  const gridLeft = grid.getBoundingClientRect().left + grid.clientLeft;
  const gridRight = gridLeft + grid.clientWidth;
  const { table } = column;
  const isRtl = table.options.dir === "rtl";
  const pinned = column.getIsPinned();
  // Pinned headers stay mounted and can grow or stop short of the grid edge.
  let start;
  let end;
  if (pinned) {
    const pins = table.getPinnedVisibleLeafColumns(pinned);
    let first = column.getIndex(pinned);
    let last = first;
    while (pins[first - 1]?.getCanOrder()) first--;
    while (pins[last + 1]?.getCanOrder()) last++;
    start = pins[first];
    end = pins[last];
  } else {
    start = table.getStartVisibleLeafColumns().at(-1);
    end = table.getEndVisibleLeafColumns()[0];
  }
  const left = isRtl ? end : start;
  const right = isRtl ? start : end;
  const leftRect =
    left && getHeaderCell(header, left.id)?.getBoundingClientRect();
  const rightRect =
    right && getHeaderCell(header, right.id)?.getBoundingClientRect();
  return {
    left: Math.max(gridLeft, leftRect?.[pinned ? "left" : "right"] ?? gridLeft),
    right: Math.min(
      gridRight,
      rightRect?.[pinned ? "right" : "left"] ?? gridRight,
    ),
  };
}

function getHeaderCell(header: HTMLElement, columnId: string) {
  return header.querySelector<HTMLElement>(
    `[data-slot="data-grid-header-cell"][data-column-id="${CSS.escape(columnId)}"]`,
  );
}

// Like a sortable list, the ghost's leading edge passing a column's middle moves
// it past. A few pixels of give keep a still hand from flipping the spot back.
function getDrop<TData extends RowData>(
  column: Column<DataGridFeatures, TData>,
  header: HTMLElement,
  grid: HTMLElement,
  ghost: { left: number; right: number },
  pointer: { x: number; y: number },
  currentStep: number,
  visible = getRegion(column, header, grid),
) {
  const rect = grid.getBoundingClientRect();
  if (
    visible.right <= visible.left ||
    pointer.x < rect.left ||
    pointer.x > rect.right ||
    pointer.y < rect.top ||
    pointer.y > rect.bottom
  )
    return null;
  const { table } = column;
  const isRtl = table.options.dir === "rtl";
  const pinned = column.getIsPinned();
  const region = pinned || "center";
  const from = column.getIndex(region);
  const headerRect = header.getBoundingClientRect();
  let best: { step: number; left: number } | null = null;

  for (const cell of header.querySelectorAll<HTMLElement>(
    '[data-slot="data-grid-header-cell"]',
  )) {
    const id = cell.dataset.columnId;
    const target = id ? table.getColumn(id) : undefined;
    if (
      !target ||
      target === column ||
      target.getIsPinned() !== pinned ||
      !target.getCanOrder()
    )
      continue;
    const bounds = cell.getBoundingClientRect();
    const middle = bounds.left + bounds.width / 2;
    // A wide target's middle can sit behind a pin. Allow for subpixel rounding at the edges.
    const fillsGap =
      bounds.left <= visible.left + 0.5 && bounds.right >= visible.right - 0.5;
    if (!fillsGap && (middle < visible.left || middle > visible.right))
      continue;

    const step = target.getIndex(region) - from;
    const isCurrent =
      Math.sign(step) === Math.sign(currentStep) &&
      Math.abs(step) <= Math.abs(currentStep);
    const give = isCurrent ? DROP_HYSTERESIS : -DROP_HYSTERESIS;
    const isLeft = step < 0 !== isRtl;
    const isPassed = isLeft
      ? ghost.left < middle + give
      : ghost.right > middle - give;
    if (!isPassed || Math.abs(step) <= Math.abs(best?.step ?? 0)) continue;
    if (!column.getCanMove(step)) continue;
    best = {
      step,
      left: (isLeft ? bounds.left : bounds.right) - headerRect.left,
    };
  }

  return best;
}
