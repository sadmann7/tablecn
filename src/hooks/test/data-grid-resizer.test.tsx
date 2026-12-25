import type { ColumnDef } from "@tanstack/react-table";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { DataGrid as BaseDataGrid } from "@/registry/bases/base/components/data-grid/data-grid";
import { useDataGrid as useBaseDataGrid } from "@/registry/bases/base/hooks/use-data-grid";
import { TooltipProvider as BaseTooltipProvider } from "@/registry/bases/base/ui/tooltip";
import { DataGrid as RadixDataGrid } from "@/registry/bases/radix/components/data-grid/data-grid";
import { useDataGrid as useRadixDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";
import { TooltipProvider as RadixTooltipProvider } from "@/registry/bases/radix/ui/tooltip";
import { DataGrid as UiSdkDataGrid } from "@/registry/bases/ui-sdk/components/data-grid/data-grid";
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

interface Skater {
  id: string;
  name: string;
  trick: string;
  city: string;
}

const data: Skater[] = [
  { id: "1", name: "Tony", trick: "Ollie", city: "San Diego" },
];

afterEach(cleanup);

describe.each([
  ["radix", RadixDataGrid, useRadixDataGrid, RadixTooltipProvider],
  ["base", BaseDataGrid, useBaseDataGrid, BaseTooltipProvider],
  ["ui-sdk", UiSdkDataGrid, useUiSdkDataGrid, React.Fragment],
])("column resizer (%s)", (_base, DataGrid, useDataGrid, TooltipProvider) => {
  function renderGrid() {
    const ref: { table?: ReturnType<typeof useDataGrid<Skater>>["table"] } = {};
    function Grid({ maxSize }: { maxSize: number }) {
      const columns = React.useMemo(() => getColumns(maxSize), [maxSize]);
      const { table, ...props } = useDataGrid<Skater>({
        data,
        columns,
        getRowId: (row) => row.id,
      });
      React.useEffect(() => {
        ref.table = table;
      }, [table]);
      return <DataGrid {...props} table={table} />;
    }
    const view = render(<Grid maxSize={220} />, { wrapper: TooltipProvider });
    return {
      getTable: () => {
        if (!ref.table) throw new Error("The grid didn't render");
        return ref.table;
      },
      setMaxSize: (maxSize: number) =>
        view.rerender(<Grid maxSize={maxSize} />),
    };
  }

  it("reports the new width after each keyboard resize", () => {
    renderGrid();
    expect(getWidth("Name")).toBe("200");

    pressInHeader("Name", "ArrowRight");
    expect(getWidth("Name")).toBe("210");
    pressInHeader("Name", "ArrowRight");
    pressInHeader("Name", "ArrowRight");
    expect(getWidth("Name")).toBe("220");
    pressInHeader("Name", "ArrowLeft");
    expect(getWidth("Name")).toBe("210");
    expect(getWidth("Trick")).toBe("150");
  });

  it("reports widths set and reset from the API", () => {
    const grid = renderGrid();

    act(() => grid.getTable().setColumnSizing({ trick: 320 }));
    expect(getWidth("Trick")).toBe("320");
    act(() => grid.getTable().resetColumnSizing(true));
    expect(getWidth("Trick")).toBe("150");
  });

  it("reports a group's width as the sum of its columns", () => {
    const grid = renderGrid();
    expect(getWidth("Details")).toBe("250");
    expect(getResizer("Details").getAttribute("aria-valuemin")).toBe("120");
    expect(getResizer("Details").getAttribute("aria-valuemax")).toBe("600");

    act(() => grid.getTable().setColumnSizing({ trick: 320 }));
    expect(getWidth("Details")).toBe("420");
  });

  it("resizes a group's columns from the keyboard", () => {
    renderGrid();

    pressInHeader("Details", "ArrowRight");
    expect(getWidth("Details")).toBe("260");
    expect(getWidth("Trick")).toBe("156");
    expect(getWidth("City")).toBe("104");

    pressInHeader("Details", "ArrowLeft");
    pressInHeader("Details", "ArrowLeft");
    expect(getWidth("Details")).toBe("240");
    expect(getWidth("Trick")).toBe("144");
    expect(getWidth("City")).toBe("96");
    expect(getWidth("Name")).toBe("200");
  });

  it("stops a group at its columns' width limits", () => {
    const grid = renderGrid();
    act(() => grid.getTable().setColumnSizing({ trick: 395, city: 198 }));

    pressInHeader("Details", "ArrowRight");

    expect(getWidth("Trick")).toBe("400");
    expect(getWidth("City")).toBe("200");
    expect(getWidth("Details")).toBe("600");
  });

  it("resizes only the focused part of a group split by pinning", () => {
    const grid = renderGrid();
    act(() => grid.getTable().getColumn("city")?.pin("start"));
    const [cityPart, trickPart] = screen.getAllByRole("separator", {
      name: "Resize Details column",
    });
    const trigger = trickPart
      ?.closest("[role=columnheader]")
      ?.querySelector("button");
    if (!trigger) throw new Error("Missing the unpinned Details header");

    act(() => trigger.focus());
    fireEvent.keyDown(trigger, { key: "ArrowRight", altKey: true });

    expect(trickPart?.getAttribute("aria-valuenow")).toBe("160");
    expect(cityPart?.getAttribute("aria-valuenow")).toBe("100");
    expect(getWidth("Trick")).toBe("160");
    expect(getWidth("City")).toBe("100");
  });

  it("reports a changed width limit", () => {
    const grid = renderGrid();
    expect(getResizer("Name").getAttribute("aria-valuemax")).toBe("220");

    grid.setMaxSize(300);

    expect(getResizer("Name").getAttribute("aria-valuemax")).toBe("300");
  });
});

function getColumns(maxSize: number): ColumnDef<DataGridFeatures, Skater>[] {
  return [
    { id: "name", accessorKey: "name", header: "Name", size: 200, maxSize },
    {
      id: "details",
      header: "Details",
      columns: [
        {
          id: "trick",
          accessorKey: "trick",
          header: "Trick",
          size: 150,
          maxSize: 400,
        },
        {
          id: "city",
          accessorKey: "city",
          header: "City",
          size: 100,
          maxSize: 200,
        },
      ],
    },
  ];
}

function getResizer(label: string) {
  return screen.getByRole("separator", { name: `Resize ${label} column` });
}

function getWidth(label: string) {
  return getResizer(label).getAttribute("aria-valuenow");
}

function pressInHeader(label: string, key: string) {
  const trigger = getResizer(label)
    .closest("[role=columnheader]")
    ?.querySelector("button");
  if (!trigger) throw new Error(`Missing ${label} header`);
  act(() => trigger.focus());
  fireEvent.keyDown(trigger, { key, altKey: true });
}
