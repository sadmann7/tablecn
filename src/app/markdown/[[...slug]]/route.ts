import { getMarkdownNotFound, getMarkdownPage } from "@/lib/markdown-pages";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/markdown/[[...slug]]">,
) {
  const { slug } = await params;
  const pathname = `/${slug?.join("/") ?? ""}`;
  const page = getMarkdownPage(pathname);

  return new Response(page ?? getMarkdownNotFound(pathname), {
    status: page ? 200 : 404,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      Vary: "Accept",
    },
  });
}
