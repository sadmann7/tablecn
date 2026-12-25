import type { ColumnDef, Table } from "@tanstack/react-table";

import { act, fireEvent, render } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import * as React from "react";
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
import { TooltipProvider } from "@/registry/bases/radix/ui/tooltip";

import { useUrlQuery } from "./use-url-query";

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

  it("sends undo from its buttons to its own grid", () => {
    const tables: Table<DataGridFeatures, Person>[] = [];
    function Grid({ index }: { index: number }) {
      const [data, setData] = React.useState(people);
      const { table, dataGridRef } = useDataGrid({
        data,
        onDataChange: setData,
        columns: personColumns,
        getRowId: (row) => row.id,
      });
      tables[index] = table;
      return (
        <>
          <div ref={dataGridRef} data-slot="data-grid" role="grid" />
          <ActionBar table={table} />
        </>
      );
    }
    render(
      <>
        <Grid index={0} />
        <Grid index={1} />
      </>,
      { wrapper: TooltipProvider },
    );
    const rowId = people[0]?.id ?? "";
    for (const table of tables) {
      act(() => table.getRow(rowId).toggleSelected(true));
      act(() => table.updateCells({ rowId, values: { name: "Mia" } }));
    }

    const button = document
      .querySelectorAll("[data-grid-popover]")[1]
      ?.querySelector("button");
    if (!button) throw new Error("The second action bar has no button");
    fireEvent.keyDown(button, { key: "z", ctrlKey: true });

    expect(tables.map((table) => table.getCanUndo())).toEqual([true, false]);
  });
});

describe("TasksTableActionBar", () => {
  const config = createDataTableConfig<Task>()({ columns: { title: {} } });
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
        ...useUrlQuery(config, "client"),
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
