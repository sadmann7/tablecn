import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import sitemap from "@/app/sitemap";
import {
  getMarkdownPage,
  getPageMetadata,
  MARKDOWN_PAGES,
  type MarkdownPathname,
} from "@/lib/markdown-pages";
import { SITE_URL } from "@/lib/site";

const APP_DIR = path.resolve(import.meta.dirname, "../../app");
const DEV_ONLY_PAGE = /process\.env\.NODE_ENV[\s\S]*notFound\(\)/;

describe("public pages", () => {
  const publicRoutes = discoverPublicRoutes(APP_DIR);

  it("registers every public app route in MARKDOWN_PAGES", () => {
    expect(Object.keys(MARKDOWN_PAGES).sort()).toEqual(publicRoutes);
  });

  it("lists every public route once with canonical URLs in sitemap", () => {
    const urls = sitemap().map((entry) => entry.url);
    const expected = publicRoutes.map((route) =>
      route === "/" ? SITE_URL : `${SITE_URL}${route}`,
    );

    expect(new Set(urls).size).toBe(urls.length);
    expect([...urls].sort()).toEqual([...expected].sort());
  });

  it("provides metadata and markdown for every public route", () => {
    for (const route of publicRoutes) {
      const pathname = route as MarkdownPathname;
      const page = MARKDOWN_PAGES[pathname];
      const metadata = getPageMetadata(pathname);
      expect(metadata.title).toBe(page.title);
      expect(metadata.description).toBe(page.description);
      expect(getMarkdownPage(route)).toContain(`# ${page.title}`);
    }

    expect(getMarkdownPage("/does-not-exist")).toBeNull();
    expect(getMarkdownPage("/toString")).toBeNull();
  });
});

function discoverPublicRoutes(rootDir: string) {
  const routes: string[] = [];

  function walk(dir: string) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (entry.name !== "page.tsx") continue;
      if (DEV_ONLY_PAGE.test(readFileSync(fullPath, "utf8"))) continue;

      const relativeDir = path.relative(rootDir, dir);
      const segments = relativeDir
        .split(path.sep)
        .filter((segment) => segment && !/^\(.+\)$/.test(segment));
      routes.push(segments.length === 0 ? "/" : `/${segments.join("/")}`);
    }
  }

  walk(rootDir);
  return routes.sort();
}
