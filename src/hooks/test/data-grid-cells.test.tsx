import type { ColumnDef } from "@tanstack/react-table";
import type * as React from "react";

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";
import type { CellEditorProps, FileCellData } from "@/lib/data-grid-types";

import { DataGrid as BaseDataGrid } from "@/registry/bases/base/components/data-grid/data-grid";
import { getDataGridSelectColumn as getBaseDataGridSelectColumn } from "@/registry/bases/base/components/data-grid/data-grid-select-column";
import { useDataGrid as useBaseDataGrid } from "@/registry/bases/base/hooks/use-data-grid";
import { TooltipProvider as BaseTooltipProvider } from "@/registry/bases/base/ui/tooltip";
import { DataGrid as RadixDataGrid } from "@/registry/bases/radix/components/data-grid/data-grid";
import { getDataGridSelectColumn as getRadixDataGridSelectColumn } from "@/registry/bases/radix/components/data-grid/data-grid-select-column";
import {
  type UseDataGridProps,
  useDataGrid as useRadixDataGrid,
} from "@/registry/bases/radix/hooks/use-data-grid";
import { TooltipProvider as RadixTooltipProvider } from "@/registry/bases/radix/ui/tooltip";
import { DataGrid as UiSdkDataGrid } from "@/registry/bases/ui-sdk/components/data-grid/data-grid";
import { getDataGridSelectColumn as getUiSdkDataGridSelectColumn } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-select-column";
import { useDataGrid as useUiSdkDataGrid } from "@/registry/bases/ui-sdk/hooks/use-data-grid";

const toastError = vi.hoisted(() => vi.fn());

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: toastError,
  }),
}));

vi.mock("@/registry/bases/base/ui/direction", () => ({
  useDirection: () => "ltr",
}));
vi.mock("@/registry/bases/radix/ui/direction", () => ({
  useDirection: () => "ltr",
}));
vi.mock("@/registry/bases/ui-sdk/ui/direction", () => ({
  useDirection: () => "ltr",
}));

interface Sponsor {
  name: string;
  phone: string;
}

interface Skater {
  id: string;
  name: string;
  website: string | null;
  age: number | null;
  bio: string;
  isPro: boolean;
  stance: string | null;
  tricks: string[];
  joined: string | Date | null;
  media: FileCellData[];
  sponsor?: Sponsor | null;
}

const birdhouse: Sponsor = { name: "Birdhouse", phone: "555-0100" };

const skaters: Skater[] = [
  {
    id: "1",
    name: "Tony Hawk",
    website: "https://tonyhawk.com",
    age: 56,
    bio: "Landed the 900",
    isPro: true,
    stance: "goofy",
    tricks: ["900"],
    joined: "2024-01-15",
    media: [],
    sponsor: birdhouse,
  },
  {
    id: "2",
    name: "Rodney Mullen",
    website: null,
    age: 58,
    bio: "Invented the flatground ollie",
    isPro: false,
    stance: "regular",
    tricks: [],
    joined: null,
    media: [],
  },
  {
    id: "3",
    name: "Nyjah Huston",
    website: null,
    age: 30,
    bio: "Street league",
    isPro: true,
    stance: "regular",
    tricks: [],
    joined: null,
    media: [],
  },
];

const columns: ColumnDef<DataGridFeatures, Skater>[] = [
  {
    id: "name",
    accessorKey: "name",
    header: "Name",
    meta: { variant: "text" },
  },
  {
    id: "website",
    accessorKey: "website",
    header: "Website",
    meta: { variant: "url" },
  },
  {
    id: "age",
    accessorKey: "age",
    header: "Age",
    meta: { variant: "number" },
  },
  {
    id: "bio",
    accessorKey: "bio",
    header: "Bio",
    meta: { variant: "long-text" },
  },
  {
    id: "isPro",
    accessorKey: "isPro",
    header: "Pro",
    meta: { variant: "boolean" },
  },
  {
    id: "stance",
    accessorKey: "stance",
    header: "Stance",
    meta: {
      variant: "select",
      options: [
        { label: "Goofy", value: "goofy" },
        { label: "Regular", value: "regular" },
      ],
    },
  },
  {
    id: "tricks",
    accessorKey: "tricks",
    header: "Tricks",
    meta: {
      variant: "multi-select",
      options: [
        { label: "900", value: "900" },
        { label: "Kickflip", value: "kickflip" },
        { label: "Heelflip", value: "heelflip" },
      ],
    },
  },
  {
    id: "joined",
    accessorKey: "joined",
    header: "Joined",
    meta: { variant: "date" },
  },
  {
    id: "media",
    accessorKey: "media",
    header: "Media",
    meta: { variant: "file", multiple: true },
  },
];

const sponsorColumns: ColumnDef<DataGridFeatures, Skater>[] = [
  ...columns,
  {
    id: "sponsor",
    accessorKey: "sponsor",
    header: "Sponsor",
    cell: ({ getValue }) => (
      <span data-slot="data-grid-cell-content">
        {getSponsor(getValue())?.name}
      </span>
    ),
    meta: {
      editor: SponsorEditor,
      formatValue: formatSponsor,
      parseValue: parseSponsor,
      emptyValue: null,
    },
  },
];

type GridOptions = Partial<
  Pick<
    UseDataGridProps<Skater>,
    | "uploadFiles"
    | "deleteFiles"
    | "getRowId"
    | "onDataChange"
    | "enableSearch"
    | "locale"
  >
> & {
  data?: Skater[];
  columns?: ColumnDef<DataGridFeatures, Skater>[];
};

interface GridBase {
  name: string;
  DataGrid: typeof RadixDataGrid;
  useDataGrid: typeof useRadixDataGrid;
  getDataGridSelectColumn: typeof getRadixDataGridSelectColumn;
  Wrapper: React.ComponentType<{ children: React.ReactNode }>;
}

const radixBase: GridBase = {
  name: "radix",
  DataGrid: RadixDataGrid,
  useDataGrid: useRadixDataGrid,
  getDataGridSelectColumn: getRadixDataGridSelectColumn,
  Wrapper: RadixTooltipProvider,
};

const bases: GridBase[] = [
  radixBase,
  {
    name: "base",
    DataGrid: BaseDataGrid,
    useDataGrid: useBaseDataGrid,
    getDataGridSelectColumn: getBaseDataGridSelectColumn,
    Wrapper: BaseTooltipProvider,
  },
  {
    name: "ui-sdk",
    DataGrid: UiSdkDataGrid,
    useDataGrid: useUiSdkDataGrid,
    getDataGridSelectColumn: getUiSdkDataGridSelectColumn,
    Wrapper: UiSdkTooltipProvider,
  },
];

const currentBase = { ...radixBase };

describe.each(bases)("DataGrid cells ($name)", (base) => {
  beforeEach(() => {
    Object.assign(currentBase, base);
  });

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
    toastError.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("short text", () => {
    it("starts editing with the typed key", () => {
      const { getCell, focus, table } = renderDataGrid();

      focus("1", "name");
      press(getCell("1", "name"), "Z");

      expect(table.getEditingCell()).toEqual({
        rowId: "1",
        columnId: "name",
        pendingChar: "Z",
      });
      expect(getEditable(getCell("1", "name")).textContent).toBe("Z");
    });

    it("saves on Enter and moves to the next row", () => {
      const { getCell, getValue, focus, table } = renderDataGrid();

      focus("1", "name");
      press(getCell("1", "name"), "Enter");
      const editable = getEditable(getCell("1", "name"));
      typeText(editable, "Tony Hawk Jr");
      press(editable, "Enter");

      expect(getValue("1", "name")).toBe("Tony Hawk Jr");
      expect(getCell("1", "name").textContent).toBe("Tony Hawk Jr");
      expect(table.getEditingCell()).toBeNull();
      expect(table.getFocusedCell()?.row.id).toBe("2");
    });

    it("saves on Tab and moves to the next column", () => {
      const { getCell, getValue, focus, table } = renderDataGrid();

      focus("1", "name");
      press(getCell("1", "name"), "Enter");
      const editable = getEditable(getCell("1", "name"));
      typeText(editable, "Birdman");
      press(editable, "Tab");

      expect(getValue("1", "name")).toBe("Birdman");
      expect(table.getFocusedCell()?.column.id).toBe("website");
    });

    it("cancels on Escape", () => {
      const { getCell, getValue, focus, table } = renderDataGrid();

      focus("1", "name");
      press(getCell("1", "name"), "Enter");
      const editable = getEditable(getCell("1", "name"));
      typeText(editable, "Typo");
      press(editable, "Escape");

      expect(getValue("1", "name")).toBe("Tony Hawk");
      expect(getCell("1", "name").textContent).toBe("Tony Hawk");
      expect(table.getEditingCell()).toBeNull();
    });

    it("saves on blur", () => {
      const { getCell, getValue, focus, table } = renderDataGrid();

      focus("1", "name");
      press(getCell("1", "name"), "Enter");
      const editable = getEditable(getCell("1", "name"));
      typeText(editable, "The Birdman");
      act(() => {
        fireEvent.blur(editable);
      });

      expect(getValue("1", "name")).toBe("The Birdman");
      expect(table.getEditingCell()).toBeNull();
    });

    it("keeps Home, End, PageUp, and PageDown inside the editor", () => {
      const { getCell, focus, table } = renderDataGrid();

      focus("1", "name");
      press(getCell("1", "name"), "Enter");
      const editable = getEditable(getCell("1", "name"));
      const textNode = editable.firstChild;
      expect(textNode).not.toBeNull();

      const homeEvent = press(editable, "Home");
      expect(homeEvent.defaultPrevented).toBe(true);
      expect(window.getSelection()?.isCollapsed).toBe(true);
      expect(window.getSelection()?.focusOffset).toBe(0);

      const endEvent = press(editable, "End");
      expect(endEvent.defaultPrevented).toBe(true);
      expect(window.getSelection()?.isCollapsed).toBe(true);
      expect(window.getSelection()?.focusOffset).toBe(
        editable.childNodes.length,
      );

      if (textNode) {
        window.getSelection()?.collapse(textNode, 4);
      }
      const shiftHomeEvent = press(editable, "Home", { shiftKey: true });
      expect(shiftHomeEvent.defaultPrevented).toBe(true);
      expect(window.getSelection()?.toString()).toBe("Tony");

      const shiftEndEvent = press(editable, "End", { shiftKey: true });
      expect(shiftEndEvent.defaultPrevented).toBe(true);
      expect(window.getSelection()?.toString()).toBe(" Hawk");

      const pageUpEvent = press(editable, "PageUp");
      expect(pageUpEvent.defaultPrevented).toBe(true);
      expect(window.getSelection()?.focusOffset).toBe(0);

      const pageDownEvent = press(editable, "PageDown");
      expect(pageDownEvent.defaultPrevented).toBe(true);
      expect(window.getSelection()?.focusOffset).toBe(
        editable.childNodes.length,
      );

      expect(press(editable, "Home", { ctrlKey: true }).defaultPrevented).toBe(
        true,
      );
      expect(press(editable, "End", { metaKey: true }).defaultPrevented).toBe(
        true,
      );
      expect(press(editable, "Home", { altKey: true }).defaultPrevented).toBe(
        false,
      );
      expect(
        press(editable, "PageDown", { ctrlKey: true }).defaultPrevented,
      ).toBe(false);

      expect(table.getEditingCell()).toEqual({
        rowId: "1",
        columnId: "name",
      });
      expect(table.getFocusedCell()?.row.id).toBe("1");
      expect(table.getFocusedCell()?.column.id).toBe("name");
    });
  });

  describe("url", () => {
    it("trims the saved value", () => {
      const { getCell, getValue, focus } = renderDataGrid();

      focus("2", "website");
      press(getCell("2", "website"), "Enter");
      const editable = getEditable(getCell("2", "website"));
      typeText(editable, "  https://rodneymullen.com  ");
      press(editable, "Enter");

      expect(getValue("2", "website")).toBe("https://rodneymullen.com");
    });

    it("saves null when cleared", () => {
      const { getCell, getValue, focus } = renderDataGrid();

      focus("1", "website");
      press(getCell("1", "website"), "Enter");
      const editable = getEditable(getCell("1", "website"));
      typeText(editable, "   ");
      press(editable, "Enter");

      expect(getValue("1", "website")).toBeNull();
    });

    it("cancels on Escape", () => {
      const { getCell, getValue, focus } = renderDataGrid();

      focus("1", "website");
      press(getCell("1", "website"), "Enter");
      const editable = getEditable(getCell("1", "website"));
      typeText(editable, "https://typo.com");
      press(editable, "Escape");

      expect(getValue("1", "website")).toBe("https://tonyhawk.com");
      expect(getCell("1", "website").textContent).toBe("https://tonyhawk.com");
    });

    it("keeps Home and End inside the editor", () => {
      const { getCell, focus, table } = renderDataGrid();

      focus("1", "website");
      press(getCell("1", "website"), "Enter");
      const editable = getEditable(getCell("1", "website"));

      expect(press(editable, "Home").defaultPrevented).toBe(true);
      expect(window.getSelection()?.focusOffset).toBe(0);

      expect(press(editable, "End").defaultPrevented).toBe(true);
      expect(window.getSelection()?.focusOffset).toBe(
        editable.childNodes.length,
      );

      expect(table.getEditingCell()).toEqual({
        rowId: "1",
        columnId: "website",
      });
    });
  });

  describe("number", () => {
    it("saves a number on Enter", () => {
      const { getCell, getValue, focus } = renderDataGrid();

      focus("1", "age");
      press(getCell("1", "age"), "Enter");
      const input = getInput(getCell("1", "age"));
      fireEvent.change(input, { target: { value: "42" } });
      press(input, "Enter");

      expect(getValue("1", "age")).toBe(42);
      expect(getCell("1", "age").textContent).toBe("42");
    });

    it("saves null when emptied", () => {
      const { getCell, getValue, focus } = renderDataGrid();

      focus("1", "age");
      press(getCell("1", "age"), "Enter");
      const input = getInput(getCell("1", "age"));
      fireEvent.change(input, { target: { value: "" } });
      press(input, "Enter");

      expect(getValue("1", "age")).toBeNull();
    });

    it("cancels on Escape", () => {
      const { getCell, getValue, focus, table } = renderDataGrid();

      focus("1", "age");
      press(getCell("1", "age"), "Enter");
      const input = getInput(getCell("1", "age"));
      fireEvent.change(input, { target: { value: "7" } });
      press(input, "Escape");

      expect(getValue("1", "age")).toBe(56);
      expect(getCell("1", "age").textContent).toBe("56");
      expect(table.getEditingCell()).toBeNull();
    });

    it("keeps Home, End, PageUp, and PageDown inside the editor", () => {
      const { getCell, focus, table } = renderDataGrid();

      focus("1", "age");
      press(getCell("1", "age"), "Enter");
      const input = getInput(getCell("1", "age"));

      const modify = vi.fn();
      const selection = window.getSelection();
      expect(selection).not.toBeNull();
      Object.defineProperty(selection, "modify", {
        value: modify,
        configurable: true,
      });
      let scrollLeft = 0;
      Object.defineProperty(input, "scrollWidth", { value: 240 });
      Object.defineProperty(input, "scrollLeft", {
        get: () => scrollLeft,
        set: (value: number) => {
          scrollLeft = value;
        },
      });

      try {
        scrollLeft = 120;
        expect(press(input, "Home").defaultPrevented).toBe(true);
        expect(modify).toHaveBeenLastCalledWith(
          "move",
          "backward",
          "lineboundary",
        );
        expect(input.scrollLeft).toBe(0);

        expect(press(input, "End").defaultPrevented).toBe(true);
        expect(modify).toHaveBeenLastCalledWith(
          "move",
          "forward",
          "lineboundary",
        );
        expect(input.scrollLeft).toBe(240);

        expect(press(input, "Home", { shiftKey: true }).defaultPrevented).toBe(
          true,
        );
        expect(modify).toHaveBeenLastCalledWith(
          "extend",
          "backward",
          "lineboundary",
        );

        expect(press(input, "End", { shiftKey: true }).defaultPrevented).toBe(
          true,
        );
        expect(modify).toHaveBeenLastCalledWith(
          "extend",
          "forward",
          "lineboundary",
        );

        expect(press(input, "PageUp").defaultPrevented).toBe(true);
        expect(modify).toHaveBeenLastCalledWith(
          "move",
          "backward",
          "lineboundary",
        );

        expect(press(input, "PageDown").defaultPrevented).toBe(true);
        expect(modify).toHaveBeenLastCalledWith(
          "move",
          "forward",
          "lineboundary",
        );

        expect(press(input, "End", { metaKey: true }).defaultPrevented).toBe(
          true,
        );
        expect(press(input, "Home", { altKey: true }).defaultPrevented).toBe(
          false,
        );
        expect(
          press(input, "PageDown", { ctrlKey: true }).defaultPrevented,
        ).toBe(false);

        expect(table.getEditingCell()).toEqual({
          rowId: "1",
          columnId: "age",
        });
        expect(table.getFocusedCell()?.row.id).toBe("1");
        expect(table.getFocusedCell()?.column.id).toBe("age");
      } finally {
        Reflect.deleteProperty(selection as object, "modify");
      }
    });
  });

  describe("long text", () => {
    it("saves on Cmd+Enter", () => {
      const { getCell, getValue, focus, table } = renderDataGrid();

      focus("1", "bio");
      press(getCell("1", "bio"), "Enter");
      const textarea = getTextarea();
      fireEvent.change(textarea, {
        target: { value: "Landed the 900 in 1999" },
      });
      press(textarea, "Enter", { metaKey: true });

      expect(getValue("1", "bio")).toBe("Landed the 900 in 1999");
      expect(table.getEditingCell()).toBeNull();
    });

    it("saves on Tab and moves to the next column", () => {
      const { getCell, getValue, focus, table } = renderDataGrid();

      focus("1", "bio");
      press(getCell("1", "bio"), "Enter");
      const textarea = getTextarea();
      fireEvent.change(textarea, { target: { value: "Vert legend" } });
      press(textarea, "Tab");

      expect(getValue("1", "bio")).toBe("Vert legend");
      expect(table.getFocusedCell()?.column.id).toBe("isPro");
    });

    it("restores the value from before editing on Escape", () => {
      const { getCell, getValue, focus, table } = renderDataGrid();

      focus("1", "bio");
      press(getCell("1", "bio"), "Enter");
      const textarea = getTextarea();
      fireEvent.change(textarea, { target: { value: "Typo" } });
      press(textarea, "Escape");

      expect(getValue("1", "bio")).toBe("Landed the 900");
      expect(table.getEditingCell()).toBeNull();
    });

    it("restores the value from when editing started after the auto-save", async () => {
      const { getCell, getValue, focus } = renderDataGrid();

      focus("1", "bio");
      press(getCell("1", "bio"), "Enter");
      const textarea = getTextarea();
      fireEvent.change(textarea, { target: { value: "Typo" } });
      await wait(400);
      expect(getValue("1", "bio")).toBe("Typo");

      press(getTextarea(), "Escape");

      expect(getValue("1", "bio")).toBe("Landed the 900");
    });

    it("drops a pending auto-save on Escape", async () => {
      const { getCell, getValue, focus } = renderDataGrid();

      focus("1", "bio");
      press(getCell("1", "bio"), "Enter");
      const textarea = getTextarea();
      fireEvent.change(textarea, { target: { value: "Typo" } });
      press(textarea, "Escape");
      await wait(400);

      expect(getValue("1", "bio")).toBe("Landed the 900");
    });

    it("undoes a whole editing session in one step", async () => {
      const { getCell, getValue, focus, table } = renderDataGrid();

      focus("1", "bio");
      press(getCell("1", "bio"), "Enter");
      fireEvent.change(getTextarea(), { target: { value: "Vert" } });
      await wait(400);
      fireEvent.change(getTextarea(), { target: { value: "Vert legend" } });
      await wait(400);
      fireEvent.change(getTextarea(), { target: { value: "Vert legend!" } });
      press(getTextarea(), "Enter", { metaKey: true });
      expect(getValue("1", "bio")).toBe("Vert legend!");

      act(() => {
        table.undo();
      });

      expect(getValue("1", "bio")).toBe("Landed the 900");
      expect(table.getCanUndo()).toBe(false);
    });
  });

  describe("boolean", () => {
    it("renders a switch when asked and toggles it on Space", () => {
      const { getCell, getValue, focus } = renderDataGrid({
        columns: columns.map((column) =>
          column.id === "isPro"
            ? { ...column, meta: { variant: "boolean", control: "switch" } }
            : column,
        ),
      });

      const toggle = getCell("1", "isPro").querySelector('[role="switch"]');
      expect(toggle?.getAttribute("aria-checked")).toBe("true");

      focus("1", "isPro");
      press(getCell("1", "isPro"), " ");

      expect(getValue("1", "isPro")).toBe(false);
      expect(toggle?.getAttribute("aria-checked")).toBe("false");
    });

    it("toggles on Space", () => {
      const { getCell, getValue, focus } = renderDataGrid();

      focus("1", "isPro");
      press(getCell("1", "isPro"), " ");

      expect(getValue("1", "isPro")).toBe(false);
      expect(
        getCheckbox(getCell("1", "isPro")).getAttribute("aria-checked"),
      ).toBe("false");
    });

    it("toggles on click", () => {
      const { getCell, getValue } = renderDataGrid();

      act(() => {
        fireEvent.click(getCheckbox(getCell("2", "isPro")));
      });

      expect(getValue("2", "isPro")).toBe(true);
      expect(
        getCheckbox(getCell("2", "isPro")).getAttribute("aria-checked"),
      ).toBe("true");
    });

    it("focuses on the first wrapper click and toggles on the second", () => {
      const { getCell, getValue } = renderDataGrid();
      const nameCell = getCell("1", "name");
      const boolCell = getCell("2", "isPro");

      clickCell(nameCell);
      clickCell(boolCell);

      expect(boolCell.hasAttribute("data-focused")).toBe(true);
      expect(getValue("2", "isPro")).toBe(false);

      clickCell(boolCell);

      expect(getValue("2", "isPro")).toBe(true);
    });

    it("neither toggles nor starts editing after a drag off and back", () => {
      const { getCell, getValue, table } = renderDataGrid();
      const boolCell = getCell("2", "isPro");
      const wrapper = getCheckbox(boolCell).parentElement;
      if (!wrapper) throw new Error("No boolean wrapper");

      clickCell(boolCell);
      act(() => {
        fireEvent.mouseDown(boolCell, { button: 0 });
        fireEvent.mouseLeave(wrapper);
        fireEvent.mouseUp(boolCell, { button: 0 });
        fireEvent.click(boolCell, { button: 0 });
      });

      expect(getValue("2", "isPro")).toBe(false);
      expect(table.getEditingCell()).toBeNull();
    });

    it("leaves a ctrl-click on a focused cell to the grid", () => {
      const { getCell, getValue, table } = renderDataGrid();
      const boolCell = getCell("2", "isPro");

      clickCell(getCell("1", "name"));
      clickCell(boolCell, { ctrlKey: true });
      clickCell(boolCell, { ctrlKey: true });

      expect(getValue("2", "isPro")).toBe(false);
      expect(table.getIsCellSelected("1", "name")).toBe(true);
      expect(table.getIsCellSelected("2", "isPro")).toBe(false);
    });
  });

  describe("select", () => {
    it("saves the chosen option", () => {
      const { getCell, getValue, focus } = renderDataGrid();

      focus("1", "stance");
      press(getCell("1", "stance"), "Enter");
      act(() => {
        fireEvent.click(screen.getByRole("option", { name: "Regular" }));
      });

      expect(getValue("1", "stance")).toBe("regular");
      expect(getCell("1", "stance").textContent).toBe("Regular");
    });

    it("shows renamed options when the columns change", () => {
      const { getCell, rerenderColumns } = renderDataGrid();
      expect(getCell("2", "stance").textContent).toBe("Regular");

      rerenderColumns(
        columns.map((column) =>
          column.id === "stance"
            ? {
                ...column,
                meta: {
                  variant: "select",
                  options: [
                    { label: "Goofy", value: "goofy" },
                    { label: "Regular footed", value: "regular" },
                  ],
                },
              }
            : column,
        ),
      );

      expect(getCell("2", "stance").textContent).toBe("Regular footed");
    });

    it("opens on the current option and saves from the keyboard", async () => {
      const { getCell, getValue, focus } = renderDataGrid();

      focus("1", "stance");
      press(getCell("1", "stance"), "Enter");
      await wait(0);
      expect(
        screen
          .getByRole("option", { name: "Goofy" })
          .getAttribute("aria-selected"),
      ).toBe("true");

      press(document.activeElement, "ArrowDown");
      press(document.activeElement, "Enter");

      expect(getValue("1", "stance")).toBe("regular");
      await waitFor(() => expect(screen.queryByRole("option")).toBeNull());
      expect(document.activeElement).toBe(getCell("1", "stance"));
    });
  });

  describe("multi-select", () => {
    it("adds and removes options", async () => {
      const { getCell, getValue, focus } = renderDataGrid();

      focus("1", "tricks");
      press(getCell("1", "tricks"), "Enter");
      await act(async () => {
        fireEvent.click(screen.getByRole("option", { name: "Kickflip" }));
      });
      expect(getValue("1", "tricks")).toEqual(["900", "kickflip"]);

      await act(async () => {
        fireEvent.click(screen.getByRole("option", { name: "900" }));
      });
      expect(getValue("1", "tricks")).toEqual(["kickflip"]);
    });
  });

  describe("date", () => {
    it("saves the picked day", () => {
      const { getCell, getValue, focus } = renderDataGrid();

      focus("1", "joined");
      press(getCell("1", "joined"), "Enter");
      act(() => {
        fireEvent.click(getCalendarDay(/January 20/));
      });

      expect(getValue("1", "joined")).toBe("2024-01-20");
    });

    it("saves a Date when the column holds Dates", () => {
      const { getCell, getValue, focus, table } = renderDataGrid({
        data: skaters.map((skater) =>
          skater.id === "1"
            ? { ...skater, joined: new Date(2024, 0, 15, 9) }
            : { ...skater, joined: null },
        ),
      });

      focus("1", "joined");
      press(getCell("1", "joined"), "Enter");
      act(() => {
        fireEvent.click(getCalendarDay(/January 20/));
      });

      expect(getValue("1", "joined")).toEqual(new Date(2024, 0, 20));

      act(() => void table.undo());
      expect(getValue("1", "joined")).toEqual(new Date(2024, 0, 15, 9));
    });

    it("saves a Date in an empty cell of a column that holds Dates", () => {
      const today = new Date();
      const { getCell, getValue, focus } = renderDataGrid({
        data: skaters.map((skater) =>
          skater.id === "1"
            ? { ...skater, joined: new Date(2024, 0, 15) }
            : { ...skater, joined: null },
        ),
      });

      focus("2", "joined");
      press(getCell("2", "joined"), "Enter");
      act(() => {
        fireEvent.click(
          getCalendarDay(
            new RegExp(
              `${today.toLocaleString("en-US", { month: "long" })} 15`,
            ),
          ),
        );
      });

      expect(getValue("2", "joined")).toEqual(
        new Date(today.getFullYear(), today.getMonth(), 15),
      );
    });

    it("opens on a date stored as a timestamp", () => {
      const { getCell, focus } = renderDataGrid({
        data: skaters.map((skater) =>
          skater.id === "1"
            ? { ...skater, joined: "2024-01-15T00:00:00.000Z" }
            : skater,
        ),
      });

      focus("1", "joined");
      press(getCell("1", "joined"), "Enter");

      expect(
        getCalendarDay(/January 15/)
          .closest("[role=gridcell]")
          ?.getAttribute("aria-selected"),
      ).toBe("true");
    });

    it("names the weekdays and months in the grid's locale", () => {
      const { getCell, focus } = renderDataGrid({ locale: "de-DE" });

      focus("1", "joined");
      press(getCell("1", "joined"), "Enter");

      const weekdays = Array.from(
        document.querySelectorAll("th"),
        (header) => header.textContent,
      );
      const month = screen.getByRole("combobox", { name: /month/i });

      expect(weekdays).toEqual(["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]);
      expect(
        Array.from(month.querySelectorAll("option"), (option) => option.text),
      ).toContain("Mär");
    });

    it.runIf(base.name === "ui-sdk")(
      "closes without a change when the picked day is already selected",
      () => {
        const { getCell, getValue, focus, table } = renderDataGrid();

        focus("1", "joined");
        press(getCell("1", "joined"), "Enter");
        act(() => {
          fireEvent.click(getCalendarDay(/January 15/));
        });

        expect(getValue("1", "joined")).toBe("2024-01-15");
        expect(table.getEditingCell()).toBeNull();
      },
    );
  });

  describe("file", () => {
    function getFileInput() {
      const input =
        document.querySelector<HTMLInputElement>('input[type="file"]');
      if (!input) throw new Error("No file input");
      return input;
    }

    function openFiles(grid: ReturnType<typeof renderDataGrid>, rowId: string) {
      grid.focus(rowId, "media");
      press(grid.getCell(rowId, "media"), "Enter");
    }

    it("opens on Enter", () => {
      const grid = renderDataGrid();
      openFiles(grid, "1");

      expect(grid.table.getEditingCell()).toEqual({
        rowId: "1",
        columnId: "media",
      });
    });

    it("doesn't open on Enter when read-only", () => {
      const grid = renderDataGrid({
        columns: columns.map((column) =>
          column.id === "media"
            ? { ...column, enableCellEditing: false }
            : column,
        ),
      });
      openFiles(grid, "1");

      expect(grid.table.getEditingCell()).toBeNull();
    });

    it("keeps a newer error after an older one expires", () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        const grid = renderDataGrid({
          columns: columns.map((column) =>
            column.id === "media"
              ? {
                  ...column,
                  meta: { variant: "file", accept: "image/*" },
                }
              : column,
          ),
        });
        openFiles(grid, "1");
        const reject = () =>
          act(() => {
            fireEvent.change(getFileInput(), {
              target: {
                files: [
                  new File(["a"], "clip.pdf", { type: "application/pdf" }),
                ],
              },
            });
          });
        const getDropzone = () => screen.getByRole("region");

        reject();
        act(() => {
          vi.advanceTimersByTime(1500);
        });
        reject();
        act(() => {
          vi.advanceTimersByTime(1000);
        });
        expect(getDropzone().getAttribute("aria-invalid")).toBe("true");

        act(() => {
          vi.advanceTimersByTime(1000);
        });
        expect(getDropzone().getAttribute("aria-invalid")).toBe("false");
      } finally {
        vi.useRealTimers();
      }
    });

    it("keeps each same-named upload with its own result", async () => {
      const uploadFiles = vi.fn(async ({ files }: { files: File[] }) =>
        files.map((file, index) => ({
          id: `uploaded-${index}`,
          name: file.name,
          size: file.size,
          type: file.type,
          url: `https://cdn.test/${index}`,
        })),
      );
      const grid = renderDataGrid({ uploadFiles });
      openFiles(grid, "1");

      await act(async () => {
        fireEvent.change(getFileInput(), {
          target: {
            files: [
              new File(["a"], "clip.pdf", { type: "application/pdf" }),
              new File(["bbbb"], "clip.pdf", { type: "application/pdf" }),
            ],
          },
        });
      });

      expect(grid.getValue("1", "media")).toEqual([
        expect.objectContaining({ id: "uploaded-0", size: 1 }),
        expect.objectContaining({ id: "uploaded-1", size: 4 }),
      ]);
    });

    it("removes a deleted file", async () => {
      const media: FileCellData[] = [
        {
          id: "a",
          name: "a.pdf",
          size: 1,
          type: "application/pdf",
          url: "https://cdn.test/a",
        },
        {
          id: "b",
          name: "b.pdf",
          size: 1,
          type: "application/pdf",
          url: "https://cdn.test/b",
        },
      ];
      const deleteFiles = vi.fn();
      const grid = renderDataGrid({
        data: skaters.map((skater) =>
          skater.id === "1" ? { ...skater, media } : skater,
        ),
        deleteFiles,
      });
      openFiles(grid, "1");

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Remove a.pdf" }));
      });

      expect(deleteFiles).toHaveBeenCalledWith(
        expect.objectContaining({ fileIds: ["a"] }),
      );
      expect(grid.getValue("1", "media")).toEqual([
        expect.objectContaining({ id: "b" }),
      ]);
    });

    it("keeps the value and shows an error when the upload fails", async () => {
      const uploadFiles = vi.fn(async () => {
        throw new Error("Upload failed");
      });
      const grid = renderDataGrid({ uploadFiles });
      openFiles(grid, "1");

      await act(async () => {
        fireEvent.change(getFileInput(), {
          target: {
            files: [new File(["a"], "clip.pdf", { type: "application/pdf" })],
          },
        });
      });

      expect(grid.getValue("1", "media")).toEqual([]);
      expect(toastError).toHaveBeenCalledWith("Upload failed");
    });

    it("falls back to object URLs without uploadFiles", async () => {
      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:clip");
      const grid = renderDataGrid();
      openFiles(grid, "1");

      await act(async () => {
        fireEvent.change(getFileInput(), {
          target: {
            files: [new File(["a"], "clip.pdf", { type: "application/pdf" })],
          },
        });
      });

      expect(grid.getValue("1", "media")).toEqual([
        expect.objectContaining({ name: "clip.pdf", url: "blob:clip" }),
      ]);
    });

    it("keeps a deleted file's object URL so undo can restore it", async () => {
      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:clip");
      const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL");
      const grid = renderDataGrid();
      openFiles(grid, "1");

      await act(async () => {
        fireEvent.change(getFileInput(), {
          target: {
            files: [new File(["a"], "clip.pdf", { type: "application/pdf" })],
          },
        });
      });
      act(() => grid.table.stopEditing());
      openFiles(grid, "1");
      await act(async () => {
        fireEvent.click(
          screen.getByRole("button", { name: "Remove clip.pdf" }),
        );
      });
      expect(grid.getValue("1", "media")).toEqual([]);

      act(() => {
        grid.table.undo();
      });

      expect(revokeObjectURL).not.toHaveBeenCalled();
      expect(grid.getValue("1", "media")).toEqual([
        expect.objectContaining({ url: "blob:clip" }),
      ]);
    });

    it("revokes only the object URLs it created when unmounted", async () => {
      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:grid");
      const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL");
      const media: FileCellData[] = [
        {
          id: "app",
          name: "app.pdf",
          size: 1,
          type: "application/pdf",
          url: "blob:app",
        },
      ];
      const grid = renderDataGrid({
        data: skaters.map((skater) =>
          skater.id === "1" ? { ...skater, media } : skater,
        ),
      });
      openFiles(grid, "1");

      await act(async () => {
        fireEvent.change(getFileInput(), {
          target: {
            files: [new File(["a"], "clip.pdf", { type: "application/pdf" })],
          },
        });
      });
      grid.unmount();

      expect(revokeObjectURL).toHaveBeenCalledWith("blob:grid");
      expect(revokeObjectURL).not.toHaveBeenCalledWith("blob:app");
    });

    it("keeps object URLs the parent still holds when unmounted", async () => {
      vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:kept");
      const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL");
      let savedRows = skaters;
      const grid = renderDataGrid({
        onDataChange: (rows) => {
          savedRows = rows;
        },
      });
      openFiles(grid, "1");

      await act(async () => {
        fireEvent.change(getFileInput(), {
          target: {
            files: [new File(["a"], "clip.pdf", { type: "application/pdf" })],
          },
        });
      });
      grid.rerenderRows(savedRows);
      grid.unmount();

      expect(revokeObjectURL).not.toHaveBeenCalled();
    });
  });

  describe("editing keys", () => {
    it("starts editing on F2 without a pending char", () => {
      const { getCell, focus, table } = renderDataGrid();

      focus("1", "name");
      press(getCell("1", "name"), "F2");

      expect(table.getEditingCell()).toEqual({
        rowId: "1",
        columnId: "name",
      });
      expect(getEditable(getCell("1", "name")).textContent).toBe("Tony Hawk");
    });

    it("appends the typed key to a long text", async () => {
      const { getCell, focus, table } = renderDataGrid();

      focus("1", "bio");
      press(getCell("1", "bio"), "Q");
      await waitFrames();

      expect(table.getEditingCell()).toEqual({
        rowId: "1",
        columnId: "bio",
        pendingChar: "Q",
      });
      expect(getTextarea().value).toBe("Landed the 900Q");
    });

    it("seeds a number with the typed digit", () => {
      const { getCell, getValue, focus, table } = renderDataGrid();

      focus("1", "age");
      press(getCell("1", "age"), "4");

      expect(table.getEditingCell()).toEqual({
        rowId: "1",
        columnId: "age",
        pendingChar: "4",
      });

      press(getInput(getCell("1", "age")), "Enter");

      expect(getValue("1", "age")).toBe(4);
    });

    it("saves on Shift+Tab and moves to the previous column", () => {
      const { getCell, getValue, focus, table } = renderDataGrid();

      focus("1", "website");
      press(getCell("1", "website"), "Enter");
      const editable = getEditable(getCell("1", "website"));
      typeText(editable, "https://birdhouse.com");
      press(editable, "Tab", { shiftKey: true });

      expect(getValue("1", "website")).toBe("https://birdhouse.com");
      expect(table.getEditingCell()).toBeNull();
      expect(table.getFocusedCell()?.column.id).toBe("name");
    });

    it("closes a popover editor on Cmd+Enter without changing the value", async () => {
      const { getCell, getValue, focus, table } = renderDataGrid();

      focus("1", "stance");
      press(getCell("1", "stance"), "Enter");
      press(document.activeElement, "Enter", { metaKey: true });

      expect(getValue("1", "stance")).toBe("goofy");
      expect(table.getEditingCell()).toBeNull();
      await waitFor(() => expect(screen.queryByRole("option")).toBeNull());
    });

    it("closes a popover editor on Tab and moves to the next column", () => {
      const { getCell, focus, table } = renderDataGrid();

      focus("1", "stance");
      press(getCell("1", "stance"), "Enter");
      press(document.activeElement, "Tab");

      expect(table.getEditingCell()).toBeNull();
      expect(table.getFocusedCell()?.column.id).toBe("tricks");
    });

    it("closes the multi-select on Tab from its search input", () => {
      const { getCell, focus, table } = renderDataGrid();

      focus("1", "tricks");
      press(getCell("1", "tricks"), "Enter");
      press(screen.getByRole("combobox"), "Tab");

      expect(table.getEditingCell()).toBeNull();
      expect(table.getFocusedCell()?.column.id).toBe("joined");
    });

    it("closes the date editor on Escape and refocuses the cell", () => {
      const { getCell, focus, table } = renderDataGrid();

      focus("1", "joined");
      press(getCell("1", "joined"), "Enter");
      press(document.activeElement, "Escape");

      expect(table.getEditingCell()).toBeNull();
      expect(document.activeElement).toBe(getCell("1", "joined"));
    });

    it("lets a cell's own key handler veto editing", () => {
      const open = vi.spyOn(window, "open").mockImplementation(() => null);
      const { getCell, focus, table } = renderDataGrid();

      focus("1", "website");
      press(getCell("1", "website"), "Enter", { metaKey: true });

      expect(open).toHaveBeenCalledTimes(1);
      expect(open.mock.calls[0]?.[0]).toContain("tonyhawk.com");
      expect(table.getEditingCell()).toBeNull();
    });

    it("opens the file picker on Space while editing", () => {
      const click = vi
        .spyOn(HTMLInputElement.prototype, "click")
        .mockImplementation(() => {});
      const { getCell, focus, table } = renderDataGrid();

      focus("1", "media");
      press(getCell("1", "media"), "Enter");
      press(getCell("1", "media"), " ");

      expect(click).toHaveBeenCalledTimes(1);
      expect(table.getEditingCell()).toEqual({
        rowId: "1",
        columnId: "media",
      });
    });
  });

  describe("editor", () => {
    let clipboard: {
      writeText: ReturnType<typeof vi.fn>;
      readText: ReturnType<typeof vi.fn>;
    };

    beforeEach(() => {
      clipboard = {
        writeText: vi.fn().mockResolvedValue(undefined),
        readText: vi.fn().mockResolvedValue(""),
      };
      Object.defineProperty(navigator, "clipboard", {
        value: clipboard,
        writable: true,
        configurable: true,
      });
    });

    it("opens on Enter, F2 and a double click", async () => {
      const { getCell, focus, table } = renderDataGrid({
        columns: sponsorColumns,
      });

      focus("1", "sponsor");
      press(getCell("1", "sponsor"), "Enter");
      await wait(0);
      expect(table.getEditingCell()?.columnId).toBe("sponsor");
      expect(document.activeElement).toBe(getSponsorInput("name"));
      press(document.activeElement, "Escape");
      expect(table.getEditingCell()).toBeNull();

      press(getCell("1", "sponsor"), "F2");
      expect(table.getEditingCell()?.columnId).toBe("sponsor");
      press(document.activeElement, "Escape");

      act(() => {
        fireEvent.doubleClick(getCell("2", "sponsor"));
      });
      expect(table.getEditingCell()).toEqual({
        rowId: "2",
        columnId: "sponsor",
      });
    });

    it("shows the value with the column's cell, or else formatValue", () => {
      const { getCell } = renderDataGrid({ columns: sponsorColumns });
      expect(getCell("1", "sponsor").textContent).toBe("Birdhouse");

      const { getCell: getPlainCell } = renderDataGrid({
        columns: sponsorColumns.map((column) =>
          column.id === "sponsor" ? { ...column, cell: undefined } : column,
        ),
      });
      expect(getPlainCell("1", "sponsor").textContent).toBe(
        "Birdhouse, 555-0100",
      );
    });

    it("keeps Tab and Enter inside the editor", () => {
      const { getCell, focus, table } = renderDataGrid({
        columns: sponsorColumns,
      });

      focus("1", "sponsor");
      press(getCell("1", "sponsor"), "Enter");
      press(getSponsorInput("name"), "Tab");
      press(getSponsorInput("phone"), "Tab", { shiftKey: true });
      press(getSponsorInput("name"), "Enter", { metaKey: true });

      expect(table.getEditingCell()?.columnId).toBe("sponsor");
      expect(table.getFocusedCell()?.column.id).toBe("sponsor");
    });

    it("lets a click inside the editor move focus between its fields", () => {
      const { getCell, focus, table } = renderDataGrid({
        columns: sponsorColumns,
      });

      focus("1", "sponsor");
      press(getCell("1", "sponsor"), "Enter");
      Object.defineProperty(document, "elementsFromPoint", {
        value: () => [getSponsorInput("phone")],
        configurable: true,
      });

      try {
        expect(fireEvent.mouseDown(getCell("1", "sponsor"))).toBe(false);
        expect(fireEvent.mouseDown(getSponsorInput("phone"))).toBe(true);
        expect(table.getEditingCell()?.columnId).toBe("sponsor");
      } finally {
        Reflect.deleteProperty(document, "elementsFromPoint");
      }
    });

    it("passes the typed character to the editor", () => {
      const editor = vi.fn((_props: CellEditorProps) => null);
      const { getCell, focus } = renderDataGrid({
        columns: sponsorColumns.map((column) =>
          column.id === "sponsor"
            ? { ...column, meta: { ...column.meta, editor } }
            : column,
        ),
      });

      focus("1", "sponsor");
      press(getCell("1", "sponsor"), "k");
      expect(editor).toHaveBeenLastCalledWith(
        expect.objectContaining({ pendingChar: "k" }),
        undefined,
      );

      press(document.activeElement, "Escape");
      press(getCell("1", "sponsor"), "Enter");
      expect(editor).toHaveBeenLastCalledWith(
        expect.objectContaining({ pendingChar: null }),
        undefined,
      );
    });

    it("discards the draft on Escape and refocuses the cell", () => {
      const onDataChange = vi.fn();
      const { getCell, getValue, focus, table } = renderDataGrid({
        columns: sponsorColumns,
        onDataChange,
      });

      focus("1", "sponsor");
      press(getCell("1", "sponsor"), "Enter");
      changeInput(getSponsorInput("name"), "Typo");
      press(getSponsorInput("name"), "Escape");

      expect(getValue("1", "sponsor")).toEqual(birdhouse);
      expect(onDataChange).not.toHaveBeenCalled();
      expect(table.getEditingCell()).toBeNull();
      expect(document.activeElement).toBe(getCell("1", "sponsor"));
    });

    it("saves the draft when clicking outside", async () => {
      const { getCell, getValue, focus, table } = renderDataGrid({
        columns: sponsorColumns,
      });

      focus("1", "sponsor");
      press(getCell("1", "sponsor"), "Enter");
      changeInput(getSponsorInput("name"), "Element");
      await pressOutside();

      expect(getValue("1", "sponsor")).toEqual({
        name: "Element",
        phone: "555-0100",
      });
      expect(table.getEditingCell()).toBeNull();
      expect(getCell("1", "sponsor").textContent).toBe("Element");
    });

    it("saves the draft when the grid ends editing", () => {
      const { getCell, getValue, focus, table } = renderDataGrid({
        columns: sponsorColumns,
      });

      focus("1", "sponsor");
      press(getCell("1", "sponsor"), "Enter");
      changeInput(getSponsorInput("phone"), "555-0142");
      act(() => {
        table.stopEditing();
      });

      expect(getValue("1", "sponsor")).toEqual({
        name: "Birdhouse",
        phone: "555-0142",
      });
    });

    it("saves the draft when its column is hidden while editing", () => {
      const { getCell, getValue, focus, table } = renderDataGrid({
        columns: sponsorColumns,
      });

      focus("1", "sponsor");
      press(getCell("1", "sponsor"), "Enter");
      changeInput(getSponsorInput("phone"), "555-0142");
      act(() => {
        table.setColumnVisibility({ sponsor: false });
      });

      expect(table.getEditingCell()).toBeNull();
      expect(getValue("1", "sponsor")).toEqual({
        name: "Birdhouse",
        phone: "555-0142",
      });
    });

    it("keeps editing when clicking the editing cell", () => {
      const { getCell, focus, table } = renderDataGrid({
        columns: sponsorColumns,
      });

      focus("1", "sponsor");
      press(getCell("1", "sponsor"), "Enter");
      const mouseDown = new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        fireEvent.pointerDown(getCell("1", "sponsor"));
        getCell("1", "sponsor").dispatchEvent(mouseDown);
      });

      expect(mouseDown.defaultPrevented).toBe(true);
      expect(table.getEditingCell()?.columnId).toBe("sponsor");
    });

    it("saves on onCommit and discards on onCancel", () => {
      const onDataChange = vi.fn();
      const { getCell, getValue, focus, table } = renderDataGrid({
        columns: sponsorColumns,
        onDataChange,
      });

      focus("1", "sponsor");
      press(getCell("1", "sponsor"), "Enter");
      changeInput(getSponsorInput("phone"), "555-0199");
      act(() => {
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      });
      expect(getValue("1", "sponsor")).toEqual(birdhouse);
      expect(table.getEditingCell()).toBeNull();

      press(getCell("1", "sponsor"), "Enter");
      changeInput(getSponsorInput("phone"), "555-0199");
      act(() => {
        fireEvent.submit(getSponsorInput("phone"));
      });

      expect(getValue("1", "sponsor")).toEqual({
        name: "Birdhouse",
        phone: "555-0199",
      });
      expect(onDataChange).toHaveBeenCalledTimes(1);
      expect(table.getEditingCell()).toBeNull();
      expect(document.activeElement).toBe(getCell("1", "sponsor"));

      act(() => {
        table.undo();
      });
      expect(getValue("1", "sponsor")).toEqual(birdhouse);
    });

    it("doesn't save when the draft is unchanged", async () => {
      const onDataChange = vi.fn();
      const { getCell, focus } = renderDataGrid({
        columns: sponsorColumns,
        onDataChange,
      });

      focus("1", "sponsor");
      press(getCell("1", "sponsor"), "Enter");
      await pressOutside();

      expect(onDataChange).not.toHaveBeenCalled();
    });

    it("leaves a select's Tab alone", () => {
      const { getCell, getValue, focus, table } = renderDataGrid({
        columns: sponsorColumns,
      });

      focus("1", "stance");
      press(getCell("1", "stance"), "Enter");
      press(document.activeElement, "Tab");

      expect(getValue("1", "stance")).toBe("goofy");
      expect(table.getEditingCell()).toBeNull();
      expect(table.getFocusedCell()?.column.id).toBe("tricks");
    });

    it("copies and searches with formatValue", async () => {
      const { focus, table } = renderDataGrid({
        columns: sponsorColumns,
        enableSearch: true,
      });

      focus("1", "sponsor");
      await act(async () => {
        await table.copySelectedCells();
      });
      expect(clipboard.writeText).toHaveBeenCalledWith("Birdhouse, 555-0100");

      act(() => {
        table.setSearchQuery("house, 555");
      });
      expect(table.getSearchMatches()).toEqual([
        { rowId: "1", columnId: "sponsor" },
      ]);

      act(() => {
        table.setSearchQuery("name");
      });
      expect(table.getSearchMatches()).toEqual([]);
    });

    it("pastes with parseValue and skips what it can't parse", async () => {
      const { focus, getValue, table } = renderDataGrid({
        columns: sponsorColumns,
      });

      focus("2", "sponsor");
      clipboard.readText.mockResolvedValue("Element, 555-0142");
      await act(async () => {
        await table.pasteCells();
      });
      expect(getValue("2", "sponsor")).toEqual({
        name: "Element",
        phone: "555-0142",
      });

      clipboard.readText.mockResolvedValue("no phone");
      await act(async () => {
        await table.pasteCells();
      });
      expect(getValue("2", "sponsor")).toEqual({
        name: "Element",
        phone: "555-0142",
      });
    });

    it("skips pasting into an editor column without parseValue", async () => {
      const { focus, getValue, table } = renderDataGrid({
        columns: sponsorColumns.map((column) =>
          column.id === "sponsor"
            ? { ...column, meta: { editor: SponsorEditor } }
            : column,
        ),
      });

      focus("1", "sponsor");
      clipboard.readText.mockResolvedValue('{"name":"Element","phone":"1"}');
      await act(async () => {
        await table.pasteCells();
      });

      expect(getValue("1", "sponsor")).toEqual(birdhouse);
    });

    it("clears to the column's empty value", () => {
      const { getValue, table } = renderDataGrid({
        columns: sponsorColumns.map((column) =>
          column.id === "sponsor"
            ? {
                ...column,
                meta: { ...column.meta, emptyValue: { name: "", phone: "" } },
              }
            : column,
        ),
      });

      act(() => {
        table.clearCells([{ rowId: "1", columnId: "sponsor" }]);
      });

      expect(getValue("1", "sponsor")).toEqual({ name: "", phone: "" });
    });

    it("clears an editor column without emptyValue to null", () => {
      const { getValue, table } = renderDataGrid({
        columns: sponsorColumns.map((column) =>
          column.id === "sponsor"
            ? { ...column, meta: { editor: SponsorEditor } }
            : column,
        ),
      });

      act(() => {
        table.clearCells([{ rowId: "1", columnId: "sponsor" }]);
      });

      expect(getValue("1", "sponsor")).toBeNull();
    });
  });

  describe("live updates", () => {
    it("shows batched updates before and after the commit", async () => {
      const { getCell, table } = renderDataGrid();

      act(() => {
        table.updateCells(
          [
            { rowId: "2", columnId: "name", value: "Batch One" },
            { rowId: "2", columnId: "age", value: 31 },
            { rowId: "2", columnId: "stance", value: "goofy" },
          ],
          { batch: true },
        );
      });
      await waitFrames();

      expect(getCell("2", "name").textContent).toBe("Batch One");
      expect(getCell("2", "age").textContent).toBe("31");
      expect(getCell("2", "stance").textContent).toBe("Goofy");

      act(() => {
        table.updateCells(
          [
            { rowId: "2", columnId: "name", value: "Batch Two" },
            { rowId: "2", columnId: "age", value: 32 },
          ],
          { batch: true },
        );
      });
      await waitFrames();

      expect(getCell("2", "name").textContent).toBe("Batch Two");
      expect(getCell("2", "age").textContent).toBe("32");

      await act(() => new Promise((resolve) => setTimeout(resolve, 1500)));

      expect(getCell("2", "name").textContent).toBe("Batch Two");
      expect(table.getCoreRowModel().rowsById["2"]?.original.name).toBe(
        "Batch Two",
      );
    });

    it("shows direct updates", () => {
      const { getCell, table } = renderDataGrid();

      act(() => {
        table.updateCells({ rowId: "3", columnId: "name", value: "Direct" });
      });

      expect(getCell("3", "name").textContent).toBe("Direct");
    });

    it("shows the new row's value when a cell is reused for another row", () => {
      const { container, rerenderRows } = renderDataGrid();

      act(() => {
        rerenderRows(skaters.slice(1));
      });

      const firstRowName = container.querySelector(
        '[role="row"][aria-rowindex="2"] [data-column-id="name"]',
      );
      expect(firstRowName?.textContent).toBe("Rodney Mullen");
    });
  });

  describe("rows rendered again after an update", () => {
    function renderUpdatedGrid(
      updates: Partial<Skater>,
      options?: GridOptions,
    ) {
      const grid = renderDataGrid({
        ...options,
        columns: sponsorColumns,
        onDataChange: (rows) => grid.rerenderRows(rows),
      });
      act(() => {
        grid.table.updateCells({ rowId: "1", values: updates });
      });
      act(() => grid.table.setColumnVisibility({ sponsor: false }));
      return grid;
    }

    it.each<[keyof Skater, unknown]>([
      ["name", "Pasted"],
      ["website", "https://pasted.com"],
      ["age", 21],
      ["bio", "Pasted bio"],
      ["isPro", false],
      ["stance", "regular"],
      ["tricks", ["kickflip"]],
      ["joined", "2025-03-04"],
      ["sponsor", { name: "Pasted", phone: "555-0199" }],
    ])("shows the restored %s after undo", (columnId, value) => {
      const grid = renderDataGrid({
        columns: sponsorColumns,
        onDataChange: (rows) => grid.rerenderRows(rows),
      });
      const getShown = () => {
        const cell = grid.getCell("1", columnId);
        const checkbox = cell.querySelector('[role="checkbox"]');
        return checkbox?.getAttribute("aria-checked") ?? cell.textContent;
      };
      const before = getShown();
      act(() => {
        grid.table.updateCells({ rowId: "1", columnId, value });
      });
      const updated = getShown();
      expect(updated).not.toBe(before);
      act(() => grid.table.setColumnVisibility({ media: false }));

      act(() => void grid.table.undo());
      expect(getShown()).toBe(before);

      act(() => grid.table.setColumnVisibility({}));
      act(() => void grid.table.redo());
      expect(getShown()).toBe(updated);
    });

    it("shows an undone value that the app puts back", () => {
      const grid = renderUpdatedGrid({ name: "Pasted" });
      act(() => void grid.table.undo());

      grid.rerenderRows(
        skaters.map((skater) =>
          skater.id === "1" ? { ...skater, name: "Pasted" } : skater,
        ),
      );

      expect(grid.getCell("1", "name").textContent).toBe("Pasted");
    });

    it("restores long text on Escape after another cell in the row changes", () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        const grid = renderDataGrid({
          onDataChange: (rows) => grid.rerenderRows(rows),
        });
        grid.focus("1", "bio");
        press(grid.getCell("1", "bio"), "Enter");
        grid.rerenderRows(
          skaters.map((skater) =>
            skater.id === "1" ? { ...skater, name: "Changed" } : skater,
          ),
        );
        fireEvent.change(getTextarea(), { target: { value: "Typo" } });
        act(() => {
          vi.advanceTimersByTime(400);
        });
        expect(grid.getValue("1", "bio")).toBe("Typo");

        press(getTextarea(), "Escape");
        expect(grid.getValue("1", "bio")).toBe("Landed the 900");
      } finally {
        vi.useRealTimers();
      }
    });

    it("doesn't bring back undone files on the next upload", async () => {
      const file = {
        size: 1,
        type: "application/pdf",
        url: "https://cdn.test",
      };
      const grid = renderUpdatedGrid(
        { media: [{ ...file, id: "undone", name: "undone.pdf" }] },
        { uploadFiles: async () => [{ ...file, id: "new", name: "new.pdf" }] },
      );
      act(() => void grid.table.undo());

      await act(async () => {
        fireEvent.drop(grid.getCell("1", "media"), {
          dataTransfer: { files: [new File(["a"], "new.pdf")] },
        });
      });

      expect(grid.getValue("1", "media")).toEqual([
        expect.objectContaining({ id: "new" }),
      ]);
    });
  });

  describe("select column", () => {
    function getSelectColumns(): ColumnDef<DataGridFeatures, Skater>[] {
      return [
        currentBase.getDataGridSelectColumn<Skater>({ enableRowMarkers: true }),
        ...columns.slice(0, 1),
      ];
    }

    function getRowCheckbox(container: HTMLElement, rowId: string) {
      const checkbox = container.querySelector<HTMLElement>(
        `[data-row-id="${rowId}"][data-column-id="select"] [role="checkbox"]`,
      );
      if (!checkbox) throw new Error(`No checkbox for ${rowId}`);
      return checkbox;
    }

    it("highlights a cell that Ctrl+click adds while a row is checked", () => {
      const { getCell, table } = renderDataGrid({
        columns: [
          currentBase.getDataGridSelectColumn<Skater>(),
          ...columns.slice(0, 2),
        ],
      });
      const isSelected = (rowId: string, columnId: string) =>
        getCell(rowId, columnId).getAttribute("aria-selected") === "true";
      act(() => {
        table.getCoreRowModel().rowsById["1"]?.toggleSelected(true);
      });

      clickCell(getCell("3", "name"), { ctrlKey: true });
      expect(isSelected("3", "name")).toBe(true);
      expect(isSelected("3", "website")).toBe(false);
      expect(isSelected("2", "name")).toBe(false);
      expect(isSelected("1", "name")).toBe(true);
      expect(table.atoms.rowSelection.get()).toEqual({ "1": true });

      clickCell(getCell("3", "name"), { ctrlKey: true });
      expect(isSelected("3", "name")).toBe(false);
      expect(isSelected("1", "name")).toBe(true);
    });

    it("clears the cells that look selected while a row is checked", () => {
      const { getCell, getValue, table } = renderDataGrid({
        columns: [
          currentBase.getDataGridSelectColumn<Skater>(),
          ...columns.slice(0, 2),
        ],
      });
      act(() => {
        table.getCoreRowModel().rowsById["1"]?.toggleSelected(true);
      });
      clickCell(getCell("3", "name"), { ctrlKey: true });
      const selectedNames = ["1", "2", "3"].filter(
        (rowId) =>
          getCell(rowId, "name").getAttribute("aria-selected") === "true",
      );

      press(getCell("3", "name"), "Delete");

      expect(selectedNames).toEqual(["1", "3"]);
      expect(["1", "2", "3"].map((rowId) => getValue(rowId, "name"))).toEqual([
        "",
        "Rodney Mullen",
        "",
      ]);
    });

    it("follows selection changes from the API", () => {
      const { container, table } = renderDataGrid({
        columns: getSelectColumns(),
      });

      act(() => {
        table.getCoreRowModel().rowsById["2"]?.toggleSelected(true);
      });
      expect(getRowCheckbox(container, "2").getAttribute("aria-checked")).toBe(
        "true",
      );

      act(() => {
        table.getCoreRowModel().rowsById["2"]?.toggleSelected(false);
      });
      expect(getRowCheckbox(container, "2").getAttribute("aria-checked")).toBe(
        "false",
      );
    });

    it("selects a row on click", () => {
      const { container, table } = renderDataGrid({
        columns: getSelectColumns(),
      });

      act(() => {
        fireEvent.click(getRowCheckbox(container, "3"));
      });

      expect(table.getCoreRowModel().rowsById["3"]?.getIsSelected()).toBe(true);
      expect(getRowCheckbox(container, "3").getAttribute("aria-checked")).toBe(
        "true",
      );
    });

    it("renumbers row markers after sorting", () => {
      const { container, table } = renderDataGrid({
        columns: getSelectColumns(),
      });

      act(() => {
        table.setSorting([{ id: "name", desc: false }]);
      });

      expect(getRowCheckbox(container, "1").getAttribute("aria-label")).toBe(
        "Select row 3",
      );
      expect(
        getRowCheckbox(container, "1")
          .closest('[role="row"]')
          ?.getAttribute("aria-rowindex"),
      ).toBe("4");
    });
  });
});

function getSponsor(value: unknown): Sponsor | null {
  if (!value || typeof value !== "object") return null;
  const { name, phone } = value as Record<string, unknown>;
  return typeof name === "string" && typeof phone === "string"
    ? { name, phone }
    : null;
}

function formatSponsor(value: unknown) {
  const sponsor = getSponsor(value);
  return sponsor ? `${sponsor.name}, ${sponsor.phone}` : "";
}

function parseSponsor(text: string) {
  if (!text) return null;
  const [name, phone] = text.split(", ");
  return name && phone ? { name, phone } : undefined;
}

function getSponsorInput(field: "name" | "phone") {
  return screen.getByRole("textbox", { name: `Sponsor ${field}` });
}

async function pressOutside() {
  await wait(0);
  act(() => {
    fireEvent.pointerDown(document.body);
    fireEvent.pointerUp(document.body);
    fireEvent.click(document.body);
  });
  await wait(0);
}

function changeInput(input: HTMLElement, value: string) {
  act(() => {
    fireEvent.change(input, { target: { value } });
  });
}

function renderDataGrid({
  data = skaters,
  columns: gridColumns = columns,
  ...options
}: GridOptions = {}) {
  const { DataGrid, useDataGrid, Wrapper } = currentBase;
  const gridRef: {
    current?: ReturnType<typeof useRadixDataGrid<Skater>>;
  } = {};

  let currentRows = data;
  let currentColumns = gridColumns;

  function Harness({
    rows,
    columns: harnessColumns,
  }: {
    rows: Skater[];
    columns: ColumnDef<DataGridFeatures, Skater>[];
  }) {
    const dataGrid = useDataGrid({
      data: rows,
      columns: harnessColumns,
      getRowId: (row) => row.id,
      ...options,
    });
    gridRef.current = dataGrid;
    return <DataGrid {...dataGrid} />;
  }

  const view = render(<Harness rows={data} columns={gridColumns} />, {
    wrapper: Wrapper,
  });
  const rendered = gridRef.current?.table;
  if (!rendered) throw new Error("Grid did not render");
  const table = rendered;

  function getCell(rowId: string, columnId: string) {
    const cell = view.container.querySelector<HTMLElement>(
      `[data-slot="data-grid-cell"][data-row-id="${rowId}"][data-column-id="${columnId}"]`,
    );
    if (!cell) throw new Error(`No cell ${rowId}/${columnId}`);
    return cell;
  }

  function getValue(rowId: string, columnId: keyof Skater) {
    return table.getCoreRowModel().rowsById[rowId]?.original[columnId];
  }

  function focus(rowId: string, columnId: string) {
    act(() => {
      table.setFocusedCell(rowId, columnId);
    });
  }

  function rerenderRows(rows: Skater[]) {
    currentRows = rows;
    view.rerender(<Harness rows={rows} columns={currentColumns} />);
  }

  function rerenderColumns(nextColumns: ColumnDef<DataGridFeatures, Skater>[]) {
    currentColumns = nextColumns;
    view.rerender(<Harness rows={currentRows} columns={nextColumns} />);
  }

  return {
    ...view,
    table,
    getCell,
    getValue,
    focus,
    rerenderRows,
    rerenderColumns,
  };
}

function press(
  target: Element | null | undefined,
  key: string,
  init: KeyboardEventInit = {},
) {
  if (!target) throw new Error(`No target for ${key}`);
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

function getEditable(cell: HTMLElement) {
  const editable = cell.querySelector<HTMLElement>(
    '[data-slot="data-grid-cell-content"]',
  );
  if (!editable) throw new Error("No editable content");
  return editable;
}

function typeText(editable: HTMLElement, text: string) {
  act(() => {
    editable.textContent = text;
    editable.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function getInput(cell: HTMLElement) {
  const input = cell.querySelector<HTMLInputElement>("input");
  if (!input) throw new Error("No input");
  return input;
}

function getTextarea() {
  const textarea = document.querySelector<HTMLTextAreaElement>("textarea");
  if (!textarea) throw new Error("No textarea");
  return textarea;
}

function getCalendarDay(name: RegExp) {
  return (
    screen.queryByRole("button", { name }) ??
    screen.getByRole("gridcell", { name })
  );
}

async function wait(ms: number) {
  await act(() => new Promise((resolve) => setTimeout(resolve, ms)));
}

function clickCell(cell: HTMLElement, init: MouseEventInit = {}) {
  for (const fire of [
    fireEvent.mouseDown,
    fireEvent.mouseUp,
    fireEvent.click,
  ]) {
    act(() => {
      fire(cell, { button: 0, ...init });
    });
  }
}

function getCheckbox(cell: HTMLElement) {
  const checkbox = cell.querySelector<HTMLElement>('[role="checkbox"]');
  if (!checkbox) throw new Error("No checkbox");
  return checkbox;
}

async function waitFrames(count = 2) {
  for (let index = 0; index < count; index++) {
    await act(
      () =>
        new Promise((resolve) => requestAnimationFrame(() => resolve(null))),
    );
  }
}

function UiSdkTooltipProvider({ children }: { children: React.ReactNode }) {
  return children;
}

function SponsorEditor({
  value,
  onValueChange,
  onCommit,
  onCancel,
}: CellEditorProps) {
  const sponsor = getSponsor(value) ?? { name: "", phone: "" };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onCommit();
      }}
    >
      <input
        aria-label="Sponsor name"
        value={sponsor.name}
        onChange={(event) =>
          onValueChange({ ...sponsor, name: event.target.value })
        }
      />
      <input
        aria-label="Sponsor phone"
        value={sponsor.phone}
        onChange={(event) =>
          onValueChange({ ...sponsor, phone: event.target.value })
        }
      />
      <button type="submit">Save</button>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
    </form>
  );
}
