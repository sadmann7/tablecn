import type { Metadata } from "next";

import { Suspense } from "react";

import { DataTableExamples } from "@/app/components/data-table-examples";
import { DataTableSkeleton } from "@/registry/bases/radix/components/data-table/data-table-skeleton";

import { TasksFetcherTable } from "./components/tasks-fetcher-table";

export const metadata: Metadata = {
  title: "Data Table with a fetcher",
  description:
    "A data table whose rows come from useDataTableFetch, a small fetch hook for apps without TanStack Query.",
};

export default function DataTableFetcherPage() {
  return (
    <div className="container flex flex-col gap-4 py-4">
      <h1 className="sr-only">Data Table with a fetcher</h1>
      <DataTableExamples />
      <Suspense
        fallback={
          <DataTableSkeleton columnCount={6} filterCount={2} shrinkZero />
        }
      >
        <TasksFetcherTable />
      </Suspense>
    </div>
  );
}
