import type { ColumnDef } from "@tanstack/react-table";

import { act } from "@testing-library/react";
import * as React from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { clearBadgeWidthCache } from "@/hooks/use-badge-overflow";
import { DataGrid } from "@/registry/bases/radix/components/data-grid/data-grid";
import { useDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";
import { TooltipProvider } from "@/registry/bases/radix/ui/tooltip";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/registry/bases/radix/ui/direction", () => ({
  useDirection: () => "ltr",
}));

describe("DataGrid hydration", () => {
  let root: Root | undefined;

  afterEach(() => {
    act(() => root?.unmount());
    root = undefined;
    document.body.innerHTML = "";
    clearBadgeWidthCache();
    vi.restoreAllMocks();
  });

  it("hydrates server-rendered rows without a mismatch when badge widths differ in the browser", async () => {
    const html = renderToString(<Grid />);
    clearBadgeWidthCache();

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      font: "",
      measureText: (text: string) => ({ width: text.length * 2 }),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ width: 800, height: 600 }),
    );
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(800);

    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    const serverRowCount = container.querySelectorAll(
      '[role="row"][data-index]',
    ).length;

    const onRecoverableError = vi.fn();
    await act(async () => {
      root = hydrateRoot(container, <Grid />, { onRecoverableError });
    });

    expect(serverRowCount).toBeGreaterThanOrEqual(Math.ceil(600 / 36));
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(container.textContent).toContain("+");
  });

  it("hydrates server-rendered rows without a mismatch when the browser's root font is larger", async () => {
    const html = renderToString(<Grid />);

    vi.spyOn(window, "getComputedStyle").mockReturnValue({
      fontSize: "20px",
    } as CSSStyleDeclaration);
    window.dispatchEvent(new Event("resize"));
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ width: 800, height: 600 }),
    );
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(800);

    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);

    const onRecoverableError = vi.fn();
    await act(async () => {
      root = hydrateRoot(container, <Grid />, { onRecoverableError });
    });

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(
      container.querySelector<HTMLElement>('[role="row"][data-index]')?.style
        .height,
    ).toBe("45px");
    window.dispatchEvent(new Event("resize"));
  });
});

interface Skater {
  id: string;
  name: string;
  tricks: string[];
}

const tricks = ["kickflip", "heelflip", "ollie", "nollie", "manual", "grind"];

const data: Skater[] = Array.from({ length: 100 }, (_, index) => ({
  id: String(index),
  name: `Skater ${index}`,
  tricks,
}));

const columns: ColumnDef<DataGridFeatures, Skater>[] = [
  { id: "name", accessorKey: "name", header: "Name" },
  {
    id: "tricks",
    accessorKey: "tricks",
    header: "Tricks",
    size: 160,
    meta: {
      label: "Tricks",
      variant: "multi-select",
      options: tricks.map((trick) => ({ label: trick, value: trick })),
    },
  },
];

function Grid() {
  const dataGrid = useDataGrid({
    data,
    columns,
    getRowId: (row) => row.id,
  });
  return (
    <TooltipProvider>
      <DataGrid {...dataGrid} height={600} />
    </TooltipProvider>
  );
}
