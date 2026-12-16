"use client";

import {
  DataGridSkeleton,
  DataGridSkeletonGrid,
} from "@/registry/bases/radix/components/data-grid/data-grid-skeleton";
import { Skeleton } from "@/registry/bases/radix/ui/skeleton";

// Widths of the toolbar's triggers, so the toolbar wraps at the same width once the grid mounts.
const TOOLBAR_ITEMS = [
  { id: "share", className: "w-[83px]" },
  { id: "direction", className: "w-[67px]" },
  { id: "filter", className: "w-[80px]" },
  { id: "sort", className: "w-[73px]" },
  { id: "row-height", className: "w-[77px]" },
  { id: "view", className: "w-[79px]" },
] as const;

export function DataGridMultiplayerSkeleton() {
  return (
    <DataGridSkeleton className="container flex flex-col gap-4 py-4">
      <div className="flex items-start justify-between gap-2">
        <Skeleton className="my-0.5 size-7 shrink-0 rounded-full" />
        <div className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
          {TOOLBAR_ITEMS.map((item) => (
            <Skeleton
              key={item.id}
              className={`h-8 shrink-0 rounded-lg ${item.className}`}
            />
          ))}
        </div>
      </div>
      <DataGridSkeletonGrid />
    </DataGridSkeleton>
  );
}
