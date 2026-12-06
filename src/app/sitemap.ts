import type { MetadataRoute } from "next";

import { MARKDOWN_PAGES } from "@/lib/markdown-pages";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date().toISOString();

  return Object.keys(MARKDOWN_PAGES).map((pathname) => ({
    url: pathname === "/" ? SITE_URL : `${SITE_URL}${pathname}`,
    lastModified,
  }));
}
