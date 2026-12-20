"use cache";

import { and, asc, count, desc, inArray, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import "server-only";

import type { InferDataTableQuery } from "@/lib/data-table-config";

import { db } from "@/db";
import { tasks } from "@/db/schema";

import type { tasksTableConfig } from "./validations";

import { filterColumns } from "./filter-columns";
import { sanitizeEnumFilters } from "./utils";

const RECENT_TASKS_LIMIT = 1000;

export async function getTasks(
  input: InferDataTableQuery<typeof tasksTableConfig>,
) {
  cacheLife({ revalidate: 1, stale: 1, expire: 60 });
  cacheTag("tasks");

  try {
    const offset = (input.page - 1) * input.perPage;

    const where = filterColumns({
      table: tasks,
      filters: sanitizeEnumFilters(input.filters),
      joinOperator: input.joinOperator,
    });

    const { data, total } = await db.transaction(async (tx) => {
      const data = await tx
        .select()
        .from(tasks)
        .limit(input.perPage)
        .offset(offset)
        .where(where)
        .orderBy(
          ...(input.sorting.length > 0
            ? input.sorting.map((item) =>
                item.desc ? desc(tasks[item.id]) : asc(tasks[item.id]),
              )
            : [asc(tasks.createdAt)]),
          asc(tasks.id),
        );

      const total = await tx
        .select({
          count: count(),
        })
        .from(tasks)
        .where(where)
        .execute()
        .then((res) => res[0]?.count ?? 0);

      return {
        data,
        total,
      };
    });

    const pageCount = Math.ceil(total / input.perPage);
    return { data, pageCount };
  } catch {
    return { data: [], pageCount: 0 };
  }
}

export async function getRecentTasks() {
  cacheLife({ revalidate: 1, stale: 1, expire: 60 });
  cacheTag("tasks");

  try {
    return await db
      .select()
      .from(tasks)
      .orderBy(desc(tasks.createdAt), asc(tasks.id))
      .limit(RECENT_TASKS_LIMIT);
  } catch {
    return [];
  }
}

interface TaskFacetInput extends Pick<
  InferDataTableQuery<typeof tasksTableConfig>,
  "filters" | "joinOperator"
> {
  isRecentOnly: boolean;
}

export async function getTaskStatusCounts(input: TaskFacetInput) {
  cacheLife({ revalidate: 1, stale: 1, expire: 60 });
  cacheTag("tasks");

  try {
    return getCountRecord(
      tasks.status.enumValues,
      await getFacetCounts("status", input),
    );
  } catch {
    return null;
  }
}

export async function getTaskPriorityCounts(input: TaskFacetInput) {
  cacheLife({ revalidate: 1, stale: 1, expire: 60 });
  cacheTag("tasks");

  try {
    return getCountRecord(
      tasks.priority.enumValues,
      await getFacetCounts("priority", input),
    );
  } catch {
    return null;
  }
}

export async function getEstimatedHoursRange() {
  cacheLife("hours");
  cacheTag("estimated-hours-range");

  try {
    return await db
      .select({
        min: sql<number>`min(${tasks.estimatedHours})`,
        max: sql<number>`max(${tasks.estimatedHours})`,
      })
      .from(tasks)
      .then((res) => res[0] ?? { min: 0, max: 0 });
  } catch {
    return { min: 0, max: 0 };
  }
}

async function getFacetCounts(
  columnId: "status" | "priority",
  { filters, joinOperator, isRecentOnly }: TaskFacetInput,
) {
  const column = tasks[columnId];
  const where = and(
    filterColumns({
      table: tasks,
      filters: sanitizeEnumFilters(filters).filter(
        (filter) => filter.id !== columnId,
      ),
      joinOperator,
    }),
    isRecentOnly ? inArray(tasks.id, getRecentTaskIds()) : undefined,
  );

  return db
    .select({ value: column, count: count() })
    .from(tasks)
    .where(where)
    .groupBy(column);
}

function getRecentTaskIds() {
  return db
    .select({ id: tasks.id })
    .from(tasks)
    .orderBy(desc(tasks.createdAt), asc(tasks.id))
    .limit(RECENT_TASKS_LIMIT);
}

function getCountRecord<TKey extends string>(
  keys: readonly TKey[],
  rows: { value: string; count: number }[],
) {
  return Object.fromEntries(
    keys.map((key) => [key, rows.find((row) => row.value === key)?.count ?? 0]),
  ) as Record<TKey, number>;
}
