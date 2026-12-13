import type { ColumnDef } from "@tanstack/react-table";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import * as fc from "fast-check";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { DataGridFilterMenu as BaseDataGridFilterMenu } from "@/registry/bases/base/components/data-grid/data-grid-filter-menu";
import { DataGridSortMenu as BaseDataGridSortMenu } from "@/registry/bases/base/components/data-grid/data-grid-sort-menu";
import { DataGridViewMenu as BaseDataGridViewMenu } from "@/registry/bases/base/components/data-grid/data-grid-view-menu";
import { useDataGrid as useBaseDataGrid } from "@/registry/bases/base/hooks/use-data-grid";
import { DataGrid } from "@/registry/bases/radix/components/data-grid/data-grid";
import { DataGridFilterMenu as RadixDataGridFilterMenu } from "@/registry/bases/radix/components/data-grid/data-grid-filter-menu";
import { DataGridSortMenu as RadixDataGridSortMenu } from "@/registry/bases/radix/components/data-grid/data-grid-sort-menu";
import { DataGridViewMenu as RadixDataGridViewMenu } from "@/registry/bases/radix/components/data-grid/data-grid-view-menu";
import {
  useDataGrid,
  type UseDataGridProps,
} from "@/registry/bases/radix/hooks/use-data-grid";
import { TooltipProvider } from "@/registry/bases/radix/ui/tooltip";
import { DataGridFilterMenu as UiSdkDataGridFilterMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-filter-menu";
import { DataGridSortMenu as UiSdkDataGridSortMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-sort-menu";
import { DataGridViewMenu as UiSdkDataGridViewMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-view-menu";
import { useDataGrid as useUiSdkDataGrid } from "@/registry/bases/ui-sdk/hooks/use-data-grid";

const { engine } = vi.hoisted(() => ({ engine: { gecko: false } }));

vi.mock("@base-ui/utils/platform", async (importOriginal) => {
  const { platform } =
    await importOriginal<typeof import("@base-ui/utils/platform")>();
  return { platform: { ...platform, engine } };
});

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));
vi.mock("@/registry/bases/radix/ui/direction", () => ({
  useDirection: () => "ltr",
}));
vi.mock("@/registry/bases/ui-sdk/ui/direction", () => ({
  useDirection: () => "ltr",
}));

interface Skater {
  id: string;
  name: string;
  stance: string;
}

const LONG_LABEL =
  "Durchschnittliche Höchstgeschwindigkeit der Skaterinnen und Skater";

const data: Skater[] = [
  { id: "1", name: "Tony Hawk", stance: "goofy" },
  { id: "2", name: "Rodney Mullen", stance: "regular" },
  { id: "3", name: "Nyjah Huston", stance: "regular" },
];

const columns: ColumnDef<DataGridFeatures, Skater>[] = [
  {
    id: "name",
    accessorKey: "name",
    header: "Name",
    meta: { label: "Name", variant: "text" },
  },
  {
    id: "stance",
    accessorKey: "stance",
    header: LONG_LABEL,
    meta: { label: LONG_LABEL, variant: "text" },
  },
];

describe("DataGrid shell regressions", () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 2400,
      bottom: 600,
      width: 2400,
      height: 600,
      toJSON: () => ({}),
    });
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(2400);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("caps the grid at its height instead of stretching short grids to it", () => {
    fc.assert(
      fc.property(fc.integer({ min: 100, max: 1200 }), (height) => {
        cleanup();
        renderGrid({}, { height });
        const grid = screen.getByRole("grid");

        expect(grid.style.maxHeight).toBe(`${height}px`);
        expect(grid.style.height).toBe("");
      }),
      { numRuns: 10 },
    );
  });

  it("positions rows with top instead of a transform in Firefox when columns are pinned", () => {
    engine.gecko = true;
    onTestFinished(() => {
      engine.gecko = false;
    });

    fc.assert(
      fc.property(fc.boolean(), (isPinned) => {
        cleanup();
        renderGrid({
          initialState: {
            columnPinning: { start: isPinned ? ["name"] : [], end: [] },
          },
        });

        for (const row of getBodyRows()) {
          expect(row.style.transform !== "").toBe(!isPinned);
          expect(row.style.top !== "").toBe(isPinned);
        }
      }),
      { numRuns: 4 },
    );
  });

  it("searches for text composed with an input method once composition ends", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ unit: "grapheme", minLength: 1, maxLength: 6 }),
        async (text) => {
          cleanup();
          const { table } = renderGrid({ enableSearch: true });
          await act(async () => {
            table.openSearch();
          });
          const input = screen.getByRole("textbox", { name: "Find in table" });

          fireEvent.compositionStart(input);
          fireEvent.change(input, { target: { value: text } });
          fireEvent.compositionEnd(input);
          await act(() => new Promise((resolve) => setTimeout(resolve, 200)));

          expect(table.getSearchQuery()).toBe(text);
        },
      ),
      { numRuns: 10 },
    );
  });

  it("reads the search match count as one text node", async () => {
    const { table } = renderGrid({ enableSearch: true });
    await act(async () => {
      table.openSearch();
    });

    for (const query of ["Tony", "o", "regular", "zzz"]) {
      act(() => table.setSearchQuery(query));
      const status = screen.getByRole("status");
      const textNodes = getTextNodes(status);

      expect(textNodes).toHaveLength(1);
      expect(textNodes[0]?.textContent).toBe(status.textContent);
    }
  });
});

const menuBases = [
  [
    "radix",
    RadixDataGridFilterMenu,
    RadixDataGridSortMenu,
    RadixDataGridViewMenu,
    useDataGrid,
  ],
  [
    "base",
    BaseDataGridFilterMenu,
    BaseDataGridSortMenu,
    BaseDataGridViewMenu,
    useBaseDataGrid,
  ],
  [
    "ui-sdk",
    UiSdkDataGridFilterMenu,
    UiSdkDataGridSortMenu,
    UiSdkDataGridViewMenu,
    useUiSdkDataGrid,
  ],
] as const;

describe.each(menuBases)(
  "data grid menus with long labels (%s)",
  (_, DataGridFilterMenu, DataGridSortMenu, DataGridViewMenu, useMenuGrid) => {
    it.each(["filter", "sort"] as const)(
      "keeps the full column label of the %s field reachable when it truncates",
      (menu) => {
        function Grid() {
          const { table } = useMenuGrid({
            data,
            columns,
            initialState: {
              sorting: [{ id: "stance", desc: false }],
              columnFilters: [
                {
                  id: "stance",
                  value: { operator: "contains", value: "reg" },
                },
              ],
            },
          });

          return menu === "sort" ? (
            <DataGridSortMenu table={table} />
          ) : (
            <DataGridFilterMenu table={table} />
          );
        }

        render(<Grid />);
        fireEvent.click(
          screen.getByRole("button", { name: new RegExp(menu, "i") }),
        );

        const label = [...document.querySelectorAll("bdi")].find(
          (element) => element.textContent === LONG_LABEL,
        );
        expect(label?.closest(`[title="${LONG_LABEL}"]`)).not.toBeNull();
      },
    );

    it("shows the view menu at every width", () => {
      function Grid() {
        const { table } = useMenuGrid({ data, columns });
        return <DataGridViewMenu table={table} />;
      }

      render(<Grid />);

      const trigger = screen.getByRole("combobox", { name: "Toggle columns" });
      expect(trigger.className.split(" ")).not.toContain("hidden");
    });
  },
);

function renderGrid(
  options: Partial<
    Pick<UseDataGridProps<Skater>, "enableSearch" | "initialState">
  > = {},
  gridProps: { height?: number } = {},
) {
  const gridRef: { current?: ReturnType<typeof useDataGrid<Skater>> } = {};

  function Harness() {
    const dataGrid = useDataGrid({
      data,
      columns,
      getRowId: (row) => row.id,
      ...options,
    });
    gridRef.current = dataGrid;
    return <DataGrid {...dataGrid} {...gridProps} />;
  }

  const view = render(<Harness />, { wrapper: TooltipProvider });
  const table = gridRef.current?.table;
  if (!table) throw new Error("Grid did not render");
  return { ...view, table };
}

function getBodyRows() {
  const rows = [
    ...document.querySelectorAll<HTMLElement>('[data-slot="data-grid-row"]'),
  ];
  if (rows.length === 0) throw new Error("No body rows");
  return rows;
}

function getTextNodes(element: Element) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes: Node[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  return nodes;
}
