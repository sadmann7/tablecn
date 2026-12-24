import { notFound, redirect } from "next/navigation";

import { DEFAULT_BASE } from "@/lib/constants";

import { isBasesEnabled } from "./lib/enabled";

export default function BasesIndexPage() {
  if (!isBasesEnabled) notFound();
  redirect(`/bases/${DEFAULT_BASE}`);
}
