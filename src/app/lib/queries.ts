"use cache";

import { asc, count, desc, max, min } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import "server-only";

import type { InferDataTableQuery } from "@/lib/data-table-config";
import type { DataTableFacets } from "@/lib/data-table-types";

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
>) {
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

  const [status, priority, [hours]] = await Promise.all([
    getCounts("status"),
    getCounts("priority"),
    db
      .select({
        min: min(tasks.estimatedHours),
        max: max(tasks.estimatedHours),
      })
      .from(tasks),
  ]);

  return {
    status,
    priority,
    estimatedHours: [hours?.min ?? 0, hours?.max ?? 0],
  } satisfies DataTableFacets;
}
