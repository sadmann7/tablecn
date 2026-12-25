import type { NextRequest } from "next/server";

import { getTaskFacets } from "@/app/lib/queries";
import { tasksTableConfig } from "@/app/lib/validations";

export async function GET(request: NextRequest) {
  const { filters, joinOperator } = tasksTableConfig.parse(
    request.nextUrl.searchParams,
  );
  return Response.json(await getTaskFacets({ filters, joinOperator }));
}
