import type { ColumnDef } from "@tanstack/react-table";

import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { useDataGrid as useBaseDataGrid } from "@/registry/bases/base/hooks/use-data-grid";
import { useDataGrid as useRadixDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";
import { useDataGrid as useUiSdkDataGrid } from "@/registry/bases/ui-sdk/hooks/use-data-grid";

vi.mock("@/registry/bases/radix/ui/direction", () => ({
  useDirection: () => "ltr",
}));
vi.mock("@/registry/bases/base/ui/direction", () => ({
  useDirection: () => "ltr",
}));
vi.mock("@/registry/bases/ui-sdk/ui/direction", () => ({
  useDirection: () => "ltr",
}));

interface Spot {
  id: string;
  name: string;
}

const spots: Spot[] = [{ id: "1", name: "Love Park" }];

const columns: ColumnDef<DataGridFeatures, Spot>[] = [
  { id: "name", accessorKey: "name", meta: { variant: "text" } },
];

const bases = [
  ["radix", useRadixDataGrid],
  ["base", useBaseDataGrid],
  ["ui-sdk", useUiSdkDataGrid],
] as const;

describe.each(bases)("DataGrid scroll axis (%s)", (_, useDataGrid) => {
  function renderGrid() {
    function Harness() {
      const { dataGridRef } = useDataGrid({
        data: spots,
        columns,
        getRowId: (row) => row.id,
      });
      return <div ref={dataGridRef} data-slot="data-grid" />;
    }

    const { container } = render(<Harness />);
    const grid = container.querySelector<HTMLElement>("[data-slot=data-grid]");
    if (!grid) throw new Error("Grid did not render");
    return grid;
  }

  function swipe(grid: HTMLElement, deltaX: number, deltaY: number) {
    for (let index = 0; index < 10; index++) {
      grid.dispatchEvent(new WheelEvent("wheel", { deltaX, deltaY }));
      grid.scrollLeft += deltaX;
      grid.scrollTop += deltaY;
      grid.dispatchEvent(new Event("scroll"));
    }
  }

  it("keeps a mostly horizontal swipe on the same rows", () => {
    const grid = renderGrid();
    swipe(grid, 24, 5);
    expect(grid.scrollLeft).toBe(240);
    expect(grid.scrollTop).toBe(0);
  });

  it("keeps a mostly vertical swipe in the same columns", () => {
    const grid = renderGrid();
    swipe(grid, 5, 24);
    expect(grid.scrollLeft).toBe(0);
    expect(grid.scrollTop).toBe(240);
  });

  it("scrolls both ways on a diagonal swipe", () => {
    const grid = renderGrid();
    swipe(grid, 16, 12);
    expect(grid.scrollLeft).toBe(160);
    expect(grid.scrollTop).toBe(120);
  });
});
