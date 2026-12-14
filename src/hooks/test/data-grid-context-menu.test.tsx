import type { ColumnDef } from "@tanstack/react-table";

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { DataGrid as BaseDataGrid } from "@/registry/bases/base/components/data-grid/data-grid";
import { DataGridKeyboardShortcuts as BaseDataGridKeyboardShortcuts } from "@/registry/bases/base/components/data-grid/data-grid-keyboard-shortcuts";
import { useDataGrid as useBaseDataGrid } from "@/registry/bases/base/hooks/use-data-grid";
import { DropdownMenuItem as BaseDropdownMenuItem } from "@/registry/bases/base/ui/dropdown-menu";
import { DataGrid as RadixDataGrid } from "@/registry/bases/radix/components/data-grid/data-grid";
import { DataGridKeyboardShortcuts as RadixDataGridKeyboardShortcuts } from "@/registry/bases/radix/components/data-grid/data-grid-keyboard-shortcuts";
import { useDataGrid as useRadixDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";
import { DropdownMenuItem as RadixDropdownMenuItem } from "@/registry/bases/radix/ui/dropdown-menu";
import { DataGrid as UiSdkDataGrid } from "@/registry/bases/ui-sdk/components/data-grid/data-grid";
import { DataGridKeyboardShortcuts as UiSdkDataGridKeyboardShortcuts } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-keyboard-shortcuts";
import { useDataGrid as useUiSdkDataGrid } from "@/registry/bases/ui-sdk/hooks/use-data-grid";
import { DropdownMenuItem as UiSdkDropdownMenuItem } from "@/registry/bases/ui-sdk/ui/dropdown-menu";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

interface Skater {
  id: string;
  name: string;
  trick: string;
}

type GridProps = Partial<React.ComponentProps<typeof RadixDataGrid<Skater>>>;
type GridOptions = Partial<Parameters<typeof useRadixDataGrid<Skater>>[0]>;

const bases = [
  [
    "radix",
    RadixDataGrid,
    RadixDataGridKeyboardShortcuts,
    useRadixDataGrid,
    RadixDropdownMenuItem,
  ],
  [
    "base",
    BaseDataGrid,
    BaseDataGridKeyboardShortcuts,
    useBaseDataGrid,
    BaseDropdownMenuItem,
  ],
  [
    "ui-sdk",
    UiSdkDataGrid,
    UiSdkDataGridKeyboardShortcuts,
    useUiSdkDataGrid,
    UiSdkDropdownMenuItem,
  ],
] as const;

const data: Skater[] = [
  { id: "1", name: "Tony Hawk", trick: "900" },
  { id: "2", name: "Rodney Mullen", trick: "Kickflip" },
  { id: "3", name: "Elissa Steamer", trick: "Nosegrind" },
];
const columns: ColumnDef<DataGridFeatures, Skater>[] = [
  { id: "name", accessorKey: "name", header: "Name" },
  { id: "trick", accessorKey: "trick", header: "Trick" },
];

const writeText = vi.fn();
const readText = vi.fn();

describe.each(bases)(
  "data grid context menu (%s)",
  (_, DataGrid, DataGridKeyboardShortcuts, useDataGrid, DropdownMenuItem) => {
    beforeEach(() => {
      vi.stubGlobal("navigator", {
        userAgent: "Linux",
        platform: "Linux",
        clipboard: { writeText, readText },
      });
      for (const property of ["clientHeight", "offsetHeight", "offsetWidth"]) {
        vi.spyOn(
          HTMLElement.prototype,
          property as "offsetWidth",
          "get",
        ).mockReturnValue(600);
      }
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
      writeText.mockReset();
      readText.mockReset();
    });

    function renderGrid(options: GridOptions = {}, gridProps: GridProps = {}) {
      const gridRef: {
        table?: ReturnType<typeof useDataGrid<Skater>>["table"];
      } = {};

      function Grid() {
        const dataGrid = useDataGrid({
          data,
          columns,
          getRowId: (row) => row.id,
          ...options,
        });
        gridRef.table = dataGrid.table;
        return (
          <>
            <DataGridKeyboardShortcuts table={dataGrid.table} />
            <DataGrid {...dataGrid} {...gridProps} />
          </>
        );
      }

      render(<Grid />);
      const { table } = gridRef;
      if (!table) throw new Error("Grid did not render");
      return table;
    }

    async function openMenu(table: ReturnType<typeof renderGrid>) {
      await act(async () => {
        if (!table.getFocusedCell()) table.setFocusedCell("2", "name");
        table.openContextMenu({ x: 10, y: 10 });
      });
      return screen.findByRole("menu");
    }

    function getMenuParts(menu: HTMLElement) {
      return Array.from(
        menu.querySelectorAll("[role=menuitem], [role=separator]"),
        (part) =>
          part.getAttribute("role") === "separator" ? "---" : part.textContent,
      );
    }

    it("keeps the built-in items by default", async () => {
      const menu = await openMenu(renderGrid({ enableRowDeletion: true }));

      expect(getMenuParts(menu)).toEqual([
        "Copy",
        "Cut",
        "Clear",
        "---",
        "Delete rows",
      ]);
    });

    it("adds app items around the built-in ones", async () => {
      const onDetails = vi.fn();
      const table = renderGrid(
        {},
        {
          contextMenuItems: (rowIds) => ({
            label: `${rowIds.length} rows`,
            start: (
              <DropdownMenuItem onClick={() => onDetails(rowIds)}>
                Details
              </DropdownMenuItem>
            ),
            end: <DropdownMenuItem>Remove</DropdownMenuItem>,
          }),
        },
      );
      act(() => {
        table.setCellSelection(
          ["3", "1"].map((rowId) => ({
            anchorRowId: rowId,
            anchorColumnId: "name",
            focusRowId: rowId,
            focusColumnId: "trick",
          })),
        );
      });
      const menu = await openMenu(table);

      expect(menu.textContent).toMatch(/^2 rows/);
      expect(getMenuParts(menu)).toEqual([
        "Details",
        "---",
        "Copy",
        "Cut",
        "Clear",
        "---",
        "Remove",
      ]);

      await act(async () => {
        fireEvent.click(screen.getByRole("menuitem", { name: "Details" }));
      });
      expect(onDetails).toHaveBeenCalledExactlyOnceWith(["1", "3"]);
    });

    it("reads the selection again each time it opens", async () => {
      const table = renderGrid(
        {},
        { contextMenuItems: (rowIds) => ({ label: `Row ${rowIds.join()}` }) },
      );

      for (const rowId of ["1", "3"]) {
        act(() => table.setFocusedCell(rowId, "name"));
        const menu = await openMenu(table);

        expect(menu.textContent).toContain(`Row ${rowId}`);
        expect(
          screen
            .getByRole("menuitem", { name: "Cut" })
            .getAttribute("aria-disabled"),
        ).not.toBe("true");
        await act(async () => table.closeContextMenu());
      }
    });

    it("stays closed for a row with no items", async () => {
      const table = renderGrid(
        {},
        {
          contextMenuHiddenItems: ["copy", "cut", "clear"],
          contextMenuItems: ([rowId]) =>
            rowId === "1"
              ? { end: <DropdownMenuItem>Remove</DropdownMenuItem> }
              : undefined,
        },
      );

      for (const [rowId, count] of [
        ["2", 0],
        ["1", 1],
      ] as const) {
        await act(async () => {
          table.setFocusedCell(rowId, "name");
          table.openContextMenu({ x: 10, y: 10 });
        });

        expect(table.getContextMenu().open).toBe(count === 1);
        expect(screen.queryAllByRole("menu")).toHaveLength(count);
      }
    });

    it("leaves no separator beside an empty group", async () => {
      const menu = await openMenu(
        renderGrid(
          { enableRowDeletion: true, enablePaste: true },
          {
            contextMenuHiddenItems: ["copy", "cut", "paste", "clear"],
            contextMenuItems: () => ({ label: "Row" }),
          },
        ),
      );

      expect(menu.textContent).toBe("RowDelete rows");
      expect(getMenuParts(menu)).toEqual(["Delete rows"]);
    });

    it("pastes from the menu when pasting is on", async () => {
      readText.mockResolvedValue("Andrew Reynolds");
      const onDataChange = vi.fn();
      const menu = await openMenu(
        renderGrid({ enablePaste: true, onDataChange }),
      );
      expect(getMenuParts(menu)).toEqual(["Copy", "Cut", "Paste", "Clear"]);

      await act(async () => {
        fireEvent.click(screen.getByRole("menuitem", { name: "Paste" }));
      });

      expect(onDataChange.mock.calls[0]?.[0][1].name).toBe("Andrew Reynolds");
    });

    it.each([
      [true, 1],
      [false, 0],
    ])("respects enableCut: %s", async (enableCut, count) => {
      const table = renderGrid({ enableCut });
      act(() => table.setFocusedCell("2", "name"));

      await act(async () => {
        fireEvent.keyDown(screen.getByRole("grid"), {
          key: "x",
          ctrlKey: true,
        });
      });
      expect(writeText).toHaveBeenCalledTimes(count);

      await act(async () => table.cutSelectedCells());
      expect(writeText).toHaveBeenCalledTimes(count * 2);

      const menu = await openMenu(table);
      expect(getMenuParts(menu).includes("Cut")).toBe(enableCut);
      act(() => table.closeContextMenu());

      fireEvent.keyDown(window, { key: "/", ctrlKey: true });
      expect(await screen.findByText("Copy selected cells")).not.toBeNull();
      expect(screen.queryAllByText("Cut selected cells")).toHaveLength(count);
    });
  },
);
