import { createColumnHelper, useTable } from "@tanstack/react-table";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  type DataTableFeatures,
  dataTableFeatures,
} from "@/lib/data-table-features";
import { DataTableColumnHeader as AriaDataTableColumnHeader } from "@/registry/bases/aria/components/data-table/data-table-column-header";
import { DataTableColumnHeader as BaseDataTableColumnHeader } from "@/registry/bases/base/components/data-table/data-table-column-header";
import { DataTableColumnHeader as RadixDataTableColumnHeader } from "@/registry/bases/radix/components/data-table/data-table-column-header";
import { DataTableColumnHeader as UiSdkDataTableColumnHeader } from "@/registry/bases/ui-sdk/components/data-table/data-table-column-header";

interface Task {
  code: string;
  createdAt: string;
}

const columnHelper = createColumnHelper<DataTableFeatures, Task>();

const columns = columnHelper.columns([
  columnHelper.accessor("code", { meta: { label: "Task" } }),
  columnHelper.accessor("createdAt", {}),
]);

const data: Task[] = [];

const bases = [
  [
    "radix",
    RadixDataTableColumnHeader,
    (trigger: HTMLElement) => fireEvent.keyDown(trigger, { key: "Enter" }),
  ],
  [
    "base",
    BaseDataTableColumnHeader,
    (trigger: HTMLElement) => fireEvent.click(trigger),
  ],
  [
    "ui-sdk",
    UiSdkDataTableColumnHeader,
    (trigger: HTMLElement) => fireEvent.click(trigger),
  ],
  [
    "aria",
    AriaDataTableColumnHeader,
    (trigger: HTMLElement) => fireEvent.click(trigger),
  ],
] as const;

describe.each(bases)(
  "%s DataTableColumnHeader",
  (_base, DataTableColumnHeader, openMenu) => {
    it.each([
      [
        "puts the column first when its sort is chosen",
        {},
        [
          { id: "code", desc: false },
          { id: "createdAt", desc: true },
        ],
      ],
      [
        "replaces the sort when multi sort is off",
        { enableMultiSort: false },
        [{ id: "code", desc: false }],
      ],
      [
        "keeps the sort within the max sort count",
        { maxMultiSortColCount: 1 },
        [{ id: "code", desc: false }],
      ],
    ])("%s", (_name, options, expected) => {
      const { result } = renderHook(() =>
        useTable({
          features: dataTableFeatures,
          columns,
          data,
          initialState: {
            sorting: [
              { id: "createdAt", desc: true },
              { id: "code", desc: true },
            ],
          },
          ...options,
        }),
      );
      const code = result.current.getColumn("code");
      if (!code) throw new Error("Missing column");

      render(<DataTableColumnHeader column={code} />);
      openMenu(screen.getByRole("button", { name: "Task" }));
      fireEvent.click(screen.getByText("Asc"));

      expect(result.current.store.state.sorting).toEqual(expected);
    });

    it("labels the header from the column meta, then the column id", () => {
      const { result } = renderHook(() =>
        useTable({ features: dataTableFeatures, columns, data }),
      );
      const [code, createdAt] = result.current.getAllColumns();
      if (!code || !createdAt) throw new Error("Missing column");

      render(
        <>
          <DataTableColumnHeader column={code} />
          <DataTableColumnHeader column={createdAt} />
          <DataTableColumnHeader column={code} label="Code" />
        </>,
      );

      expect(screen.getByText("Task")).toBeDefined();
      expect(screen.getByText("createdAt")).toBeDefined();
      expect(screen.getByText("Code")).toBeDefined();
    });

    it("expands the trigger max width to offset its start margin", () => {
      const { result } = renderHook(() =>
        useTable({ features: dataTableFeatures, columns, data }),
      );
      const code = result.current.getColumn("code");
      if (!code) throw new Error("Missing column");

      render(<DataTableColumnHeader column={code} />);
      const trigger = screen.getByRole("button", { name: "Task" });

      expect(trigger.className).toContain("-ms-1.5");
      expect(trigger.className).toContain(
        "max-w-[calc(100%+(--spacing(1.5)))]",
      );
    });

    it.each([
      ["Asc", "click"],
      ["Desc", "click"],
      ["Hide", "click"],
      ["Asc", "Enter"],
      ["Asc", "Space"],
    ])(
      "closes the menu and focuses the header once %s is chosen with %s",
      async (name, input) => {
        const { result } = renderHook(() =>
          useTable({ features: dataTableFeatures, columns, data }),
        );
        const code = result.current.getColumn("code");
        if (!code) throw new Error("Missing column");

        render(<DataTableColumnHeader column={code} />);
        const trigger = screen.getByRole("button", { name: "Task" });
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
        if (name === "Hide") expect(code.getIsVisible()).toBe(false);
        else expect(code.getIsSorted()).toBe(name.toLowerCase());
      },
    );
  },
);
