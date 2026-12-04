import type { Metadata } from "next";

import { JsonLd } from "@/components/json-ld";
import { getPageMetadata } from "@/lib/markdown-pages";

import { DataGridRapidDemo } from "./components/data-grid-rapid-demo";

export const metadata: Metadata = getPageMetadata("/data-grid-rapid");

export default function DataGridRapidPage() {
  return (
    <>
      <h1 className="sr-only">Data Grid Rapid</h1>
      <JsonLd pathname="/data-grid-rapid" />
      <DataGridRapidDemo />
    </>
  );
}
