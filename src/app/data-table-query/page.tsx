import type { Metadata } from "next";

import { JsonLd } from "@/components/json-ld";
import { PageIntro } from "@/components/page-intro";
import { getPageMetadata } from "@/lib/markdown-pages";

import { TasksQueryTable } from "./components/tasks-query-table";

export const metadata: Metadata = getPageMetadata("/data-table-query");

export default function DataTableQueryPage() {
  return (
    <div className="container flex flex-col gap-4 py-4">
      <PageIntro pathname="/data-table-query" />
      <JsonLd pathname="/data-table-query" />
      <TasksQueryTable />
    </div>
  );
}
