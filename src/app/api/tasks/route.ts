import type { NextRequest } from "next/server";

import { getTasks } from "@/app/lib/queries";
import { tasksTableConfig } from "@/app/lib/validations";

export async function GET(request: NextRequest) {
  const query = tasksTableConfig.parse(request.nextUrl.searchParams);
  const { data, rowCount } = await getTasks(query);
  return Response.json({ rows: data, rowCount });
}
