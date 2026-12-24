import { flushSync } from "react-dom";

const HEADER_CELL_SELECTOR = 'th, [role="columnheader"]';
const HEADER_BUTTON_SELECTOR =
  'button:not(:disabled, [role="checkbox"], [aria-hidden="true"])';
const CONTAINER_SELECTOR =
  '[data-slot="data-table-frame"], [data-slot="data-grid"]';
const MIN_VISIBLE_WIDTH = 40;

interface HideableColumn {
  toggleVisibility: (isVisible: boolean) => void;
}

export function hideColumn(
  column: HideableColumn,
  headerContent: HTMLElement | null,
) {
  const cell = headerContent?.closest<HTMLElement>(HEADER_CELL_SELECTOR);
  const cells = Array.from(
    cell?.parentElement?.querySelectorAll<HTMLElement>(HEADER_CELL_SELECTOR) ??
      [],
  );
  const container = cell?.closest<HTMLElement>(CONTAINER_SELECTOR);

  // The header has to be gone before the menu's own focus return looks for it.
  flushSync(() => column.toggleVisibility(false));
  if (!cell || cell.isConnected) return;

  const index = cells.indexOf(cell);
  const previousCells = cells.slice(0, index);
  previousCells.reverse();
  const nearestCells = [...cells.slice(index + 1), ...previousCells].filter(
    (item) => item.isConnected && getHeaderButton(item),
  );
  const pinnedCells = cells.filter(
    (item) => item.isConnected && getIsPinned(item),
  );
  const nextCell =
    nearestCells.find((item) => getIsInView(item, pinnedCells, container)) ??
    nearestCells[0];
  if (!nextCell) {
    container?.focus();
    return;
  }

  // React Aria only records a focused header when its cell gets focus, and
  // moves focus to a row once the recorded header is gone.
  if (nextCell.matches("th")) nextCell.focus();
  getHeaderButton(nextCell)?.focus();
}

function getHeaderButton(cell: HTMLElement) {
  return cell.querySelector<HTMLElement>(HEADER_BUTTON_SELECTOR);
}

function getIsPinned(cell: HTMLElement) {
  return getComputedStyle(cell).position === "sticky";
}

function getIsInView(
  cell: HTMLElement,
  pinnedCells: HTMLElement[],
  container: HTMLElement | null | undefined,
) {
  if (!container || pinnedCells.includes(cell)) return true;

  const rect = cell.getBoundingClientRect();
  const view = container.getBoundingClientRect();
  const viewCenter = view.left + view.width / 2;
  let left = Math.max(rect.left, view.left);
  let right = Math.min(rect.right, view.right);
  for (const pinnedCell of pinnedCells) {
    const pinnedRect = pinnedCell.getBoundingClientRect();
    if (pinnedRect.left + pinnedRect.width / 2 < viewCenter) {
      left = Math.max(left, pinnedRect.right);
    } else {
      right = Math.min(right, pinnedRect.left);
    }
  }

  return right - left >= Math.min(rect.width, MIN_VISIBLE_WIDTH);
}
