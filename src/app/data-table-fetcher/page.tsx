import type { Metadata } from "next";

import { Suspense } from "react";

import { DataTableExamples } from "@/app/components/data-table-examples";
import { JsonLd } from "@/components/json-ld";
import { PageIntro } from "@/components/page-intro";
import { getPageMetadata } from "@/lib/markdown-pages";
import { DataTableSkeleton } from "@/registry/bases/radix/components/data-table/data-table-skeleton";

import { TasksFetcherTable } from "./components/tasks-fetcher-table";

export const metadata: Metadata = getPageMetadata("/data-table-fetcher");

export default function DataTableFetcherPage() {
  return (
    <div className="container flex flex-col gap-4 py-4">
      <PageIntro pathname="/data-table-fetcher" />
      <JsonLd pathname="/data-table-fetcher" />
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
