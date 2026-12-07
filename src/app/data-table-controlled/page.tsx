import type { Metadata } from "next";

import { DataTableExamples } from "@/app/components/data-table-examples";
import { JsonLd } from "@/components/json-ld";
import { PageIntro } from "@/components/page-intro";
import { getPageMetadata } from "@/lib/markdown-pages";

import { TasksControlledTables } from "./components/tasks-controlled-tables";

export const metadata: Metadata = getPageMetadata("/data-table-controlled");

export default function DataTableControlledPage() {
  return (
    <div className="container flex flex-col gap-8 py-4">
      <PageIntro pathname="/data-table-controlled" />
      <JsonLd pathname="/data-table-controlled" />
      <DataTableExamples />
      <TasksControlledTables />
    </div>
  );
}
