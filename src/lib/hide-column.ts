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
  const cell = headerContent?.closest(HEADER_CELL_SELECTOR);
  const cells = Array.from(
    cell?.parentElement?.querySelectorAll<HTMLElement>(HEADER_CELL_SELECTOR) ??
      [],
  );
  const fallback = cell?.closest<HTMLElement>(FALLBACK_SELECTOR);
  const index = cells.findIndex((item) => item === cell);

  // The header has to be gone before the menu's own focus return looks for it.
  flushSync(() => column.toggleVisibility(false));
  if (!cell || cell.isConnected) return;

  const nearestCells = [
    ...cells.slice(index + 1),
    ...cells.slice(0, index).reverse(),
  ];
  for (const nearestCell of nearestCells) {
    const button = nearestCell.querySelector<HTMLElement>(
      HEADER_BUTTON_SELECTOR,
    );
    if (!button?.isConnected) continue;
    // React Aria only records a focused header when its cell gets focus, and
    // moves focus to a row once the recorded header is gone.
    nearestCell.focus();
    button.focus();
    return;
  }
  fallback?.focus();
}
