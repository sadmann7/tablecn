import type { ColumnDef, Table } from "@tanstack/react-table";

import { act, render } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";

import type { Task } from "@/db/schema";
import type { DataGridFeatures } from "@/lib/data-grid-features";
import type { DataTableFeatures } from "@/lib/data-table-features";

import { TasksTableActionBar } from "@/app/components/tasks-table-action-bar";
import { SkatersDataGridActionBar } from "@/app/data-grid-multiplayer/components/skaters-data-grid-action-bar";
import { PeopleDataGridActionBar } from "@/app/data-grid/components/people-data-grid-action-bar";
import { generatePeople, type Person } from "@/app/data-grid/lib/seeds";
import { createDataTableConfig } from "@/lib/data-table-config";
import { useDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";
import { useDataTable } from "@/registry/bases/radix/hooks/use-data-table";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";
import { TooltipProvider } from "@/registry/bases/radix/ui/tooltip";

vi.mock("@/app/lib/actions", () => ({
  deleteTasks: vi.fn(),
  updateTasks: vi.fn(),
}));

vi.mock("@/registry/bases/radix/ui/direction", () => ({
  useDirection: () => "ltr",
}));

const people = generatePeople(5);

describe.each([
  { name: "PeopleDataGridActionBar", ActionBar: PeopleDataGridActionBar },
  { name: "SkatersDataGridActionBar", ActionBar: SkatersDataGridActionBar },
])("$name", ({ ActionBar }) => {
  it("counts every selected row and cell", () => {
    const table = renderGridActionBar(ActionBar);

    for (const person of people.slice(0, 3)) {
      act(() => table.getRow(person.id).toggleSelected(true));
    }
    expect(getSelectionText()).toBe("3rowsselected");

    act(() => table.getRow(people[1]?.id ?? "").toggleSelected(false));
    expect(getSelectionText()).toBe("2rowsselected");

    act(() => {
      table.clearSelection();
      table.selectCellRange({
        anchorRowId: people[0]?.id ?? "",
        anchorColumnId: "name",
        focusRowId: people[2]?.id ?? "",
        focusColumnId: "email",
      });
    });
    expect(getSelectionText()).toBe("6cellsselected");
  });
});

describe("TasksTableActionBar", () => {
  const config = createDataTableConfig({ columns: { title: {} } });
  const tasks = Array.from({ length: 5 }, (_, index) => ({
    id: `task-${index}`,
    title: `Task ${index}`,
  })) as Task[];
  const taskColumns: ColumnDef<DataTableFeatures, Task>[] = [
    { id: "title", accessorKey: "title" },
  ];

  it("counts every selected row", () => {
    const controls: { table?: Table<DataTableFeatures, Task> } = {};

    function Harness() {
      const { table } = useDataTable<Task>({
        state: useDataTableUrlState(config, { mode: "client" }),
        data: tasks,
        columns: taskColumns,
        getRowId: (row) => row.id,
      });
      controls.table = table;
      return <TasksTableActionBar table={table} />;
    }

    render(
      <NuqsTestingAdapter hasMemory>
        <TooltipProvider>
          <Harness />
        </TooltipProvider>
      </NuqsTestingAdapter>,
    );

    for (const task of tasks.slice(0, 3)) {
      act(() => controls.table?.getRow(task.id).toggleSelected(true));
    }

    expect(getSelectionText()).toBe("3selected");
  });
});

const personColumns: ColumnDef<DataGridFeatures, Person>[] = [
  { id: "select" },
  { id: "name", accessorKey: "name" },
  { id: "email", accessorKey: "email" },
];

function renderGridActionBar(
  ActionBar: React.ComponentType<{ table: Table<DataGridFeatures, Person> }>,
) {
  const controls: { table?: Table<DataGridFeatures, Person> } = {};

  function Harness() {
    const { table } = useDataGrid({
      data: people,
      columns: personColumns,
      getRowId: (row) => row.id,
    });
    controls.table = table;
    return <ActionBar table={table} />;
  }

  render(<Harness />, { wrapper: TooltipProvider });
  if (!controls.table) throw new Error("Table not rendered");
  return controls.table;
}

function getSelectionText() {
  return document
    .querySelector('[data-slot="action-bar-selection"]')
    ?.textContent?.replace(/\s+/g, "");
}
