import type { ColumnDef, Table } from "@tanstack/react-table";

import { act, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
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

import { DataGrid as BaseDataGrid } from "@/registry/bases/base/components/data-grid/data-grid";
import { useDataGrid as useBaseDataGrid } from "@/registry/bases/base/hooks/use-data-grid";
import { TooltipProvider as BaseTooltipProvider } from "@/registry/bases/base/ui/tooltip";
import { DataGrid as RadixDataGrid } from "@/registry/bases/radix/components/data-grid/data-grid";
import { useDataGrid as useRadixDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";
import { TooltipProvider as RadixTooltipProvider } from "@/registry/bases/radix/ui/tooltip";
import { DataGrid as UiSdkDataGrid } from "@/registry/bases/ui-sdk/components/data-grid/data-grid";
import { useDataGrid as useUiSdkDataGrid } from "@/registry/bases/ui-sdk/hooks/use-data-grid";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));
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
  stance: string;
}

const data: Skater[] = [
  { id: "1", name: "Tony Hawk", stance: "goofy" },
  { id: "2", name: "Rodney Mullen", stance: "regular" },
  { id: "3", name: "Nyjah Huston", stance: "regular" },
];

const columns: ColumnDef<DataGridFeatures, Skater>[] = [
  { id: "name", accessorKey: "name", header: "Name" },
  {
    id: "stance",
    accessorKey: "stance",
    header: "Stance",
    meta: { editor: () => null },
    cell: ({ row }) => <InGridPopovers rowId={row.id} />,
  },
  {
    id: "actions",
    enableCellSelection: false,
    cell: ({ row }) => (row.id === "2" ? <RowActionsMenu /> : null),
  },
];

const bases = [
  ["radix", RadixDataGrid, useRadixDataGrid, RadixTooltipProvider],
  ["base", BaseDataGrid, useBaseDataGrid, BaseTooltipProvider],
  ["ui-sdk", UiSdkDataGrid, useUiSdkDataGrid, UiSdkTooltipProvider],
] as const;

const popovers: [string, Record<string, string>][] = [
  ["menu", { role: "menu" }],
  ["menu slot", { "data-slot": "dropdown-menu-content" }],
  ["submenu slot", { "data-slot": "dropdown-menu-sub-content" }],
  ["listbox", { role: "listbox" }],
  ["select slot", { "data-slot": "select-content" }],
  ["popover slot", { "data-slot": "popover-content" }],
  ["faceted filter slot", { "data-slot": "faceted-content" }],
  ["dialog", { role: "dialog" }],
  ["alert dialog", { role: "alertdialog" }],
  ["cell editor", { "data-grid-cell-editor": "" }],
  ["grid popover", { "data-grid-popover": "" }],
  ["top layer element", { popover: "manual" }],
];

describe.each(bases)(
  "data grid keys from popovers (%s)",
  (_, DataGrid, useDataGrid, TooltipProvider) => {
    const tableRef: { current?: Table<DataGridFeatures, Skater> } = {};

    function Grid() {
      const [rows, setRows] = React.useState(data);
      const dataGrid = useDataGrid({
        data: rows,
        columns,
        getRowId: (row) => row.id,
        onDataChange: setRows,
      });
      tableRef.current = dataGrid.table;

      return <DataGrid {...dataGrid} />;
    }

    function renderGrid(
      wrapper?: (children: React.ReactNode) => React.ReactNode,
    ) {
      render(wrapper ? wrapper(<Grid />) : <Grid />, {
        wrapper: TooltipProvider,
      });
      act(() => tableRef.current?.setFocusedCell("1", "stance"));
      expect(getFocusedCell()).toEqual({ rowId: "1", columnId: "stance" });
    }

    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
        x: 0,
        y: 0,
        top: 0,
        left: 0,
        right: 1200,
        bottom: 600,
        width: 1200,
        height: 600,
        toJSON: () => ({}),
      });
      vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(
        600,
      );
      vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(
        1200,
      );
    });

    afterEach(() => {
      tableRef.current = undefined;
      vi.restoreAllMocks();
    });

    it("moves the focused cell for keys aimed at a cell", () => {
      renderGrid();

      const cell = document.querySelector<HTMLElement>(
        '[data-slot="data-grid-cell"][data-focused]',
      );
      if (!cell) throw new Error("No focused cell");
      fireEvent.keyDown(cell, { key: "ArrowDown" });

      expect(getFocusedCell()).toEqual({ rowId: "2", columnId: "stance" });
    });

    it("moves the focused cell in a grid inside a dialog", () => {
      renderGrid((children) => (
        <div role="dialog" aria-label="Skaters">
          {children}
        </div>
      ));

      const cell = document.querySelector<HTMLElement>(
        '[data-slot="data-grid-cell"][data-focused]',
      );
      if (!cell) throw new Error("No focused cell");
      fireEvent.keyDown(cell, { key: "ArrowDown" });

      expect(getFocusedCell()).toEqual({ rowId: "2", columnId: "stance" });
    });

    it("ignores arrow keys from an open menu", () => {
      renderGrid();

      const item = screen.getByRole("menuitem", {
        name: "Menu item",
        hidden: true,
      });
      fireEvent.keyDown(item, { key: "ArrowDown" });
      fireEvent.keyDown(item, { key: "ArrowLeft" });
      fireEvent.keyDown(item, { key: "End" });

      expect(getFocusedCell()).toEqual({ rowId: "1", columnId: "stance" });
    });

    it("doesn't start editing on Enter in an open menu", () => {
      renderGrid();

      fireEvent.keyDown(
        screen.getByRole("menuitem", { name: "Menu item", hidden: true }),
        {
          key: "Enter",
        },
      );

      expect(tableRef.current?.getEditingCell()).toBeFalsy();
    });

    it("ignores arrow keys from an open cell editor", () => {
      renderGrid();

      const editor = screen.getByRole("textbox", { name: "Editor" });
      fireEvent.keyDown(editor, { key: "ArrowDown" });
      fireEvent.keyDown(editor, { key: "ArrowLeft" });
      fireEvent.keyDown(editor, { key: "Home" });

      expect(getFocusedCell()).toEqual({ rowId: "1", columnId: "stance" });
    });

    it("ignores keys an element inside the grid already handled", () => {
      renderGrid();

      fireEvent.keyDown(screen.getByText("Handled"), { key: "ArrowDown" });

      expect(getFocusedCell()).toEqual({ rowId: "1", columnId: "stance" });
    });

    it("keeps the focused cell when focus moves into a popover in another cell", () => {
      renderGrid();

      act(() =>
        screen
          .getByRole("button", { name: "Row action", hidden: true })
          .focus(),
      );

      expect(getFocusedCell()).toEqual({ rowId: "1", columnId: "stance" });
    });

    it("leaves Escape in an open menu to the menu", () => {
      renderGrid();
      act(() => tableRef.current?.selectAllDataCells());
      expect(tableRef.current?.getHasCellRangeSelection()).toBe(true);

      const item = screen.getByRole("menuitem", {
        name: "Menu item",
        hidden: true,
      });
      const onMenuEscape = vi.fn();
      item.addEventListener("keydown", onMenuEscape);
      fireEvent.keyDown(item, { key: "Escape" });

      expect(onMenuEscape).toHaveBeenCalledTimes(1);
      expect(tableRef.current?.getHasCellRangeSelection()).toBe(true);
    });

    it.each(popovers)("leaves Ctrl+Z to an open %s", (_name, attributes) => {
      renderGrid();
      editName();

      pressUndo(appendButton(attributes));

      expect(getName()).toBe("Edited");
    });

    it("undoes from the action bar's toolbar", () => {
      renderGrid();
      editName();

      pressUndo(appendButton({ "data-grid-popover": "", role: "toolbar" }));

      expect(getName()).toBe("Tony Hawk");
    });

    it.each(popovers)(
      "keeps the selection when clicking in a %s outside the grid",
      (_name, attributes) => {
        renderGrid();
        act(() => tableRef.current?.selectAllDataCells());

        clickAt(appendButton(attributes));

        expect(tableRef.current?.getHasCellRangeSelection()).toBe(true);
      },
    );

    it("clears the selection when clicking elsewhere on the page", () => {
      renderGrid();
      act(() => tableRef.current?.selectAllDataCells());

      clickAt(appendButton({}));

      expect(tableRef.current?.getHasCellRangeSelection()).toBe(false);
    });

    describe.each([
      ["dialog", { role: "dialog" }],
      ["popover slot", { "data-slot": "popover-content" }],
      ["grid popover", { "data-grid-popover": "" }],
      ["top layer element", { popover: "manual" }],
    ] as const)("in a grid inside a %s", (_name, attributes) => {
      function renderNestedGrid() {
        renderGrid((children) => (
          <div {...attributes}>
            <button type="button">Beside the grid</button>
            {children}
          </div>
        ));
      }

      it("moves the focused cell with the arrow keys", () => {
        renderNestedGrid();

        fireEvent.keyDown(getFocusedCellElement(), { key: "ArrowDown" });

        expect(getFocusedCell()).toEqual({ rowId: "2", columnId: "stance" });
      });

      it("undoes from a cell and from beside the grid", () => {
        renderNestedGrid();
        editName();
        pressUndo(getFocusedCellElement());
        expect(getName()).toBe("Tony Hawk");

        editName();
        pressUndo(screen.getByText("Beside the grid"));
        expect(getName()).toBe("Tony Hawk");
      });

      it("clears the selection when clicking beside the grid", () => {
        renderNestedGrid();
        act(() => tableRef.current?.selectAllDataCells());

        const backdrop = appendButton({
          popover: "manual",
          role: "presentation",
        });
        const lowerDialog = appendButton({ role: "dialog" });
        clickAt(screen.getByText("Beside the grid"), [backdrop, lowerDialog]);

        expect(tableRef.current?.getHasCellRangeSelection()).toBe(false);
      });

      it("keeps the selection when clicking in a menu above it", () => {
        renderNestedGrid();
        act(() => tableRef.current?.selectAllDataCells());

        clickAt(appendButton({ role: "menu" }));

        expect(tableRef.current?.getHasCellRangeSelection()).toBe(true);
      });
    });

    function editName() {
      act(() => {
        tableRef.current
          ?.getRow("1")
          .getAllCellsByColumnId()
          .name?.setValue("Edited");
      });
      expect(getName()).toBe("Edited");
    }

    function getName() {
      return tableRef.current?.getRow("1").getValue("name");
    }
  },
);

function InGridPopovers({ rowId }: { rowId: string }) {
  if (rowId !== "1") return null;

  return (
    <>
      <div role="menu">
        <div role="menuitem" tabIndex={-1}>
          Menu item
        </div>
      </div>
      <div data-grid-cell-editor="">
        <input aria-label="Editor" />
      </div>
      <div tabIndex={-1} onKeyDownCapture={onHandledKeyDown}>
        Handled
      </div>
    </>
  );
}

function RowActionsMenu() {
  return (
    <div popover="manual">
      <button type="button">Row action</button>
    </div>
  );
}

function appendButton(attributes: Record<string, string>) {
  const host = document.createElement("div");
  for (const [name, value] of Object.entries(attributes)) {
    host.setAttribute(name, value);
  }
  const button = document.createElement("button");
  host.append(button);
  document.body.append(host);
  onTestFinished(() => host.remove());
  return button;
}

function pressUndo(target: Element) {
  fireEvent.keyDown(target, { key: "z", ctrlKey: true });
}

function clickAt(target: Element, elementsBeneath: Element[] = []) {
  const elements: Element[] = [];
  let element: Element | null = target;
  while (element && element !== document.body) {
    elements.push(element);
    element = element.parentElement;
  }
  document.elementsFromPoint = () => [
    ...elements,
    ...elementsBeneath,
    document.body,
  ];
  fireEvent.mouseDown(target);
}

function onHandledKeyDown(event: React.KeyboardEvent) {
  if (event.key === "ArrowDown") event.preventDefault();
}

function getFocusedCellElement() {
  const cell = document.querySelector<HTMLElement>(
    '[data-slot="data-grid-cell"][data-focused]',
  );
  if (!cell) throw new Error("No focused cell");
  return cell;
}

function getFocusedCell() {
  const cell = document.querySelector<HTMLElement>(
    '[data-slot="data-grid-cell"][data-focused]',
  );
  return cell
    ? { rowId: cell.dataset.rowId, columnId: cell.dataset.columnId }
    : null;
}

function UiSdkTooltipProvider({ children }: { children: React.ReactNode }) {
  return children;
}
