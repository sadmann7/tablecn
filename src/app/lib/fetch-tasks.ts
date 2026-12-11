import type { InferDataTableQuery } from "@/lib/data-table-config";

import { type Task } from "@/db/schema";

import { tasksTableConfig } from "./validations";

export interface TasksPage {
  rows: Task[];
  rowCount: number;
}

interface FetchTasksContext {
  signal: AbortSignal;
}

export async function fetchTasks(
  query: InferDataTableQuery<typeof tasksTableConfig>,
  { signal }: FetchTasksContext,
): Promise<TasksPage> {
  const search = tasksTableConfig.serialize(query);
  const response = await fetch(`/api/tasks${search}`, { signal }).catch(
    (error: unknown) => {
      if (signal.aborted) throw error;
      throw new Error("The tasks request couldn't reach the server.");
    },
  );
  if (!response.ok) {
    throw new Error(`The tasks request failed with ${response.status}.`);
  }
  const page: TasksPage = await response.json();
  return {
    ...page,
    rows: page.rows.map((row) => ({
      ...row,
      createdAt: new Date(row.createdAt),
      updatedAt: row.updatedAt ? new Date(row.updatedAt) : null,
    })),
  };
}
