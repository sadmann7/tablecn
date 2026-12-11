import { type Task } from "@/db/schema";
import {
  type InferDataTableQuery,
  serializeDataTableQuery,
} from "@/lib/data-table-config";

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
  const search = serializeDataTableQuery(tasksTableConfig, query);
  const response = await fetch(`/api/tasks${search}`, { signal });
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
