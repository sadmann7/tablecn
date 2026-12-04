import { type NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  if (!getIsMarkdownPreferred(request.headers.get("accept"))) return;
  return NextResponse.rewrite(
    new URL(`/markdown${request.nextUrl.pathname}`, request.url),
  );
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/|api/|r/|markdown(?:/|$)|.*\\.).*)",
      has: [{ type: "header", key: "accept", value: ".*text/markdown.*" }],
    },
  ],
};

function getIsMarkdownPreferred(accept: string | null) {
  if (!accept) return false;
  const markdown = getQuality(accept, "text/markdown");
  return markdown > 0 && markdown >= getQuality(accept, "text/html");
}

function getQuality(accept: string, type: string) {
  for (const part of accept.split(",")) {
    const [mediaType, ...params] = part.trim().split(";");
    if (mediaType?.trim().toLowerCase() !== type) continue;
    const quality = params
      .map((param) => param.trim().split("="))
      .find(([key]) => key === "q")?.[1];
    return quality ? Number.parseFloat(quality) : 1;
  }
  return 0;
}
