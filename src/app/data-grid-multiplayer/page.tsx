import type { Metadata } from "next";

import { Suspense } from "react";

import { JsonLd } from "@/components/json-ld";
import { PageIntro } from "@/components/page-intro";
import { env } from "@/env";
import { getPageMetadata } from "@/lib/markdown-pages";

import { DataGridMultiplayerRoom } from "./components/data-grid-multiplayer-room";
import { DataGridMultiplayerSkeleton } from "./components/data-grid-multiplayer-skeleton";

export const metadata: Metadata = getPageMetadata("/data-grid-multiplayer");

export default function DataGridMultiplayerPage() {
  return (
    <>
      <PageIntro pathname="/data-grid-multiplayer" />
      <JsonLd pathname="/data-grid-multiplayer" />
      <Suspense fallback={<DataGridMultiplayerSkeleton />}>
        <DataGridMultiplayerRoom isUploadConfigured={!!env.UPLOADTHING_TOKEN} />
      </Suspense>
    </>
  );
}
