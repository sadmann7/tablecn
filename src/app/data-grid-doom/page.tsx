import type { Metadata } from "next";

import { Suspense } from "react";

import { JsonLd } from "@/components/json-ld";
import { getPageMetadata } from "@/lib/markdown-pages";

import { DataGridDoomPlayer } from "./components/data-grid-doom-player";
import { DataGridDoomSkeleton } from "./components/data-grid-doom-skeleton";

export const metadata: Metadata = getPageMetadata("/data-grid-doom");

export default function DataGridDoomPage() {
  return (
    <>
      <h1 className="sr-only">Data Grid DOOM</h1>
      <JsonLd pathname="/data-grid-doom" />
      <Suspense fallback={<DataGridDoomSkeleton />}>
        <DataGridDoomPlayer />
      </Suspense>
    </>
  );
}
