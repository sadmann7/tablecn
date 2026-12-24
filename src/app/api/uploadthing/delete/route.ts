import { NextResponse } from "next/server";
import { UTApi } from "uploadthing/server";
import { z } from "zod";

import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { getIsUploadDeleteTokenValid } from "@/lib/upload-delete-token";

const utapi = new UTApi();

const deleteFilesSchema = z.object({
  files: z
    .array(
      z.object({
        key: z.string().min(1).max(256),
        token: z.string().min(1).max(256),
      }),
    )
    .min(1)
    .max(100),
});

export async function POST(request: Request) {
  const rateLimit = await checkRateLimit();
  if (!rateLimit.success) {
    return rateLimitResponse(rateLimit);
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = deleteFilesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { files } = parsed.data;

  try {
    if (
      !files.every(({ key, token }) => getIsUploadDeleteTokenValid(key, token))
    ) {
      return NextResponse.json(
        { error: "You can only delete files you uploaded" },
        { status: 403 },
      );
    }

    const result = await utapi.deleteFiles(files.map((file) => file.key));

    return NextResponse.json({ success: true, result });
  } catch (error) {
    console.error("Error deleting files:", error);
    return NextResponse.json(
      { error: "Failed to delete files" },
      { status: 500 },
    );
  }
}
