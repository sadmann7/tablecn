import type { DataResult, DataTableQuery } from "@/lib/data-table-types";

import { type Task } from "@/db/schema";

import { tasksTableConfig } from "./validations";

interface FetchContext {
  signal: AbortSignal;
}

export function fetchTasks(query: DataTableQuery, { signal }: FetchContext) {
  return getTasksJson(tasksTableConfig.serialize(query), signal);
}

export function fetchTasksAfter(
  query: DataTableQuery,
  cursor: string,
  { signal }: FetchContext,
) {
  const searchParams = new URLSearchParams(tasksTableConfig.serialize(query));
  searchParams.delete("page");
  searchParams.set("cursor", cursor);
  return getTasksJson(`?${searchParams}`, signal);
}

async function getTasksJson(search: string, signal: AbortSignal) {
  const response = await fetch(`/api/tasks${search}`, { signal });
  if (!response.ok) {
    throw new Error(`The tasks request failed with ${response.status}.`);
  }
  return (await response.json()) as DataResult<Task>;
}
