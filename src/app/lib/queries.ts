"use cache";

import { asc, count, desc, max, min } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import "server-only";

import type {
  InferDataTableFacets,
  InferDataTableQuery,
} from "@/lib/data-table-config";

import { db } from "@/db";
import { tasks } from "@/db/schema";

import type { tasksTableConfig } from "./validations";

import { filterColumns } from "./filter-columns";
import { sanitizeEnumFilters } from "./utils";

export async function getTasks(
  input: InferDataTableQuery<typeof tasksTableConfig>,
) {
  cacheLife({ revalidate: 1, stale: 1, expire: 60 });
  cacheTag("tasks");

  const offset = (input.page - 1) * input.perPage;

  const where = filterColumns({
    table: tasks,
    filters: sanitizeEnumFilters(input.filters),
    joinOperator: input.joinOperator,
  });

  const [data, rowCount] = await Promise.all([
    db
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
      ),
    db.$count(tasks, where),
  ]);

  return { data, rowCount };
}

export async function getRecentTasks() {
  cacheLife({ revalidate: 1, stale: 1, expire: 60 });
  cacheTag("tasks");

  try {
    return await db
      .select()
      .from(tasks)
      .orderBy(desc(tasks.createdAt))
      .limit(1000);
  } catch {
    return [];
  }
}

export async function getTaskFacets({
  filters,
  joinOperator,
}: Pick<
  InferDataTableQuery<typeof tasksTableConfig>,
  "filters" | "joinOperator"
>): Promise<InferDataTableFacets<typeof tasksTableConfig>> {
  cacheLife({ revalidate: 1, stale: 1, expire: 60 });
  cacheTag("tasks");

  function getCounts(columnId: "status" | "priority") {
    const column = tasks[columnId];
    const where = filterColumns({
      table: tasks,
      filters: sanitizeEnumFilters(filters).filter(
        (filter) => filter.id !== columnId,
      ),
      joinOperator,
    });

    return db
      .select({ value: column, count: count() })
      .from(tasks)
      .where(where)
      .groupBy(column)
      .then((rows) =>
        Object.fromEntries(rows.map((row) => [row.value, row.count])),
      );
  }

  const [status, priority, estimatedHours] = await Promise.all([
    getCounts("status"),
    getCounts("priority"),
    getEstimatedHoursRange(),
  ]);

  return {
    status,
    priority,
    estimatedHours,
  };
}

export async function getEstimatedHoursRange(): Promise<[number, number]> {
  cacheLife("hours");
  cacheTag("estimated-hours-range");

  const [range] = await db
    .select({ min: min(tasks.estimatedHours), max: max(tasks.estimatedHours) })
    .from(tasks);
  return [range?.min ?? 0, range?.max ?? 0];
}
