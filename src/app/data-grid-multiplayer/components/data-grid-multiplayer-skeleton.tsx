"use client";

import {
  DataGridSkeleton,
  DataGridSkeletonGrid,
  DataGridSkeletonToolbar,
} from "@/registry/bases/radix/components/data-grid/data-grid-skeleton";

export function DataGridMultiplayerSkeleton() {
  return (
    <DataGridSkeleton className="container flex flex-col gap-4 py-4">
      <DataGridSkeletonToolbar actionCount={6} className="flex-wrap" />
      <DataGridSkeletonGrid />
    </DataGridSkeleton>
  );
}
