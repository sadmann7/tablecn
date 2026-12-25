"use client";

import type { ReactTable } from "@tanstack/react-table";

import * as React from "react";

import type { Task } from "@/db/schema";
import type { DataTableFeatures } from "@/lib/data-table-features";
import type { DataTableRowAction } from "@/lib/data-table-types";
import type { Direction, FilterMode } from "@/lib/flag";

import { DataTable } from "@/registry/bases/radix/components/data-table/data-table";
import { DataTableAdvancedToolbar } from "@/registry/bases/radix/components/data-table/data-table-advanced-toolbar";
import { DataTableCommandFilterMenu } from "@/registry/bases/radix/components/data-table/data-table-command-filter-menu";
import { DataTableFilterMenu } from "@/registry/bases/radix/components/data-table/data-table-filter-menu";
import { DataTableSortMenu } from "@/registry/bases/radix/components/data-table/data-table-sort-menu";
import { DataTableToolbar } from "@/registry/bases/radix/components/data-table/data-table-toolbar";
import { DirectionProvider } from "@/registry/bases/radix/ui/direction";

import { DeleteTasksDialog } from "./delete-tasks-dialog";
import { TaskActionContext } from "./task-actions";
import { TasksTableActionBar } from "./tasks-table-action-bar";
import { UpdateTaskSheet } from "./update-task-sheet";

interface TasksTableViewProps {
  table: ReactTable<DataTableFeatures, Task, unknown>;
  dir: Direction;
  filterMode: FilterMode;
}

export function TasksTableView({
  table,
  dir,
  filterMode,
}: TasksTableViewProps) {
  const [rowAction, setRowAction] =
    React.useState<DataTableRowAction<Task> | null>(null);

  return (
    <DirectionProvider dir={dir}>
      <TaskActionContext value={setRowAction}>
        <DataTable
          aria-label="Tasks"
          table={table}
          actionBar={<TasksTableActionBar table={table} />}
          stickyHeader
          className="max-h-[calc(100svh-9rem)]"
        >
          {filterMode === "plain" ? (
            <DataTableToolbar table={table}>
              <DataTableSortMenu table={table} align="end" />
            </DataTableToolbar>
          ) : (
            <DataTableAdvancedToolbar table={table}>
              <DataTableSortMenu table={table} align="start" />
              {filterMode === "advanced" ? (
                <DataTableFilterMenu table={table} align="start" />
              ) : (
                <DataTableCommandFilterMenu table={table} align="start" />
              )}
            </DataTableAdvancedToolbar>
          )}
        </DataTable>
      </TaskActionContext>
      <UpdateTaskSheet
        open={rowAction?.variant === "update"}
        onOpenChange={() => setRowAction(null)}
        task={rowAction?.row.original ?? null}
      />
      <DeleteTasksDialog
        open={rowAction?.variant === "delete"}
        onOpenChange={() => setRowAction(null)}
        tasks={rowAction ? [rowAction.row.original] : []}
        showTrigger={false}
        onSuccess={() => rowAction?.row.toggleSelected(false)}
      />
    </DirectionProvider>
  );
}
