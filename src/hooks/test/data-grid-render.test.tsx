import type { ColumnDef } from "@tanstack/react-table";

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

import { insertTextAtSelection } from "@/lib/data-grid-utils";
import { DataGrid } from "@/registry/bases/radix/components/data-grid/data-grid";
import { getDataGridActionsColumn } from "@/registry/bases/radix/components/data-grid/data-grid-actions-column";
import { getDataGridSelectColumn } from "@/registry/bases/radix/components/data-grid/data-grid-select-column";
import {
  useDataGrid,
  type UseDataGridProps,
} from "@/registry/bases/radix/hooks/use-data-grid";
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

interface TestData {
  id: string;
  name: string;
  trick: string;
}

const testData: TestData[] = [
  { id: "1", name: "Tony Hawk", trick: "900" },
  { id: "2", name: "Rodney Mullen", trick: "Kickflip" },
  { id: "3", name: "Nyjah Huston", trick: "Switch Heel" },
];

const testColumns: ColumnDef<DataGridFeatures, TestData>[] = [
  { id: "name", accessorKey: "name", header: "Name" },
  { id: "trick", accessorKey: "trick", header: "Trick" },
];

describe("DataGrid rendering", () => {
  beforeEach(() => {
    // The virtualizer only renders rows once its scroll element has a size.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      toJSON: () => ({}),
    });
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(800);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("gives custom headers their own hooks and renders memo headers", () => {
    function CountHeader({ label }: { label: string }) {
      const [count] = React.useState(1);
      return <span>{`${label} ${count}`}</span>;
    }
    const MemoHeader = React.memo(function MemoHeader() {
      return <span>memo header</span>;
    });
    const columns: ColumnDef<DataGridFeatures, TestData>[] = [
      {
        id: "name",
        accessorKey: "name",
        header: function NameHeader() {
          const [label] = React.useState("Name");
          return <CountHeader label={label} />;
        },
      },
      {
        id: "trick",
        accessorKey: "trick",
        header: function TrickHeader() {
          const [label] = React.useState("Trick");
          React.useMemo(() => label, [label]);
          return <CountHeader label={label} />;
        },
      },
      { id: "id", accessorKey: "id", header: MemoHeader },
    ];

    const { container, table } = renderDataGrid(columns);
    const headerText = () =>
      Array.from(
        container.querySelectorAll('[data-slot="data-grid-header-cell"]'),
        (header) => header.textContent,
      );

    expect(headerText()).toEqual(["Name 1", "Trick 1", "memo header"]);

    act(() => {
      table.getColumn("name")?.toggleVisibility(false);
    });

    expect(headerText()).toEqual(["Trick 1", "memo header"]);
  });

  it("remounts a cell when its column's renderer changes", () => {
    function Harness({
      columns,
    }: {
      columns: ColumnDef<DataGridFeatures, TestData>[];
    }) {
      const dataGrid = useDataGrid({
        data: testData,
        columns,
        getRowId: (row) => row.id,
      });
      return <DataGrid {...dataGrid} />;
    }

    const compact: ColumnDef<DataGridFeatures, TestData>[] = [
      {
        id: "name",
        accessorKey: "name",
        cell: function CompactCell({ getValue }) {
          return <span>{String(getValue())}</span>;
        },
      },
    ];
    const detailed: ColumnDef<DataGridFeatures, TestData>[] = [
      {
        id: "name",
        accessorKey: "name",
        cell: function DetailedCell({ row }) {
          const [prefix] = React.useState("Rider");
          const label = React.useMemo(
            () => `${prefix}: ${row.original.name}`,
            [prefix, row.original.name],
          );
          return <span>{label}</span>;
        },
      },
    ];

    const { container, rerender } = render(<Harness columns={compact} />);
    expect(getCellWrapper(container, "1", "name")?.textContent).toBe(
      "Tony Hawk",
    );

    rerender(<Harness columns={detailed} />);
    expect(getCellWrapper(container, "1", "name")?.textContent).toBe(
      "Rider: Tony Hawk",
    );
  });

  it("labels row action triggers by default or with getAriaLabel", () => {
    const { rerender } = render(<></>);

    function Grid({
      getAriaLabel,
    }: {
      getAriaLabel?: (row: { original: TestData }) => string;
    }) {
      const columns = React.useMemo<ColumnDef<DataGridFeatures, TestData>[]>(
        () => [
          ...testColumns,
          getDataGridActionsColumn<TestData>({
            actions: () => null,
            getAriaLabel,
          }),
        ],
        [getAriaLabel],
      );
      const dataGrid = useDataGrid({
        data: testData,
        columns,
        getRowId: (row) => row.id,
      });
      return <DataGrid {...dataGrid} />;
    }

    rerender(<Grid />);
    expect(
      screen.getByRole("button", { name: "Open actions for row 1" }),
    ).not.toBeNull();

    rerender(
      <Grid getAriaLabel={(row) => `Open actions for ${row.original.name}`} />,
    );
    expect(
      screen.getByRole("button", { name: "Open actions for Tony Hawk" }),
    ).not.toBeNull();
  });

  it("renders cells that are memo or forwardRef components", () => {
    type CellProps = { row: { original: TestData } };
    const MemoCell = React.memo(function MemoCell({ row }: CellProps) {
      return <span>memo {row.original.name}</span>;
    });
    const ForwardRefCell = React.forwardRef<HTMLSpanElement, CellProps>(
      function ForwardRefCell({ row }, ref) {
        return <span ref={ref}>ref {row.original.trick}</span>;
      },
    );
    const columns: ColumnDef<DataGridFeatures, TestData>[] = [
      { id: "memo", accessorKey: "name", cell: MemoCell },
      { id: "forwardRef", accessorKey: "trick", cell: ForwardRefCell },
    ];

    const { container } = renderDataGrid(columns);

    expect(getCellWrapper(container, "1", "memo")?.textContent).toBe(
      "memo Tony Hawk",
    );
    expect(getCellWrapper(container, "1", "forwardRef")?.textContent).toBe(
      "ref 900",
    );
  });

  it("re-renders cells whose value comes from an accessor or another field", () => {
    const columns: ColumnDef<DataGridFeatures, TestData>[] = [
      {
        id: "label",
        accessorFn: (row) => `${row.name} (${row.trick})`,
        header: "Label",
      },
      {
        id: "summary",
        accessorKey: "name",
        header: "Summary",
        cell: ({ row }) => `Trick: ${row.original.trick}`,
      },
    ];
    function Harness({ data }: { data: TestData[] }) {
      const dataGrid = useDataGrid({
        data,
        columns,
        getRowId: (row) => row.id,
      });
      return <DataGrid {...dataGrid} />;
    }

    const { container, rerender } = render(<Harness data={testData} />);
    expect(getCellWrapper(container, "1", "label")?.textContent).toBe(
      "Tony Hawk (900)",
    );
    expect(getCellWrapper(container, "1", "summary")?.textContent).toBe(
      "Trick: 900",
    );

    rerender(
      <Harness
        data={testData.map((row) =>
          row.id === "1" ? { ...row, trick: "Ollie" } : row,
        )}
      />,
    );

    expect(getCellWrapper(container, "1", "label")?.textContent).toBe(
      "Tony Hawk (Ollie)",
    );
    expect(getCellWrapper(container, "1", "summary")?.textContent).toBe(
      "Trick: Ollie",
    );
  });

  it("re-formats mounted number and date cells when the locale changes", () => {
    interface Payment {
      id: string;
      amount: number;
      paidOn: string;
    }
    const columns: ColumnDef<DataGridFeatures, Payment>[] = [
      {
        id: "amount",
        accessorKey: "amount",
        header: "Amount",
        meta: { label: "Amount", variant: "number" },
      },
      {
        id: "paidOn",
        accessorKey: "paidOn",
        header: "Paid on",
        meta: { label: "Paid on", variant: "date" },
      },
    ];
    const data: Payment[] = [{ id: "1", amount: 1234.5, paidOn: "2024-01-15" }];
    function Harness({ locale }: { locale: string }) {
      const dataGrid = useDataGrid({
        data,
        columns,
        getRowId: (row) => row.id,
        locale,
      });
      return (
        <TooltipProvider>
          <DataGrid {...dataGrid} />
        </TooltipProvider>
      );
    }

    const { container, rerender } = render(<Harness locale="en-US" />);
    expect(getCellWrapper(container, "1", "amount")?.textContent).toBe(
      "1,234.5",
    );
    expect(getCellWrapper(container, "1", "paidOn")?.textContent).toBe(
      "1/15/2024",
    );

    rerender(<Harness locale="de-DE" />);

    expect(getCellWrapper(container, "1", "amount")?.textContent).toBe(
      "1.234,5",
    );
    expect(getCellWrapper(container, "1", "paidOn")?.textContent).toBe(
      "15.1.2024",
    );
  });

  it("updates cells whose value comes from an accessor or another field through updateCells", () => {
    const { container, table } = renderDataGrid([
      { id: "trick", accessorKey: "trick", header: "Trick" },
      {
        id: "label",
        accessorFn: (row) => `${row.name} (${row.trick})`,
        header: "Label",
      },
      {
        id: "summary",
        accessorKey: "name",
        header: "Summary",
        cell: ({ row }) => `Trick: ${row.original.trick}`,
      },
    ]);

    act(() => {
      table.updateCells({ rowId: "1", columnId: "trick", value: "Ollie" });
    });

    expect(getCellWrapper(container, "1", "label")?.textContent).toBe(
      "Tony Hawk (Ollie)",
    );
    expect(getCellWrapper(container, "1", "summary")?.textContent).toBe(
      "Trick: Ollie",
    );
  });

  it("syncs a controlled textarea after inserting text at the caret", () => {
    function Editor() {
      const [value, setValue] = React.useState("900");
      const textareaRef = React.useRef<HTMLTextAreaElement>(null);

      return (
        <>
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
          <button
            type="button"
            onClick={() => {
              const textarea = textareaRef.current;
              if (!textarea) return;
              textarea.focus();
              textarea.setSelectionRange(
                textarea.value.length,
                textarea.value.length,
              );
              insertTextAtSelection(textarea, "x");
            }}
          >
            insert
          </button>
        </>
      );
    }

    render(<Editor />);

    act(() => {
      screen.getByRole("button", { name: "insert" }).click();
    });

    expect(screen.getByRole("textbox")).toHaveProperty("value", "900x");
  });

  it("names the grid from aria-label or aria-labelledby", () => {
    const { unmount } = renderDataGrid(testColumns, {
      gridProps: { "aria-label": "Skaters" },
    });
    expect(screen.getByRole("grid", { name: "Skaters" })).toBeDefined();
    expect(
      document.querySelector('[data-slot="data-grid-wrapper"][aria-label]'),
    ).toBeNull();
    unmount();

    render(<h2 id="grid-title">Pros</h2>);
    renderDataGrid(testColumns, {
      gridProps: { "aria-labelledby": "grid-title" },
    });
    const grid = screen.getByRole("grid", { name: "Pros" });
    expect(grid.getAttribute("aria-label")).toBeNull();
  });

  it("falls back to a generic grid name without a label", () => {
    const { unmount } = renderDataGrid();
    expect(screen.getByRole("grid", { name: "Data grid" })).toBeDefined();
    unmount();

    renderDataGrid(testColumns, {
      gridProps: { "aria-label": "", "aria-labelledby": "" },
    });
    expect(screen.getByRole("grid", { name: "Data grid" })).toBeDefined();
  });

  it("describes the grid from aria-describedby", () => {
    render(<p id="grid-hint">Press Enter to edit.</p>);
    renderDataGrid(testColumns, {
      gridProps: { "aria-describedby": "grid-hint" },
    });
    expect(
      screen.getByRole("grid", { description: "Press Enter to edit." }),
    ).toBeDefined();
    expect(
      document.querySelector(
        '[data-slot="data-grid-wrapper"][aria-describedby]',
      ),
    ).toBeNull();
  });

  it("moves the focus highlight between rows without re-rendering the hook", () => {
    const { container, table, getHookRenderCount } = renderDataGrid();
    expect(getCellWrapper(container, "1", "name")).not.toBeNull();

    const renderCountBefore = getHookRenderCount();

    act(() => {
      table.setFocusedCell("1", "name");
    });

    expect(
      getCellWrapper(container, "1", "name")?.hasAttribute("data-focused"),
    ).toBe(true);

    act(() => {
      table.setFocusedCell("2", "trick");
    });

    expect(
      getCellWrapper(container, "1", "name")?.hasAttribute("data-focused"),
    ).toBe(false);
    expect(
      getCellWrapper(container, "2", "trick")?.hasAttribute("data-focused"),
    ).toBe(true);
    expect(getHookRenderCount()).toBe(renderCountBefore);
  });

  it("sizes the body and scrolls without re-rendering the hook", async () => {
    const { container, getHookRenderCount } = renderDataGrid();
    const grid = container.querySelector<HTMLElement>(
      '[data-slot="data-grid"]',
    );
    const body = container.querySelector<HTMLElement>(
      '[data-slot="data-grid-body"]',
    );
    expect(body?.style.height).toMatch(/^\d+px$/);

    const renderCountBefore = getHookRenderCount();

    await act(async () => {
      if (!grid) return;
      grid.scrollTop = 36;
      grid.dispatchEvent(new Event("scroll"));
    });

    expect(getHookRenderCount()).toBe(renderCountBefore);
  });

  it("only re-renders the row whose selection changed", () => {
    const rowRenderCounts = new Map<string, number>();
    const { table } = renderDataGrid([
      {
        id: "select",
        header: () => null,
        cell: ({ row }) => {
          rowRenderCounts.set(row.id, (rowRenderCounts.get(row.id) ?? 0) + 1);
          return null;
        },
      },
      ...testColumns,
    ]);
    const countsBefore = new Map(rowRenderCounts);

    act(() => {
      table.getRow("2").toggleSelected(true);
    });

    expect(rowRenderCounts.get("1")).toBe(countsBefore.get("1"));
    expect(rowRenderCounts.get("2")).toBeGreaterThan(
      countsBefore.get("2") ?? 0,
    );
    expect(rowRenderCounts.get("3")).toBe(countsBefore.get("3"));
  });

  it("highlights the pasted block after pasting from a single cell", async () => {
    vi.spyOn(navigator.clipboard, "readText").mockResolvedValue("A\tB\nC\tD");

    function Harness() {
      const [data, setData] = React.useState(testData);
      const dataGrid = useDataGrid({
        data,
        columns: testColumns,
        getRowId: (row) => row.id,
        enablePaste: true,
        onDataChange: setData,
      });
      tableRef.current = dataGrid.table;
      return <DataGrid {...dataGrid} />;
    }
    const tableRef: {
      current?: ReturnType<typeof useDataGrid<TestData>>["table"];
    } = {};

    const { container } = render(<Harness />);
    act(() => {
      tableRef.current?.setFocusedCell("1", "name");
    });
    await act(async () => {
      await tableRef.current?.pasteCells();
    });

    const selectedCells = Array.from(
      container.querySelectorAll<HTMLElement>(
        '[data-slot="data-grid-cell"][data-selected]',
      ),
      (cell) => `${cell.dataset.rowId}:${cell.dataset.columnId}`,
    );
    expect(selectedCells).toEqual(["1:name", "1:trick", "2:name", "2:trick"]);
  });

  it("indexes the first error per cell and preserves unchanged rows", () => {
    const first = { rowId: "2", columnId: "trick", message: "Unknown trick" };
    const second = { ...first, message: "Try again" };
    const other = { rowId: "1", columnId: "name", message: "Name taken" };
    const { table } = renderDataGrid(testColumns, {
      initialState: { cellErrors: [first, second, other] },
    });
    const cell = table.getRow("2").getAllCellsByColumnId().trick;
    const errors = table.getCellErrorsByRowId();
    expect(table.getCellErrorsByRowId()).toBe(errors);
    expect(cell?.getError()).toEqual(first);
    expect(table.getCellErrors()).toEqual([first, second, other]);

    act(() => table.setCellErrors((previous) => previous.slice(1)));
    expect(cell?.getError()).toEqual(second);
    expect(table.getCellErrorsByRowId().get("1")).toBe(errors.get("1"));
    expect(table.getCellErrorsByRowId().get("2")).not.toBe(errors.get("2"));

    act(() => table.setCellErrors([]));
    expect(cell?.getError()).toBeNull();
    expect(table.getCellErrorsByRowId().size).toBe(0);
  });

  it("describes invalid cells without changing their names or hiding presence", () => {
    const { container, table } = renderDataGrid();
    const error = { rowId: "2", columnId: "trick", message: "Unknown trick" };
    const cell = getCellWrapper(container, "2", "trick");
    expect(table.getCellErrors()).toEqual([]);
    act(() => {
      table.setCellPresence([{ ...error, name: "Rodney", color: "blue" }]);
      table.setCellErrors([error, { ...error, rowId: "1" }]);
    });

    expect(
      screen.getByRole("gridcell", {
        name: "Kickflip",
        description: error.message,
      }),
    ).toBe(cell);
    expect(cell?.getAttribute("aria-invalid")).toBe("true");
    expect(cell?.hasAttribute("data-invalid")).toBe(true);
    expect(cell?.title).toBe(error.message);
    expect(cell?.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(cell?.style.getPropertyValue("--tw-ring-color")).toBe("blue");
    expect(cell?.getAttribute("aria-describedby")).not.toBe(
      getCellWrapper(container, "1", "trick")?.getAttribute("aria-describedby"),
    );
    expect(
      getCellWrapper(container, "2", "name")?.hasAttribute("aria-invalid"),
    ).toBe(false);

    act(() => table.setCellErrors([{ ...error, message: "Try again" }]));
    expect(
      screen.getByRole("gridcell", {
        name: "Kickflip",
        description: "Try again",
      }),
    ).toBe(cell);
    act(() => table.getRow("2").getAllCellsByColumnId().trick?.startEditing());
    expect(cell?.hasAttribute("title")).toBe(false);
    expect(cell?.querySelector("svg")).toBeNull();
    expect(cell?.getAttribute("aria-invalid")).toBe("true");

    act(() => {
      table.stopEditing();
      table.setCellErrors([]);
    });
    expect(cell?.hasAttribute("aria-invalid")).toBe(false);
    expect(cell?.hasAttribute("aria-describedby")).toBe(false);
    expect(cell?.hasAttribute("data-invalid")).toBe(false);
    expect(cell?.textContent).toBe("Kickflip");
  });

  it("keeps errors separate from content written directly to the DOM", () => {
    const error = { rowId: "1", columnId: "name", message: "Name taken" };
    const { table, container } = renderDataGrid(
      [
        {
          id: "name",
          accessorKey: "name",
          meta: {
            writeCell(element, value) {
              element.textContent = typeof value === "string" ? value : "";
            },
          },
        },
      ],
      { initialState: { cellErrors: [error] } },
    );
    const cell = () => getCellWrapper(container, "1", "name");
    const description = () =>
      document.getElementById(cell()?.getAttribute("aria-describedby") ?? "");
    expect(description()?.textContent).toBe(error.message);
    act(() =>
      table.updateCells([{ rowId: "1", columnId: "name", value: "Tony" }]),
    );
    expect(cell()?.textContent).toContain("Tony");
    expect(description()?.textContent).toBe(error.message);
    act(() => table.setCellErrors([]));
    expect(cell()?.textContent).toBe("Tony");
  });

  it("refreshes custom renderers that read the cell error", () => {
    const { table, container } = renderDataGrid([
      {
        id: "name",
        accessorKey: "name",
        cell: ({ cell }) => (
          <strong>{cell.getError() ? "Invalid" : "Valid"}</strong>
        ),
      },
    ]);
    const content = () =>
      getCellWrapper(container, "1", "name")?.querySelector("strong")
        ?.textContent;
    expect(content()).toBe("Valid");
    act(() =>
      table.setCellErrors([
        { rowId: "1", columnId: "name", message: "Name taken" },
      ]),
    );
    expect(content()).toBe("Invalid");
  });

  it("outlines cells collaborators are on and only re-renders their rows", () => {
    const rowRenderCounts = new Map<string, number>();
    const { container, table } = renderDataGrid([
      {
        id: "select",
        header: () => null,
        cell: ({ row }) => {
          rowRenderCounts.set(row.id, (rowRenderCounts.get(row.id) ?? 0) + 1);
          return null;
        },
      },
      ...testColumns,
    ]);
    const countsBefore = new Map(rowRenderCounts);

    act(() => {
      table.setCellPresence([
        { rowId: "2", columnId: "trick", name: "Rodney", color: "#ff0000" },
      ]);
    });

    expect(
      table.getRow("2").getAllCellsByColumnId().trick?.getPresence(),
    ).toEqual({
      rowId: "2",
      columnId: "trick",
      name: "Rodney",
      color: "#ff0000",
    });
    expect(
      getCellWrapper(container, "2", "trick")?.style.getPropertyValue(
        "--tw-ring-color",
      ),
    ).toBe("#ff0000");
    expect(
      getCellWrapper(container, "2", "name")?.style.getPropertyValue(
        "--tw-ring-color",
      ),
    ).toBe("");
    expect(rowRenderCounts.get("1")).toBe(countsBefore.get("1"));
    expect(rowRenderCounts.get("3")).toBe(countsBefore.get("3"));

    act(() => {
      table.setCellPresence([]);
    });

    expect(
      getCellWrapper(container, "2", "trick")?.style.getPropertyValue(
        "--tw-ring-color",
      ),
    ).toBe("");
  });

  it("hides the focused cell while a column header has focus", () => {
    const { container, table } = renderDataGrid([
      getDataGridSelectColumn(),
      ...testColumns,
    ]);

    act(() => {
      table.getRow("1").toggleSelected(true);
    });

    expect(
      getCellWrapper(container, "1", "name")?.hasAttribute("data-focused"),
    ).toBe(true);

    const headerTrigger = container.querySelector<HTMLElement>(
      '[data-slot="data-grid-header-cell"][data-column-id="name"] button',
    );
    act(() => {
      headerTrigger?.focus();
    });

    expect(container.querySelector("[data-focused]")).toBeNull();
    expect(
      container
        .querySelector('[role="row"][aria-rowindex="2"]')
        ?.getAttribute("aria-selected"),
    ).toBe("true");

    act(() => {
      table.setFocusedCell("2", "trick");
      getCellWrapper(container, "2", "trick")?.focus();
    });

    expect(
      getCellWrapper(container, "2", "trick")?.hasAttribute("data-focused"),
    ).toBe(true);
  });

  it("clears cell and row selection when moving up into the header", () => {
    const { container, table } = renderDataGrid();

    act(() => {
      table.getRow("1").toggleSelected(true);
    });
    const cell = getCellWrapper(container, "1", "name");
    expect(cell?.hasAttribute("data-focused")).toBe(true);

    act(() => {
      cell?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }),
      );
    });

    expect(
      document.activeElement?.closest('[data-slot="data-grid-header"]'),
    ).not.toBeNull();
    expect(table.atoms.cellSelection.get()).toEqual([]);
    expect(table.atoms.rowSelection.get()).toEqual({});
  });

  it("clears cell and row selection on Escape", () => {
    const onEscapeKeyDown = vi.fn();
    const { container, table } = renderDataGrid(testColumns, {
      onEscapeKeyDown,
    });

    act(() => {
      table.getRow("1").toggleSelected(true);
    });
    const cell = getCellWrapper(container, "1", "name");

    act(() => {
      cell?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });

    expect(onEscapeKeyDown).toHaveBeenCalledOnce();
    expect(table.atoms.rowSelection.get()).toEqual({});
  });

  it("keeps focus on a non-editing cell on Escape", () => {
    const { container, table } = renderDataGrid();
    const cell = getCellWrapper(container, "2", "trick");

    act(() => {
      table.setFocusedCell("2", "trick");
      cell?.focus();
    });
    act(() => {
      cell?.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );
    });

    expect(document.activeElement).toBe(cell);
    expect(table.getFocusedCell()?.id).toBe("2_trick");
  });

  it("keeps focus on a column header on Escape", () => {
    const { container, table } = renderDataGrid();

    act(() => {
      table.setFocusedCell("1", "name");
      getCellWrapper(container, "1", "name")?.focus();
    });
    act(() => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "ArrowUp",
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    const trigger = getHeaderTrigger(container, "name");
    expect(document.activeElement).toBe(trigger);

    act(() => {
      trigger?.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );
    });

    expect(document.activeElement).toBe(trigger);
  });

  it("moves from the focused grid back into the last focused cell", () => {
    const { container, table } = renderDataGrid();
    const grid = screen.getByRole("grid");

    act(() => {
      table.setFocusedCell("2", "trick");
      getCellWrapper(container, "2", "trick")?.focus();
    });
    act(() => {
      table.resetCellSelection(true);
      grid.focus();
    });
    expect(table.getFocusedCell()).toBeUndefined();

    act(() => {
      grid.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "ArrowDown",
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(table.getFocusedCell()?.id).toBe("2_trick");
    expect(document.activeElement).toBe(
      getCellWrapper(container, "2", "trick"),
    );
  });

  it("moves from the focused grid back to the cell left through a column header", () => {
    const { container, table } = renderDataGrid();
    const grid = screen.getByRole("grid");
    const press = (target: Element | null, key: string) =>
      act(() => {
        target?.dispatchEvent(
          new KeyboardEvent("keydown", {
            key,
            bubbles: true,
            cancelable: true,
          }),
        );
      });

    act(() => {
      table.setFocusedCell("2", "trick");
      getCellWrapper(container, "2", "trick")?.focus();
    });
    act(() => {
      table.resetCellSelection(true);
      grid.focus();
    });
    press(grid, "ArrowDown");
    expect(table.getFocusedCell()?.id).toBe("2_trick");

    act(() => {
      table.setFocusedCell("1", "name");
      getCellWrapper(container, "1", "name")?.focus();
    });
    press(document.activeElement, "ArrowUp");
    expect(document.activeElement).toBe(getHeaderTrigger(container, "name"));
    act(() => {
      table.resetCellSelection(true);
      grid.focus();
    });

    press(grid, "ArrowDown");
    expect(table.getFocusedCell()?.id).toBe("1_name");
    expect(document.activeElement).toBe(getCellWrapper(container, "1", "name"));
  });

  it("calls onFocusedCellChange when focus moves to another cell", () => {
    const onFocusedCellChange = vi.fn();
    const { container, table } = renderDataGrid(testColumns, {
      onFocusedCellChange,
    });
    const press = (key: string, modifiers: KeyboardEventInit = {}) =>
      act(() => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", {
            key,
            bubbles: true,
            cancelable: true,
            ...modifiers,
          }),
        );
      });

    act(() => {
      table.setFocusedCell("1", "name");
      getCellWrapper(container, "1", "name")?.focus();
    });
    expect(onFocusedCellChange).toHaveBeenLastCalledWith({
      rowId: "1",
      columnId: "name",
    });

    press("ArrowDown");
    expect(onFocusedCellChange).toHaveBeenLastCalledWith({
      rowId: "2",
      columnId: "name",
    });

    const callCount = onFocusedCellChange.mock.calls.length;
    press("ArrowRight", { shiftKey: true });
    expect(table.getCellSelectionBounds()).toHaveLength(1);
    expect(onFocusedCellChange).toHaveBeenCalledTimes(callCount);

    act(() => table.resetCellSelection(true));
    expect(onFocusedCellChange).toHaveBeenLastCalledWith(null);
    expect(onFocusedCellChange).toHaveBeenCalledTimes(callCount + 1);
  });

  it("moves from the focused grid back to a cell focused through initial state", () => {
    const { table } = renderDataGrid(testColumns, {
      initialState: {
        cellSelection: [
          {
            anchorRowId: "3",
            anchorColumnId: "trick",
            focusRowId: "3",
            focusColumnId: "trick",
          },
        ],
      },
    });
    const grid = screen.getByRole("grid");

    act(() => {
      table.resetCellSelection(true);
      grid.focus();
    });
    act(() => {
      grid.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "ArrowDown",
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(table.getFocusedCell()?.id).toBe("3_trick");
  });

  it("leaves modified keys on the focused grid alone", () => {
    const { table } = renderDataGrid();
    const grid = screen.getByRole("grid");
    const event = new KeyboardEvent("keydown", {
      key: "Home",
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });

    act(() => {
      grid.focus();
      grid.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(false);
    expect(table.getFocusedCell()).toBeUndefined();
  });

  it("moves from the focused grid into the first cell without a previous cell", () => {
    const { container, table } = renderDataGrid();
    const grid = screen.getByRole("grid");

    act(() => {
      grid.focus();
    });
    act(() => {
      grid.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Home",
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(table.getFocusedCell()?.id).toBe("1_name");
    expect(document.activeElement).toBe(getCellWrapper(container, "1", "name"));
  });

  it("leaves Tab on the focused grid to the browser", () => {
    const { table } = renderDataGrid();
    const grid = screen.getByRole("grid");
    const event = new KeyboardEvent("keydown", {
      key: "Tab",
      bubbles: true,
      cancelable: true,
    });

    act(() => {
      grid.focus();
      grid.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(false);
    expect(table.getFocusedCell()).toBeUndefined();
  });

  it("keeps the selection on Escape when onEscapeKeyDown prevents the default", () => {
    const { container, table } = renderDataGrid(testColumns, {
      onEscapeKeyDown: (event) => event.preventDefault(),
    });

    act(() => {
      table.getRow("1").toggleSelected(true);
    });
    const cell = getCellWrapper(container, "1", "name");

    act(() => {
      cell?.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );
    });

    expect(table.atoms.rowSelection.get()).toEqual({ "1": true });
  });

  it("resizes the focused header column with Alt+Arrow within its bounds", () => {
    const { container, table } = renderDataGrid([
      { ...testColumns[0], size: 100, maxSize: 115 },
      ...testColumns.slice(1),
    ] as ColumnDef<DataGridFeatures, TestData>[]);
    const headerTrigger = getHeaderTrigger(container, "name");

    act(() => {
      headerTrigger?.focus();
    });
    pressHeaderKey(headerTrigger, "ArrowRight", { altKey: true });
    expect(table.getColumn("name")?.getSize()).toBe(110);

    pressHeaderKey(headerTrigger, "ArrowRight", { altKey: true });
    expect(table.getColumn("name")?.getSize()).toBe(115);

    pressHeaderKey(headerTrigger, "ArrowLeft", { altKey: true });
    expect(table.getColumn("name")?.getSize()).toBe(105);
    expect(document.activeElement).toBe(headerTrigger);
  });

  it("exposes each column's own size bounds on its resize handle", () => {
    renderDataGrid([
      { ...testColumns[0], minSize: 80, maxSize: 300 },
      ...testColumns.slice(1),
    ] as ColumnDef<DataGridFeatures, TestData>[]);

    const nameResizer = screen.getByRole("separator", {
      name: "Resize Name column",
    });
    expect(nameResizer.getAttribute("aria-valuemin")).toBe("80");
    expect(nameResizer.getAttribute("aria-valuemax")).toBe("300");

    const trickResizer = screen.getByRole("separator", {
      name: "Resize Trick column",
    });
    expect(trickResizer.getAttribute("aria-valuemin")).toBe("60");
    expect(trickResizer.getAttribute("aria-valuemax")).toBe("800");
  });

  it("highlights a resize handle while its column resizes", async () => {
    renderDataGrid();
    const resizer = screen.getByRole("separator", {
      name: "Resize Name column",
    });

    fireEvent.mouseDown(resizer, { clientX: 100 });
    fireEvent.mouseMove(document, { clientX: 120 });
    expect(resizer.classList.contains("bg-muted-foreground")).toBe(true);

    fireEvent.mouseUp(document, { clientX: 120 });
    await waitFor(() =>
      expect(resizer.classList.contains("bg-muted-foreground")).toBe(false),
    );
  });

  it("moves the focused header column with Shift+Arrow", () => {
    const { container, table } = renderDataGrid([
      getDataGridSelectColumn(),
      ...testColumns,
    ]);
    const getOrder = () =>
      table.getVisibleLeafColumns().map((column) => column.id);

    act(() => {
      getHeaderTrigger(container, "name")?.focus();
    });
    pressHeaderKey(getHeaderTrigger(container, "name"), "ArrowLeft", {
      shiftKey: true,
    });
    expect(getOrder()).toEqual(["select", "name", "trick"]);

    pressHeaderKey(getHeaderTrigger(container, "name"), "ArrowRight", {
      shiftKey: true,
    });
    expect(getOrder()).toEqual(["select", "trick", "name"]);

    pressHeaderKey(getHeaderTrigger(container, "name"), "ArrowRight", {
      shiftKey: true,
    });
    expect(getOrder()).toEqual(["select", "trick", "name"]);
  });

  it("moves past columns that opt out of cell selection", () => {
    const { container, table } = renderDataGrid([
      testColumns[0],
      { ...testColumns[1], enableCellSelection: false },
    ] as ColumnDef<DataGridFeatures, TestData>[]);
    const getOrder = () =>
      table.getVisibleLeafColumns().map((column) => column.id);

    act(() => {
      getHeaderTrigger(container, "name")?.focus();
    });
    pressHeaderKey(getHeaderTrigger(container, "name"), "ArrowRight", {
      shiftKey: true,
    });
    expect(getOrder()).toEqual(["trick", "name"]);
  });

  it("keeps columns that opt out of ordering in place", () => {
    const { container, table } = renderDataGrid([
      { id: "rank", header: "Rank", enableOrdering: false },
      ...testColumns,
    ] as ColumnDef<DataGridFeatures, TestData>[]);
    const getOrder = () =>
      table.getVisibleLeafColumns().map((column) => column.id);

    act(() => {
      getHeaderTrigger(container, "rank")?.focus();
    });
    pressHeaderKey(getHeaderTrigger(container, "rank"), "ArrowRight", {
      shiftKey: true,
    });
    expect(getOrder()).toEqual(["rank", "name", "trick"]);

    act(() => {
      getHeaderTrigger(container, "name")?.focus();
    });
    pressHeaderKey(getHeaderTrigger(container, "name"), "ArrowLeft", {
      shiftKey: true,
    });
    expect(getOrder()).toEqual(["rank", "name", "trick"]);
  });

  it("selects a range of rows with Shift+click on the select checkbox", () => {
    const { table } = renderDataGrid([
      getDataGridSelectColumn(),
      ...testColumns,
    ]);
    const [firstCheckbox, , thirdCheckbox] = screen.getAllByRole("checkbox", {
      name: "Select row",
    });

    act(() => {
      firstCheckbox?.click();
    });
    act(() => {
      thirdCheckbox?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, shiftKey: true }),
      );
    });

    expect(table.atoms.rowSelection.get()).toEqual({
      "1": true,
      "2": true,
      "3": true,
    });
  });

  it("keeps focus on the select cell while toggling rows", () => {
    const { table } = renderDataGrid([
      getDataGridSelectColumn(),
      ...testColumns,
    ]);
    const secondCheckbox = screen.getAllByRole("checkbox", {
      name: "Select row",
    })[1];

    act(() => {
      table.setFocusedCell("1", "select");
    });
    act(() => {
      secondCheckbox?.click();
    });

    const focusedCell = table.getFocusedCell();
    expect(focusedCell?.row.id).toBe("2");
    expect(focusedCell?.column.id).toBe("select");
    expect(table.getIsCellSelected("2", "name")).toBe(true);
    expect(table.getIsCellSelected("2", "select")).toBe(false);
  });

  it("keeps focus in place when selecting all rows from the header", () => {
    const { table } = renderDataGrid([
      getDataGridSelectColumn(),
      ...testColumns,
    ]);
    const selectAll = screen.getByRole("checkbox", { name: "Select all" });

    act(() => {
      table.setFocusedCell("3", "name");
    });
    act(() => {
      selectAll.focus();
    });
    act(() => {
      selectAll.click();
    });

    expect(table.getIsAllRowsSelected()).toBe(true);
    expect(document.activeElement).toBe(selectAll);
    const focusedCell = table.getFocusedCell();
    expect(focusedCell?.row.id).toBe("3");
    expect(focusedCell?.column.id).toBe("name");
    expect(table.getIsCellSelected("1", "name")).toBe(true);
  });

  it("returns focus to the focused cell when the paste dialog closes", async () => {
    const { container, table } = renderDataGrid();

    act(() => {
      table.setFocusedCell("2", "trick");
    });
    act(() => {
      document.body.focus();
      table.setPasteDialog({ open: true, rowsNeeded: 1, clipboardText: "x" });
    });
    act(() => {
      screen.getByRole("button", { name: "Cancel" }).click();
    });
    await act(
      () =>
        new Promise((resolve) => requestAnimationFrame(() => resolve(null))),
    );

    expect(document.activeElement).toBe(
      getCellWrapper(container, "2", "trick"),
    );
  });

  it("keeps the focused row mounted and focused when it scrolls out of view", async () => {
    const consoleError = vi.spyOn(console, "error");
    const manyRows = Array.from({ length: 200 }, (_, index) => ({
      id: String(index + 1),
      name: `Skater ${index + 1}`,
      trick: "Kickflip",
    }));
    const { container, table } = renderDataGrid(testColumns, {
      data: manyRows,
    });
    const grid = screen.getByRole("grid");

    async function scrollTo(rowCount: number) {
      await act(async () => {
        grid.scrollTop = 36 * rowCount;
        grid.dispatchEvent(new Event("scroll"));
      });
    }

    await scrollTo(50);
    act(() => {
      table.setFocusedCell("55", "name");
      getCellWrapper(container, "55", "name")?.focus();
    });
    const focusedCell = getCellWrapper(container, "55", "name");
    expect(document.activeElement).toBe(focusedCell);

    for (let rowCount = 51; rowCount <= 90; rowCount++) {
      await scrollTo(rowCount);
    }
    await scrollTo(150);

    expect(getCellWrapper(container, "160", "name")).not.toBeNull();
    expect(getCellWrapper(container, "55", "name")).toBe(focusedCell);
    expect(document.activeElement).toBe(focusedCell);
    expect(
      consoleError.mock.calls.some((args) =>
        String(args[0]).includes("same key"),
      ),
    ).toBe(false);
  });

  it("keeps the focused row through a scroll jump and a re-sort", async () => {
    const manyRows = Array.from({ length: 400 }, (_, index) => ({
      id: String(index + 1),
      name: `Skater ${String(index + 1).padStart(3, "0")}`,
      trick: "Kickflip",
    }));
    const { container, table } = renderDataGrid(testColumns, {
      data: manyRows,
    });
    const grid = screen.getByRole("grid");

    async function scrollTo(rowCount: number) {
      await act(async () => {
        grid.scrollTop = 36 * rowCount;
        grid.dispatchEvent(new Event("scroll"));
      });
    }

    await scrollTo(50);
    act(() => {
      table.setFocusedCell("55", "name");
      getCellWrapper(container, "55", "name")?.focus();
    });
    const focusedCell = getCellWrapper(container, "55", "name");

    for (const rowCount of [150, 250, 251, 252]) {
      await scrollTo(rowCount);
      expect(getCellWrapper(container, "55", "name")).toBe(focusedCell);
    }
    expect(document.activeElement).toBe(focusedCell);

    act(() => {
      table.setSorting([{ id: "name", desc: true }]);
    });
    expect(getCellWrapper(container, "55", "name")).not.toBeNull();
    expect(
      container
        .querySelector('[data-slot="data-grid-row"][aria-rowindex="57"]')
        ?.querySelector('[data-column-id="name"]')?.textContent,
    ).not.toBe("Skater 055");
  });

  it("reuses every row through a run of scroll jumps", async () => {
    const manyRows = Array.from({ length: 2000 }, (_, index) => ({
      id: String(index + 1),
      name: `Skater ${index + 1}`,
      trick: "Kickflip",
    }));
    const { container } = renderDataGrid(testColumns, { data: manyRows });
    const grid = screen.getByRole("grid");

    async function scrollTo(rowCount: number) {
      await act(async () => {
        grid.scrollTop = 36 * rowCount;
        grid.dispatchEvent(new Event("scroll"));
      });
    }

    const getRowNodes = () =>
      Array.from(container.querySelectorAll('[data-slot="data-grid-row"]'));
    await scrollTo(100);
    const seen = new Set(getRowNodes());
    for (let rowCount = 200; rowCount <= 1800; rowCount += 100) {
      await scrollTo(rowCount);
      for (const row of getRowNodes()) expect(seen).toContain(row);
    }
  });

  it("keeps a row focused after a scroll jump mounted on the next scroll", async () => {
    const manyRows = Array.from({ length: 2000 }, (_, index) => ({
      id: String(index + 1),
      name: `Skater ${index + 1}`,
      trick: "Kickflip",
    }));
    const { container, table } = renderDataGrid(testColumns, {
      data: manyRows,
    });
    const grid = screen.getByRole("grid");

    async function scrollTo(rowCount: number) {
      await act(async () => {
        grid.scrollTop = 36 * rowCount;
        grid.dispatchEvent(new Event("scroll"));
      });
    }

    for (const rowCount of [100, 200, 300, 1000]) await scrollTo(rowCount);
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    act(() => {
      table.setFocusedCell("1009", "name");
      getCellWrapper(container, "1009", "name")?.focus();
    });
    const focusedCell = getCellWrapper(container, "1009", "name");
    expect(document.activeElement).toBe(focusedCell);

    await scrollTo(1001);
    expect(getCellWrapper(container, "1009", "name")).toBe(focusedCell);
    expect(document.activeElement).toBe(focusedCell);
  });

  it("only mounts the columns inside the horizontal viewport", () => {
    const wideColumns = Array.from(
      { length: 30 },
      (_, index): ColumnDef<DataGridFeatures, TestData> => ({
        id: `column${index}`,
        accessorFn: (row) => row.name,
        header: `Column ${index}`,
        size: 100,
      }),
    );
    const { container } = renderDataGrid(wideColumns);

    const firstRowCells = container.querySelectorAll(
      '[role="row"][aria-rowindex="2"] [role="gridcell"]',
    );
    expect(firstRowCells.length).toBeGreaterThan(0);
    expect(firstRowCells.length).toBeLessThan(wideColumns.length);
    expect(getCellWrapper(container, "1", "column0")).not.toBeNull();
    expect(getCellWrapper(container, "1", "column29")).toBeNull();
    expect(
      container.querySelectorAll('[data-slot="data-grid-header-cell"]').length,
    ).toBe(firstRowCells.length);
  });

  it("updates rendered cells when columns are hidden or reordered", () => {
    const { container, table } = renderDataGrid();

    function getRowColumnIds() {
      return Array.from(
        container.querySelectorAll<HTMLElement>(
          '[data-slot="data-grid-cell"][data-row-id="1"]',
        ),
        (element) => element.dataset.columnId,
      );
    }

    expect(getRowColumnIds()).toEqual(["name", "trick"]);

    act(() => {
      table.setColumnOrder(["trick", "name"]);
    });

    expect(getRowColumnIds()).toEqual(["trick", "name"]);

    act(() => {
      table.getColumn("trick")?.toggleVisibility(false);
    });

    expect(getRowColumnIds()).toEqual(["name"]);
  });

  it("scrolls to a cell without moving focus or selection", () => {
    const { table } = renderDataGrid();

    act(() => {
      table.setFocusedCell("1", "name");
    });
    const selectionBefore = table.atoms.cellSelection.get();

    act(() => {
      table.scrollToCell("3", "trick");
    });

    expect(table.atoms.cellSelection.get()).toBe(selectionBefore);
    expect(table.getEditingCell()).toBeNull();
  });

  it("shows search and the context menu from their own subscriptions", () => {
    const { table, getHookRenderCount } = renderDataGrid();
    const renderCountBefore = getHookRenderCount();

    expect(screen.queryByPlaceholderText(/find/i)).toBeNull();

    act(() => {
      table.openSearch();
    });

    expect(screen.getByPlaceholderText(/find/i)).not.toBeNull();

    act(() => {
      table.setFocusedCell("1", "name");
      table.openContextMenu({ x: 10, y: 10 });
    });

    expect(screen.getByRole("menu")).not.toBeNull();
    expect(getHookRenderCount()).toBe(renderCountBefore);
  });

  it("opens the context menu at the focused cell from the keyboard", () => {
    const { container, table } = renderDataGrid();
    const cell = getCellWrapper(container, "1", "name");

    function press(key: string, modifiers: KeyboardEventInit = {}) {
      act(() => {
        cell?.dispatchEvent(
          new KeyboardEvent("keydown", { key, bubbles: true, ...modifiers }),
        );
      });
    }

    act(() => {
      table.setFocusedCell("1", "name");
    });

    press("F10", { shiftKey: true });
    expect(table.atoms.contextMenu.get()).toEqual({
      open: true,
      x: 0,
      y: 600,
    });
    expect(screen.getByRole("menu")).not.toBeNull();

    act(() => {
      table.closeContextMenu();
    });
    press("F10");
    expect(table.atoms.contextMenu.get().open).toBe(false);

    press("ContextMenu");
    expect(table.atoms.contextMenu.get().open).toBe(true);
  });

  it("makes the focusable cell wrapper the gridcell", () => {
    const { container } = renderDataGrid();

    const wrapper = getCellWrapper(container, "1", "name");
    expect(wrapper?.getAttribute("role")).toBe("gridcell");
    expect(wrapper?.getAttribute("aria-colindex")).toBe("1");
    expect(wrapper?.parentElement?.getAttribute("role")).toBe("row");
    expect(
      wrapper
        ?.querySelector('[data-slot="data-grid-cell-content"]')
        ?.getAttribute("role"),
    ).toBeNull();
  });

  it("names the cell textbox only while editing", () => {
    const { container, table } = renderDataGrid();

    act(() => {
      table
        .getCoreRowModel()
        .rowsById["1"]?.getAllCellsByColumnId()
        .name?.startEditing();
    });

    expect(
      screen
        .getByRole("textbox", { name: "Name" })
        .closest('[data-slot="data-grid-cell"]'),
    ).toBe(getCellWrapper(container, "1", "name"));
  });

  it("marks rows as selectable only with a select column", () => {
    const { unmount } = renderDataGrid();
    expect(screen.getByRole("grid").getAttribute("aria-multiselectable")).toBe(
      "true",
    );
    expect(
      document.querySelectorAll('[data-slot="data-grid-row"][aria-selected]'),
    ).toHaveLength(0);
    unmount();

    const { table } = renderDataGrid([
      getDataGridSelectColumn(),
      ...testColumns,
    ]);
    act(() => {
      table.getRow("2").toggleSelected(true);
    });
    expect(
      [...document.querySelectorAll('[data-slot="data-grid-row"]')].map((row) =>
        row.getAttribute("aria-selected"),
      ),
    ).toEqual(["false", "true", "false"]);
  });

  it("indexes rows after every header row", () => {
    renderDataGrid([
      {
        id: "skater",
        header: "Skater",
        columns: testColumns,
      },
    ]);

    expect(screen.getByRole("grid").getAttribute("aria-rowcount")).toBe("5");
    expect(
      screen
        .getAllByRole("row")
        .map((row) => row.getAttribute("aria-rowindex")),
    ).toEqual(["1", "2", "3", "4", "5"]);
  });

  it("counts the header row in aria-rowcount", () => {
    renderDataGrid();

    const rows = screen.getAllByRole("row");
    expect(screen.getByRole("grid").getAttribute("aria-rowcount")).toBe("4");
    expect(rows.at(-1)?.getAttribute("aria-rowindex")).toBe("4");
  });

  it("sets aria-sort only on the primary sorted column", () => {
    const { table } = renderDataGrid();

    act(() => {
      table.setSorting([
        { id: "trick", desc: true },
        { id: "name", desc: false },
      ]);
    });

    const sortedHeaders = screen
      .getAllByRole("columnheader")
      .filter((header) => header.hasAttribute("aria-sort"));
    expect(
      sortedHeaders.map((header) => [
        header.textContent,
        header.getAttribute("aria-sort"),
      ]),
    ).toEqual([["Trick", "descending"]]);
  });

  it("moves focus on mousedown and edits only on a second click", () => {
    const { container, table } = renderDataGrid();
    const firstCell = getCellWrapper(container, "1", "name");
    const secondCell = getCellWrapper(container, "2", "trick");
    if (!firstCell || !secondCell) throw new Error("Cells did not render");

    act(() => {
      fireEvent.mouseDown(firstCell, { button: 0 });
      fireEvent.mouseUp(firstCell, { button: 0 });
      fireEvent.click(firstCell, { button: 0 });
      fireEvent.mouseDown(secondCell, { button: 0 });
    });

    expect(firstCell.hasAttribute("data-focused")).toBe(false);
    expect(secondCell.hasAttribute("data-focused")).toBe(true);
    expect(document.activeElement).toBe(secondCell);

    act(() => {
      fireEvent.mouseUp(secondCell, { button: 0 });
      fireEvent.click(secondCell, { button: 0 });
    });

    expect(table.getEditingCell()).toBeNull();

    act(() => {
      fireEvent.mouseDown(secondCell, { button: 0 });
      fireEvent.mouseUp(secondCell, { button: 0 });
      fireEvent.click(secondCell, { button: 0 });
    });

    expect(table.getEditingCell()).toEqual({ rowId: "2", columnId: "trick" });
  });
});

function renderDataGrid(
  columns = testColumns,
  {
    onEscapeKeyDown,
    onFocusedCellChange,
    data = testData,
    initialState,
    gridProps,
  }: {
    onEscapeKeyDown?: (event: KeyboardEvent) => void;
    onFocusedCellChange?: UseDataGridProps<TestData>["onFocusedCellChange"];
    data?: TestData[];
    initialState?: UseDataGridProps<TestData>["initialState"];
    gridProps?: Pick<
      React.ComponentProps<"div">,
      "aria-label" | "aria-labelledby" | "aria-describedby"
    >;
  } = {},
) {
  const gridRef: { current?: ReturnType<typeof useDataGrid<TestData>> } = {};
  let hookRenderCount = 0;

  function Harness() {
    const dataGrid = useDataGrid({
      data,
      columns,
      getRowId: (row) => row.id,
      enableSearch: true,
      onEscapeKeyDown,
      onFocusedCellChange,
      initialState,
    });
    hookRenderCount++;
    gridRef.current = dataGrid;
    return <DataGrid {...dataGrid} {...gridProps} />;
  }

  const view = render(<Harness />);
  const table = gridRef.current?.table;
  if (!table) throw new Error("Grid did not render");

  return {
    ...view,
    table,
    getHookRenderCount: () => hookRenderCount,
  };
}

function getCellWrapper(
  container: HTMLElement,
  rowId: string,
  columnId: string,
) {
  return container.querySelector<HTMLElement>(
    `[data-slot="data-grid-cell"][data-row-id="${rowId}"][data-column-id="${columnId}"]`,
  );
}

function getHeaderTrigger(container: HTMLElement, columnId: string) {
  return container.querySelector<HTMLElement>(
    `[data-slot="data-grid-header-cell"][data-column-id="${columnId}"] button`,
  );
}

function pressHeaderKey(
  target: HTMLElement | null,
  key: string,
  modifiers: Pick<KeyboardEventInit, "altKey" | "shiftKey">,
) {
  act(() => {
    target?.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, ...modifiers }),
    );
  });
}
