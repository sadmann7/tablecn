import type { ColumnDef } from "@tanstack/react-table";

import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { DataGridColumnHeader as BaseDataGridColumnHeader } from "@/registry/bases/base/components/data-grid/data-grid-column-header";
import { DataGridFilterMenu as BaseDataGridFilterMenu } from "@/registry/bases/base/components/data-grid/data-grid-filter-menu";
import { DataGridSortMenu as BaseDataGridSortMenu } from "@/registry/bases/base/components/data-grid/data-grid-sort-menu";
import { useDataGrid as useBaseDataGrid } from "@/registry/bases/base/hooks/use-data-grid";
import { DataGridColumnHeader as RadixDataGridColumnHeader } from "@/registry/bases/radix/components/data-grid/data-grid-column-header";
import { DataGridFilterMenu as RadixDataGridFilterMenu } from "@/registry/bases/radix/components/data-grid/data-grid-filter-menu";
import { DataGridSortMenu as RadixDataGridSortMenu } from "@/registry/bases/radix/components/data-grid/data-grid-sort-menu";
import { useDataGrid as useRadixDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";
import { TooltipProvider } from "@/registry/bases/radix/ui/tooltip";
import { DataGridColumnHeader as UiSdkDataGridColumnHeader } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-column-header";
import { DataGridFilterMenu as UiSdkDataGridFilterMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-filter-menu";
import { DataGridSortMenu as UiSdkDataGridSortMenu } from "@/registry/bases/ui-sdk/components/data-grid/data-grid-sort-menu";
import { useDataGrid as useUiSdkDataGrid } from "@/registry/bases/ui-sdk/hooks/use-data-grid";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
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
}

const bases = [
  [
    "radix",
    RadixDataGridFilterMenu,
    RadixDataGridSortMenu,
    RadixDataGridColumnHeader,
    useRadixDataGrid,
    (trigger: HTMLElement) => fireEvent.keyDown(trigger, { key: "Enter" }),
  ],
  [
    "base",
    BaseDataGridFilterMenu,
    BaseDataGridSortMenu,
    BaseDataGridColumnHeader,
    useBaseDataGrid,
    (trigger: HTMLElement) => fireEvent.click(trigger),
  ],
  [
    "ui-sdk",
    UiSdkDataGridFilterMenu,
    UiSdkDataGridSortMenu,
    UiSdkDataGridColumnHeader,
    useUiSdkDataGrid,
    (trigger: HTMLElement) => fireEvent.click(trigger),
  ],
] as const;

describe.each(bases)(
  "data grid menus (%s)",
  (
    _,
    DataGridFilterMenu,
    DataGridSortMenu,
    DataGridColumnHeader,
    useDataGrid,
    openMenu,
  ) => {
    it("shows the filter operator label", () => {
      function Grid() {
        const { table } = useDataGrid({
          data,
          columns,
          initialState: {
            columnFilters: [
              {
                id: "name",
                value: { operator: "notContains", value: "Tony" },
              },
            ],
          },
        });

        return <DataGridFilterMenu table={table} />;
      }

      render(<Grid />);
      fireEvent.click(screen.getByRole("button", { name: /filter/i }));

      expect(
        screen.getByLabelText("Name filter operator").textContent,
      ).toContain("Does not contain");
    });

    it.each(["ltr", "rtl"] as const)(
      "pins columns next to the scrolling region in %s",
      (dir) => {
        const { result } = renderHook(() =>
          useDataGrid({
            data,
            dir,
            columns: [
              { id: "select" },
              ...columns,
              { id: "age", header: "Age" },
              { id: "email", header: "Email" },
              { id: "contact", header: "Emergency Contact" },
              { id: "actions" },
            ],
            initialState: {
              columnPinning: { start: ["select"], end: ["actions"] },
            },
          }),
        );
        const { table } = result.current;
        const end = dir === "rtl" ? "left" : "right";
        const start = dir === "rtl" ? "right" : "left";

        function pin(id: string, side: string) {
          const header = table
            .getHeaderGroups()[0]
            ?.headers.find((item) => item.column.id === id);
          if (!header) throw new Error("Missing header");
          const view = render(
            <DataGridColumnHeader table={table} header={header} />,
            { wrapper: TooltipProvider },
          );
          openMenu(screen.getByRole("button"));
          fireEvent.click(screen.getByText(`Pin to ${side}`));
          view.unmount();
        }

        const pinning = table.atoms.columnPinning;
        pin("name", end);
        expect(pinning.get().end).toEqual(["name", "actions"]);
        pin("age", end);
        expect(pinning.get().end).toEqual(["age", "name", "actions"]);
        pin("email", start);
        pin("contact", start);
        expect(pinning.get().start).toEqual(["select", "email", "contact"]);
        pin("email", end);
        expect(pinning.get()).toEqual({
          start: ["select", "contact"],
          end: ["email", "age", "name", "actions"],
        });
      },
    );

    it("puts the column first when its header sort is chosen", () => {
      const { result } = renderHook(() =>
        useDataGrid({
          data,
          columns: [
            ...columns,
            {
              id: "id",
              accessorKey: "id",
              header: "ID",
              meta: { label: "ID", variant: "text" },
            },
          ],
          initialState: {
            sorting: [
              { id: "name", desc: true },
              { id: "id", desc: true },
            ],
          },
        }),
      );
      const { table } = result.current;
      const header = table
        .getHeaderGroups()[0]
        ?.headers.find((item) => item.column.id === "id");
      if (!header) throw new Error("Missing header");

      render(<DataGridColumnHeader table={table} header={header} />, {
        wrapper: TooltipProvider,
      });
      openMenu(screen.getByRole("button", { name: "ID" }));
      fireEvent.click(screen.getByText("Sort ascending"));

      expect(result.current.table.store.state.sorting).toEqual([
        { id: "id", desc: false },
        { id: "name", desc: true },
      ]);
    });

    it.each([
      ["Sort ascending", "click"],
      ["Sort descending", "click"],
      ["Hide column", "click"],
      ["Sort ascending", "Enter"],
      ["Sort ascending", "Space"],
    ])(
      "closes the header menu and focuses the header once %s is chosen with %s",
      async (name, input) => {
        const { result } = renderHook(() => useDataGrid({ data, columns }));
        const { table } = result.current;
        const header = table.getHeaderGroups()[0]?.headers[0];
        if (!header) throw new Error("Missing header");

        render(<DataGridColumnHeader table={table} header={header} />, {
          wrapper: TooltipProvider,
        });
        const trigger = screen.getByRole("button", { name: "Name" });
        act(() => trigger.focus());
        openMenu(trigger);

        const item = (await screen.findByText(name)).closest<HTMLElement>(
          "[role^=menuitem]",
        );
        if (!item) throw new Error("Missing menu item");
        if (input === "click") {
          fireEvent.click(item);
        } else {
          const key = input === "Space" ? " " : input;
          act(() => item.focus());
          fireEvent.keyDown(item, { key, code: input });
          fireEvent.keyUp(item, { key, code: input });
        }

        await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(trigger));
        if (name === "Hide column") {
          expect(header.column.getIsVisible()).toBe(false);
        } else {
          expect(header.column.getIsSorted()).toBe(
            name === "Sort ascending" ? "asc" : "desc",
          );
        }
      },
    );

    it.each([
      [false, "Asc"],
      [true, "Desc"],
    ])("shows the sort direction label when desc is %s", (desc, label) => {
      function Grid() {
        const { table } = useDataGrid({
          data,
          columns,
          initialState: { sorting: [{ id: "name", desc }] },
        });

        return <DataGridSortMenu table={table} />;
      }

      render(<Grid />);
      fireEvent.click(screen.getByRole("button", { name: /sort/i }));

      expect(
        screen.getByLabelText("Name sort direction").textContent,
      ).toContain(label);
    });

    it.each([
      ["sort", "Reorder Name sort"],
      ["filter", "Reorder Name filter"],
    ])(
      "keeps the %s menu open when Escape cancels a drag",
      async (menu, handleLabel) => {
        function Grid() {
          const { table } = useDataGrid({
            data,
            columns,
            initialState: {
              sorting: [{ id: "name", desc: false }],
              columnFilters: [
                { id: "name", value: { operator: "contains", value: "Tony" } },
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

        const handle = screen.getByLabelText(handleLabel);
        handle.focus();
        await pressKey(handle, " ", "Space");
        expect(handle.hasAttribute("data-dragging")).toBe(true);

        await pressKey(handle, "Escape");
        expect(
          screen.getByLabelText(handleLabel).hasAttribute("data-dragging"),
        ).toBe(false);

        await pressKey(screen.getByLabelText(handleLabel), "Escape");
        expect(screen.queryByLabelText(handleLabel)).toBeNull();
      },
    );
  },
);

const data: Skater[] = [
  { id: "1", name: "Tony Hawk" },
  { id: "2", name: "Rodney Mullen" },
];

const columns: ColumnDef<DataGridFeatures, Skater>[] = [
  {
    id: "name",
    accessorKey: "name",
    header: "Name",
    meta: { label: "Name", variant: "text" },
  },
];

async function pressKey(element: Element, key: string, code = key) {
  await act(async () => {
    fireEvent.keyDown(element, { key, code });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}
