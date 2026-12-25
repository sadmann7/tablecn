"use client";

import type { Row } from "@tanstack/react-table";

import * as React from "react";
import { toast } from "sonner";

import type { DataTableFeatures } from "@/lib/data-table-features";
import type { DataTableRowAction } from "@/lib/data-table-types";

import { type Task, tasks } from "@/db/schema";
import { getErrorMessage } from "@/lib/error";
import {
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/registry/bases/radix/ui/dropdown-menu";

import { updateTask } from "../lib/actions";

export const TaskActionContext = React.createContext<
  (action: DataTableRowAction<Task>) => void
>(() => {});

interface TaskActionsProps {
  row: Row<DataTableFeatures, Task>;
}

export function TaskActions({ row }: TaskActionsProps) {
  const setRowAction = React.use(TaskActionContext);
  const [isUpdatePending, startUpdateTransition] = React.useTransition();

  return (
    <>
      <DropdownMenuItem
        onSelect={() => setRowAction({ row, variant: "update" })}
      >
        Edit
      </DropdownMenuItem>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>Labels</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuRadioGroup
            value={row.original.label}
            onValueChange={(value) => {
              startUpdateTransition(() => {
                toast.promise(
                  updateTask({
                    id: row.original.id,
                    label: value as Task["label"],
                  }),
                  {
                    loading: "Updating...",
                    success: "Label updated",
                    error: (err) => getErrorMessage(err),
                  },
                );
              });
            }}
          >
            {tasks.label.enumValues.map((label) => (
              <DropdownMenuRadioItem
                key={label}
                value={label}
                className="capitalize"
                disabled={isUpdatePending}
              >
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onSelect={() => setRowAction({ row, variant: "delete" })}
      >
        Delete
      </DropdownMenuItem>
    </>
  );
}
