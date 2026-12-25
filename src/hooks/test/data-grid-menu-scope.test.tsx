import type { ColumnDef } from "@tanstack/react-table";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { DataGrid as BaseDataGrid } from "@/registry/bases/base/components/data-grid/data-grid";
import { DataGridFilterMenu as BaseDataGridFilterMenu } from "@/registry/bases/base/components/data-grid/data-grid-filter-menu";
import { DataGridKeyboardShortcuts as BaseDataGridKeyboardShortcuts } from "@/registry/bases/base/components/data-grid/data-grid-keyboard-shortcuts";
import { DataGridSortMenu as BaseDataGridSortMenu } from "@/registry/bases/base/components/data-grid/data-grid-sort-menu";
import { DataGridViewMenu as BaseDataGridViewMenu } from "@/registry/bases/base/components/data-grid/data-grid-view-menu";
import { useDataGrid as useBaseDataGrid } from "@/registry/bases/base/hooks/use-data-grid";
import { TooltipProvider as BaseTooltipProvider } from "@/registry/bases/base/ui/tooltip";
import { DataGrid as RadixDataGrid } from "@/registry/bases/radix/components/data-grid/data-grid";
import { DataGridFilterMenu as RadixDataGridFilterMenu } from "@/registry/bases/radix/components/data-grid/data-grid-filter-menu";
import { DataGridKeyboardShortcuts as RadixDataGridKeyboardShortcuts } from "@/registry/bases/radix/components/data-grid/data-grid-keyboard-shortcuts";
import { DataGridSortMenu as RadixDataGridSortMenu } from "@/registry/bases/radix/components/data-grid/data-grid-sort-menu";
import { DataGridViewMenu as RadixDataGridViewMenu } from "@/registry/bases/radix/components/data-grid/data-grid-view-menu";
import { useDataGrid as useRadixDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";
import { TooltipProvider as RadixTooltipProvider } from "@/registry/bases/radix/ui/tooltip";
import { DataGrid as UiSdkDataGrid } from "@/registry/bases/ui-sdk/components/data-grid/data-grid";
import { DataGridFilterMenu as UiSdkDataGridFilterMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-filter-menu";
import { DataGridKeyboardShortcuts as UiSdkDataGridKeyboardShortcuts } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-keyboard-shortcuts";
import { DataGridSortMenu as UiSdkDataGridSortMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-sort-menu";
import { DataGridViewMenu as UiSdkDataGridViewMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-view-menu";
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

const columns: ColumnDef<DataGridFeatures, Skater>[] = [
  { id: "name", accessorKey: "name", meta: { label: "Name" } },
  {
    id: "details",
    header: "Details",
    columns: [
      { id: "trick", accessorKey: "trick", meta: { label: "Trick" } },
      {
        id: "place",
        header: "Place",
        columns: [{ id: "city", accessorKey: "city", meta: { label: "City" } }],
      },
    ],
  },
];

const menus = [
  ["Sort", "s"],
  ["Filter", "f"],
] as const;

afterEach(cleanup);

describe.each([
  [
    "radix",
    RadixDataGrid,
    RadixDataGridSortMenu,
    RadixDataGridFilterMenu,
    RadixDataGridViewMenu,
    RadixDataGridKeyboardShortcuts,
    useRadixDataGrid,
    RadixTooltipProvider,
  ],
  [
    "base",
    BaseDataGrid,
    BaseDataGridSortMenu,
    BaseDataGridFilterMenu,
    BaseDataGridViewMenu,
    BaseDataGridKeyboardShortcuts,
    useBaseDataGrid,
    BaseTooltipProvider,
  ],
  [
    "ui-sdk",
    UiSdkDataGrid,
    UiSdkDataGridSortMenu,
    UiSdkDataGridFilterMenu,
    UiSdkDataGridViewMenu,
    UiSdkDataGridKeyboardShortcuts,
    useUiSdkDataGrid,
    React.Fragment,
  ],
])(
  "data grid menus on the page (%s)",
  (
    _base,
    DataGrid,
    DataGridSortMenu,
    DataGridFilterMenu,
    DataGridViewMenu,
    DataGridKeyboardShortcuts,
    useDataGrid,
    TooltipProvider,
  ) => {
    const tables = new Map<
      string,
      ReturnType<typeof useDataGrid<Skater>>["table"]
    >();

    function Grid({ label, disabled }: { label: string; disabled?: boolean }) {
      const [rows, setRows] = React.useState(data);
      const { table, ...props } = useDataGrid<Skater>({
        data: rows,
        onDataChange: setRows,
        columns,
        getRowId: (row) => row.id,
        enableSearch: true,
        enablePaste: true,
      });
      tables.set(label, table);
      return (
        <section aria-label={label}>
          <div role="toolbar">
            <DataGridSortMenu table={table} disabled={disabled} />
            <DataGridFilterMenu table={table} disabled={disabled} />
            <DataGridViewMenu table={table} />
            <DataGridKeyboardShortcuts
              table={table}
              enableRowCreation={label === "Second"}
            />
          </div>
          <DataGrid {...props} table={table} aria-label={`${label} grid`} />
        </section>
      );
    }

    function renderGrids(isFirstDisabled = false) {
      render(
        <TooltipProvider>
          <input aria-label="Page search" />
          <Grid label="First" disabled={isFirstDisabled} />
          <Grid label="Second" />
        </TooltipProvider>,
      );
    }

    describe.each(menus)("%s", (name, key) => {
      it.each(["First", "Second"])(
        "opens only for the %s grid when pressed inside it",
        async (label) => {
          renderGrids();
          await press(screen.getByRole("grid", { name: `${label} grid` }), key);

          expect(getOpenMenus(name)).toEqual([label]);
        },
      );

      it("opens for the grid whose toolbar has focus", async () => {
        renderGrids();
        await press(getButton("Second", name), key);

        expect(getOpenMenus(name)).toEqual(["Second"]);
      });

      it("opens for the first grid from the rest of the page", async () => {
        renderGrids();
        await press(document.body, key);

        expect(getOpenMenus(name)).toEqual(["First"]);
      });

      it("closes from inside the open menu without opening another", async () => {
        renderGrids();
        await press(getButton("Second", name), key);
        await press(screen.getByRole("button", { name: /^add/i }), key);

        expect(getOpenMenus(name)).toEqual([]);
      });

      it("stays closed while disabled", async () => {
        renderGrids(true);
        await press(document.body, key);
        expect(getOpenMenus(name)).toEqual([]);

        await press(screen.getByRole("grid", { name: "First grid" }), key);
        expect(getOpenMenus(name)).toEqual([]);

        await press(screen.getByRole("grid", { name: "Second grid" }), key);
        expect(getOpenMenus(name)).toEqual(["Second"]);
      });

      it("opens for the grid below its toolbar when nothing wraps them", async () => {
        function FlatGrid({ label }: { label: string }) {
          const { table, ...props } = useDataGrid<Skater>({ data, columns });
          return (
            <>
              <section aria-label={label}>
                <DataGridSortMenu table={table} />
                <DataGridFilterMenu table={table} />
              </section>
              <DataGrid {...props} table={table} />
            </>
          );
        }
        render(
          <TooltipProvider>
            <FlatGrid label="First" />
            <FlatGrid label="Second" />
          </TooltipProvider>,
        );
        await press(getButton("Second", name), key);
        expect(getOpenMenus(name)).toEqual(["Second"]);

        await press(screen.getByRole("button", { name: /^add/i }), key);
        expect(getOpenMenus(name)).toEqual([]);
      });

      it("opens for the first grid from a dialog that nothing on the page opened", async () => {
        renderGrids();
        render(<div id="dialog" role="dialog" aria-label="Notice" />);
        await press(screen.getByRole("dialog", { name: "Notice" }), key);

        expect(getOpenMenus(name)).toEqual(["First"]);
      });

      it("opens for a grid in a dialog, not the one behind it", async () => {
        render(
          <TooltipProvider>
            <Grid label="First" />
            <button type="button" aria-controls="dialog">
              Edit
            </button>
            <div id="dialog" role="dialog" aria-label="Edit">
              <Grid label="Second" />
            </div>
          </TooltipProvider>,
        );
        await press(screen.getByRole("grid", { name: "Second grid" }), key);
        expect(getOpenMenus(name)).toEqual(["Second"]);
      });

      it("opens for a table that has no registered grid", async () => {
        function Menu() {
          const { table } = useDataGrid<Skater>({ data, columns });
          const [copy] = React.useState(() => ({
            ...table,
            store: Object.create(table.store),
          }));
          return (
            <section aria-label="Second">
              <DataGridSortMenu table={copy} />
              <DataGridFilterMenu table={copy} />
            </section>
          );
        }
        render(
          <TooltipProvider>
            <Grid label="First" disabled />
            <Menu />
          </TooltipProvider>,
        );
        await press(document.body, key);

        expect(getOpenMenus(name)).toEqual(["Second"]);
      });

      it("opens a menu that has no grid on the page", async () => {
        function Menu() {
          const { table } = useDataGrid<Skater>({ data, columns });
          return (
            <section aria-label="First">
              <DataGridSortMenu table={table} />
              <DataGridFilterMenu table={table} />
            </section>
          );
        }
        render(<Menu />);
        await press(document.body, key);

        expect(getOpenMenus(name)).toEqual(["First"]);
      });

      it("lists the columns inside groups", async () => {
        renderGrids();
        await press(document.body, key);
        for (const label of ["Name", "Trick", "City"]) {
          fireEvent.click(screen.getByRole("button", { name: /^add/i }));
          expect(
            (await screen.findAllByRole("listitem")).at(-1)?.textContent,
          ).toContain(label);
        }
        expect(
          screen.getByRole<HTMLButtonElement>("button", { name: /^add/i })
            .disabled,
        ).toBe(true);
      });
    });

    describe("search", () => {
      it.each(["First", "Second"])(
        "opens only in the %s grid when pressed inside it",
        async (label) => {
          renderGrids();
          await press(
            screen.getByRole("grid", { name: `${label} grid` }),
            "f",
            {
              shiftKey: false,
            },
          );

          expect(getOpenSearches()).toEqual([label]);
        },
      );

      it("opens in the first grid from the rest of the page", async () => {
        renderGrids();
        await press(document.body, "f", { shiftKey: false });

        expect(getOpenSearches()).toEqual(["First"]);
      });

      it("closes from its own field without opening another", async () => {
        renderGrids();
        await press(screen.getByRole("grid", { name: "Second grid" }), "f", {
          shiftKey: false,
        });
        await press(screen.getByRole("textbox", { name: /find/i }), "f", {
          shiftKey: false,
        });

        expect(getOpenSearches()).toEqual([]);
      });
    });

    describe("keyboard shortcuts", () => {
      it.each([
        ["First", false],
        ["Second", true],
      ] as const)(
        "open only for the %s grid when pressed inside it",
        async (label, hasRowCreation) => {
          renderGrids();
          await press(
            screen.getByRole("grid", { name: `${label} grid` }),
            "/",
            {
              shiftKey: false,
            },
          );

          const dialogs = await screen.findAllByRole("dialog");
          expect(dialogs).toHaveLength(1);
          expect(dialogs[0]?.textContent?.includes("Insert row below")).toBe(
            hasRowCreation,
          );
        },
      );
    });

    describe("keyboard shortcuts list", () => {
      async function openList() {
        renderGrids();
        await press(screen.getByRole("grid", { name: "Second grid" }), "/", {
          shiftKey: false,
        });
        return screen.findByRole("dialog");
      }

      it("stays the only one open when its shortcut is pressed inside it", async () => {
        const list = await openList();
        await press(list, "/", { shiftKey: false });

        expect(screen.getAllByRole("dialog")).toHaveLength(1);
      });

      it("opens search in its own grid", async () => {
        const list = await openList();
        await press(list, "f", { shiftKey: false });

        expect(tables.get("First")?.getSearchOpen()).toBe(false);
        expect(tables.get("Second")?.getSearchOpen()).toBe(true);
      });
    });

    describe("a grid that isn't shown", () => {
      function renderWithHiddenGrid() {
        render(
          <TooltipProvider>
            <div style={{ display: "none" }}>
              <Grid label="First" />
            </div>
            <Grid label="Second" />
          </TooltipProvider>,
        );
      }

      it("leaves search to the grid that is", async () => {
        renderWithHiddenGrid();
        await press(document.body, "f", { shiftKey: false });

        expect(tables.get("First")?.getSearchOpen()).toBe(false);
        expect(tables.get("Second")?.getSearchOpen()).toBe(true);
      });

      it("takes no shortcut through its own toolbar", async () => {
        render(
          <TooltipProvider>
            <div>
              <button type="button">Outside</button>
              <div style={{ display: "none" }}>
                <Grid label="First" />
              </div>
            </div>
            <Grid label="Second" />
          </TooltipProvider>,
        );
        await press(screen.getByRole("button", { name: "Outside" }), "f", {
          shiftKey: false,
        });

        expect(tables.get("First")?.getSearchOpen()).toBe(false);
      });

      it("still finds the grid in a browser that can't say what is shown", async () => {
        const { checkVisibility } = Element.prototype;
        Reflect.deleteProperty(Element.prototype, "checkVisibility");
        try {
          renderGrids();
          await press(document.body, "f", { shiftKey: false });
        } finally {
          Element.prototype.checkVisibility = checkVisibility;
        }

        expect(tables.get("First")?.getSearchOpen()).toBe(true);
        expect(tables.get("Second")?.getSearchOpen()).toBe(false);
      });

      it("leaves undo to the grid that is", async () => {
        renderWithHiddenGrid();
        for (const table of tables.values()) {
          act(() => table.updateCells({ rowId: "1", values: { name: "Mia" } }));
        }
        await press(document.body, "z", { shiftKey: false });

        expect(tables.get("First")?.getCanUndo()).toBe(true);
        expect(tables.get("Second")?.getCanUndo()).toBe(false);
      });
    });

    describe("undo", () => {
      it("undoes only in the grid whose toolbar has focus", async () => {
        renderGrids();
        for (const table of tables.values()) {
          act(() => table.updateCells({ rowId: "1", values: { name: "Mia" } }));
        }

        await press(getButton("Second", "Sort"), "z", { shiftKey: false });

        expect(tables.get("First")?.getCanUndo()).toBe(true);
        expect(tables.get("Second")?.getCanUndo()).toBe(false);
      });
    });

    describe.each(menus)("%s from outside the grid", (name, key) => {
      it("opens for the grid above its toolbar when nothing wraps them", async () => {
        function FlatGrid({ label }: { label: string }) {
          const { table, ...props } = useDataGrid<Skater>({ data, columns });
          return (
            <>
              <DataGrid {...props} table={table} />
              <section aria-label={label}>
                <DataGridSortMenu table={table} />
                <DataGridFilterMenu table={table} />
                <button type="button">Export</button>
              </section>
            </>
          );
        }
        render(
          <TooltipProvider>
            <FlatGrid label="First" />
            <FlatGrid label="Second" />
          </TooltipProvider>,
        );
        await press(within(getSection("First")).getByText("Export"), key);

        expect(getOpenMenus(name)).toEqual(["First"]);
      });

      it("opens only its own menu from a toolbar whose grid isn't on the page", async () => {
        function Menu() {
          const { table } = useDataGrid<Skater>({ data, columns });
          return (
            <section aria-label="First">
              <DataGridSortMenu table={table} />
              <DataGridFilterMenu table={table} />
            </section>
          );
        }
        render(
          <TooltipProvider>
            <Menu />
            <Grid label="Second" />
          </TooltipProvider>,
        );
        await press(getButton("First", name), key);

        expect(getOpenMenus(name)).toEqual(["First"]);
      });

      it("opens for the first grid from popovers that open each other", async () => {
        renderGrids();
        render(
          <>
            <div id="tricks" role="dialog" aria-label="Tricks">
              <button type="button" aria-controls="spots">
                Spots
              </button>
            </div>
            <div id="spots" role="dialog" aria-label="Spots">
              <button type="button" aria-controls="tricks">
                Tricks
              </button>
            </div>
          </>,
        );
        await press(screen.getByRole("dialog", { name: "Tricks" }), key);

        expect(getOpenMenus(name)).toEqual(["First"]);
      });

      it("opens for the grid whose paste dialog has focus", async () => {
        renderGrids();
        act(() => {
          tables.get("Second")?.setPasteDialog({
            open: true,
            rowsNeeded: 2,
            clipboardText: "Kickflip",
          });
        });
        await press(await screen.findByRole("dialog"), key);

        expect(getOpenMenus(name)).toEqual(["Second"]);
      });

      it("opens for the grid whose shortcut list has focus", async () => {
        renderGrids();
        await press(screen.getByRole("grid", { name: "Second grid" }), "/", {
          shiftKey: false,
        });
        await press(await screen.findByRole("dialog"), key);

        expect(getOpenMenus(name)).toEqual(["Second"]);
      });

      it("opens for the grid whose context menu has focus", async () => {
        renderGrids();
        act(() => tables.get("Second")?.openContextMenu({ x: 0, y: 0 }));
        await press(await screen.findByRole("menu"), key);

        expect(getOpenMenus(name)).toEqual(["Second"]);
      });
    });

    it("lists the columns inside groups in the view menu", async () => {
      renderGrids();
      fireEvent.click(
        within(getSection("First")).getByRole("combobox", {
          name: "Toggle columns",
        }),
      );

      const options = await screen.findAllByRole("option");
      expect(options.map((option) => option.textContent)).toEqual([
        "Name",
        "Trick",
        "City",
      ]);
    });
  },
);

function getSection(label: string) {
  const section = document.querySelector<HTMLElement>(
    `section[aria-label="${label}"]`,
  );
  if (!section) throw new Error(`Missing section ${label}`);
  return section;
}

function getButton(label: string, name: string) {
  const button = Array.from(getSection(label).querySelectorAll("button")).find(
    (item) => item.textContent?.startsWith(name),
  );
  if (!button) throw new Error(`Missing ${name} button`);
  return button;
}

function getOpenMenus(name: string) {
  return screen
    .getAllByRole("region")
    .map((section) => section.getAttribute("aria-label") ?? "")
    .filter(
      (label) =>
        getButton(label, name).getAttribute("aria-expanded") === "true",
    );
}

function getOpenSearches() {
  return screen
    .queryAllByRole("search")
    .map((search) => search.closest("section")?.getAttribute("aria-label"));
}

async function press(
  target: Element,
  key: string,
  init: KeyboardEventInit = {},
) {
  await act(async () => {
    fireEvent.keyDown(target, { key, ctrlKey: true, shiftKey: true, ...init });
  });
}
