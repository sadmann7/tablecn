import { flushSync } from "react-dom";

const HEADER_CELL_SELECTOR = 'th, [role="columnheader"]';
const HEADER_BUTTON_SELECTOR =
  'button:not(:disabled, [role="checkbox"], [aria-hidden="true"])';
const FALLBACK_SELECTOR =
  '[data-slot="data-table-frame"], [data-slot="data-grid"]';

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
  const fallback = cell?.closest<HTMLElement>(FALLBACK_SELECTOR);
  const hiddenRect = cell?.getBoundingClientRect();
  const isRtl = cell ? getComputedStyle(cell).direction === "rtl" : false;

  // The header has to be gone before the menu's own focus return looks for it.
  flushSync(() => column.toggleVisibility(false));
  if (!cell || !hiddenRect || cell.isConnected) return;

  const index = cells.indexOf(cell);
  const previousCells = cells.slice(0, index);
  previousCells.reverse();
  const nearestCells = [...cells.slice(index + 1), ...previousCells].filter(
    (item) => item.isConnected && getHeaderButton(item),
  );
  // Next to a pinned column, the nearest headers can be scrolled out of view.
  const inViewCell = nearestCells.find((item) => {
    const rect = item.getBoundingClientRect();
    const isAfter = cells.indexOf(item) > index;
    return isAfter !== isRtl
      ? rect.right > hiddenRect.left
      : rect.left < hiddenRect.right;
  });
  const nextCell = inViewCell ?? nearestCells[0];
  if (!nextCell) {
    fallback?.focus();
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
