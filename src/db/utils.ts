/**
 * @see https://gist.github.com/rphlmr/0d1722a794ed5a16da0fdf6652902b15
 */

import { type AnyColumn, sql } from "drizzle-orm";
import { pgTableCreator } from "drizzle-orm/pg-core";

import { DATABASE_PREFIX } from "@/lib/constants";

export const pgTable = pgTableCreator((name) => `${DATABASE_PREFIX}_${name}`);

export function takeFirstOrThrow<TItem>(items: TItem[]) {
  const first = items[0];

  if (!first) {
    throw new Error("Item not found");
  }

  return first;
}

export function isEmpty(column: AnyColumn) {
  if (column.dataType === "string") {
    return sql<boolean>`
      case
        when ${column} is null then true
        when ${column} = '' then true
        else false
      end
    `;
  }

  return sql<boolean>`${column} is null`;
}
