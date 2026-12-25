import type { NextRequest } from "next/server";

import { getTaskFacets } from "@/app/lib/queries";
import { tasksTableConfig } from "@/app/lib/validations";

export async function GET(request: NextRequest) {
  const query = tasksTableConfig.parse(request.nextUrl.searchParams);
  return Response.json(await getTaskFacets(query));
}
