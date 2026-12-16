import type { Metadata } from "next";

import { notFound } from "next/navigation";
import * as React from "react";

import { RowHeightSpike, type SpikeMode } from "./components/row-height-spike";

export const metadata: Metadata = {
  title: "Row height spike",
  robots: { index: false },
};

const MODES: SpikeMode[] = ["clamp", "measure", "predict"];

type SearchParams = Promise<{ mode?: string; rows?: string }>;

export default function RowHeightSpikePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  if (process.env.NODE_ENV !== "development") notFound();

  return (
    <React.Suspense>
      <RowHeightSpikeContent searchParams={searchParams} />
    </React.Suspense>
  );
}

async function RowHeightSpikeContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const mode = MODES.find((value) => value === params.mode) ?? "predict";
  const rowCount = Math.min(
    200_000,
    Math.max(1, Number.parseInt(params.rows ?? "10000", 10) || 10_000),
  );

  return (
    <RowHeightSpike
      key={`${mode}:${rowCount}`}
      mode={mode}
      rowCount={rowCount}
    />
  );
}
