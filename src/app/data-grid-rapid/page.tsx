import type { Metadata } from "next";

import { JsonLd } from "@/components/json-ld";
import { PageIntro } from "@/components/page-intro";
import { getPageMetadata } from "@/lib/markdown-pages";

import { DataGridRapidDemo } from "./components/data-grid-rapid-demo";

export const metadata: Metadata = getPageMetadata("/data-grid-rapid");

export default function DataGridRapidPage() {
  return (
    <>
      <PageIntro pathname="/data-grid-rapid" />
      <JsonLd pathname="/data-grid-rapid" />
      <DataGridRapidDemo />
    </>
  );
}
