import type { Metadata } from "next";

import { Suspense } from "react";

import { JsonLd } from "@/components/json-ld";
import { PageIntro } from "@/components/page-intro";
import { getPageMetadata } from "@/lib/markdown-pages";

import { DataTableLaunchDemo } from "./components/data-table-launch-demo";
import "./data-table-launch.css";

export const metadata: Metadata = getPageMetadata("/data-table-launch");

export default function DataTableLaunchPage() {
  return (
    <>
      <PageIntro pathname="/data-table-launch" />
      <JsonLd pathname="/data-table-launch" />
      <Suspense fallback={<div className="fixed inset-0 z-50 bg-black" />}>
        <DataTableLaunchDemo />
      </Suspense>
    </>
  );
}
