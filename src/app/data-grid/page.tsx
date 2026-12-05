import type { Metadata } from "next";

import { Suspense } from "react";

import { JsonLd } from "@/components/json-ld";
import { PageIntro } from "@/components/page-intro";
import { getPageMetadata } from "@/lib/markdown-pages";

import { DataGridDemo } from "./components/data-grid-demo";
import { DataGridDemoSkeleton } from "./components/data-grid-demo-skeleton";

export const metadata: Metadata = getPageMetadata("/data-grid");

export default async function DataGridPage() {
  return (
    <>
      <PageIntro pathname="/data-grid" />
      <JsonLd pathname="/data-grid" />
      <Suspense fallback={<DataGridDemoSkeleton />}>
        <DataGridDemo />
      </Suspense>
    </>
  );
}
