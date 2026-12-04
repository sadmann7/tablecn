import type { Metadata } from "next";

import { Suspense } from "react";

import { JsonLd } from "@/components/json-ld";
import { getPageMetadata } from "@/lib/markdown-pages";

import { DataGridDemo } from "./components/data-grid-demo";
import { DataGridDemoSkeleton } from "./components/data-grid-demo-skeleton";

export const metadata: Metadata = getPageMetadata("/data-grid");

export default async function DataGridPage() {
  return (
    <>
      <h1 className="sr-only">Data Grid</h1>
      <JsonLd pathname="/data-grid" />
      <Suspense fallback={<DataGridDemoSkeleton />}>
        <DataGridDemo />
      </Suspense>
    </>
  );
}
