// @vitest-environment node
import type { ColumnDef } from "@tanstack/react-table";

import * as React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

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

function Grid({ height }: { height: number }) {
  const dataGrid = useDataGrid({
    data,
    columns,
    getRowId: (row) => row.id,
  });
  return (
    <TooltipProvider>
      <DataGrid {...dataGrid} height={height} />
    </TooltipProvider>
  );
}

describe("DataGrid server render", () => {
  it("renders the first page of rows, badges included", () => {
    const html = renderToString(<Grid height={600} />);
    const bodyRows = html.match(/role="row"[^>]* data-index=/g) ?? [];

    expect(bodyRows.length).toBeGreaterThanOrEqual(Math.ceil(600 / 36));
    expect(html).toContain("Skater 0");
    expect(html.match(/>grind</g)?.length).toBeGreaterThan(0);
  });
});
