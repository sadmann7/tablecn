"use client";

import { DataTableSkeleton } from "@/registry/bases/radix/components/data-table/data-table-skeleton";

export function TasksTableSkeleton() {
  return (
    <DataTableSkeleton
      columnCount={7}
      filterCount={2}
      cellWidths={["10rem", "30rem", "10rem", "10rem", "6rem", "6rem", "6rem"]}
      shrinkZero
      className="max-h-[calc(100svh-9rem)]"
    />
  );
}
