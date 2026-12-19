import type { Metadata } from "next";

import { Suspense } from "react";

import { JsonLd } from "@/components/json-ld";
import { PageIntro } from "@/components/page-intro";
import { getPageMetadata } from "@/lib/markdown-pages";
import { DataTableSkeleton } from "@/registry/bases/radix/components/data-table/data-table-skeleton";

import { TasksQueryTable } from "./components/tasks-query-table";

export const metadata: Metadata = getPageMetadata("/data-table-query");

export default function DataTableQueryPage() {
  return (
    <div className="container flex flex-col gap-4 py-4">
      <PageIntro pathname="/data-table-query" />
      <JsonLd pathname="/data-table-query" />
      <Suspense
        fallback={<DataTableSkeleton columnCount={6} filterCount={5} />}
      >
        <TasksQueryTable />
      </Suspense>
    </div>
  );
}
