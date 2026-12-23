import type { Metadata } from "next";

import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DataTableSkeleton } from "@/registry/bases/radix/components/data-table/data-table-skeleton";

import { AriaDataTableDemo } from "../components/aria-data-table-demo";
import { BaseDataGridDemo } from "../components/base-data-grid-demo";
import { BaseDataTableDemo } from "../components/base-data-table-demo";
import { BasesControls } from "../components/bases-controls";
import { BasesView } from "../components/bases-view";
import { RadixDataGridDemo } from "../components/radix-data-grid-demo";
import { RadixDataTableDemo } from "../components/radix-data-table-demo";
import { UiSdkDataGridDemo } from "../components/ui-sdk-data-grid-demo";
import { UiSdkDataTableDemo } from "../components/ui-sdk-data-table-demo";
import { type Base, BASES, getIsBase } from "../lib/data";
import { isBasesEnabled } from "../lib/enabled";

export const metadata: Metadata = {
  title: "Bases",
  description:
    "The same data table and data grid built on Radix UI, Base UI, React Aria, and UI SDK.",
};

const DEMOS: Record<
  Base,
  { table: React.ComponentType; grid: React.ComponentType | null }
> = {
  radix: { table: RadixDataTableDemo, grid: RadixDataGridDemo },
  base: { table: BaseDataTableDemo, grid: BaseDataGridDemo },
  aria: { table: AriaDataTableDemo, grid: null },
  "ui-sdk": { table: UiSdkDataTableDemo, grid: UiSdkDataGridDemo },
};

export function generateStaticParams() {
  return BASES.map((base) => ({ base: base.value }));
}

export default function BasesPage(props: PageProps<"/bases/[base]">) {
  return (
    <div className="container flex flex-col gap-4 py-4">
      <h1 className="sr-only">Bases</h1>
      <Suspense
        fallback={
          <DataTableSkeleton
            columnCount={7}
            filterCount={2}
            cellWidths={[
              "10rem",
              "30rem",
              "10rem",
              "10rem",
              "6rem",
              "6rem",
              "6rem",
            ]}
            shrinkZero
          />
        }
      >
        <BasesContent {...props} />
      </Suspense>
    </div>
  );
}

async function BasesContent({ params }: PageProps<"/bases/[base]">) {
  const { base } = await params;
  if (!isBasesEnabled || !getIsBase(base)) notFound();

  const { table: Table, grid: Grid } = DEMOS[base];

  return (
    <>
      <BasesControls base={base} />
      <BasesView table={<Table />} grid={Grid ? <Grid /> : null} />
    </>
  );
}
