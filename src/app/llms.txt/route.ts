import {
  DATA_GRID_DOCS_URL,
  DATA_TABLE_DOCS_URL,
  INSTALL,
  MARKDOWN_PAGES,
  WHEN_TO_USE,
} from "@/lib/markdown-pages";
import { GITHUB_URL, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export function GET() {
  const demos = Object.entries(MARKDOWN_PAGES)
    .map(
      ([pathname, page]) =>
        `- [${page.title}](${SITE_URL}${pathname}): ${page.description}`,
    )
    .join("\n");

  const body = `# ${SITE_NAME}

> ${SITE_DESCRIPTION}

${SITE_NAME} is a demo site for two copy-paste React components, a data table and a data grid, built on shadcn/ui and TanStack Table. The components install from the Dice UI registry and are documented on diceui.com. Every demo page also returns Markdown when requested with \`Accept: text/markdown\`.

${WHEN_TO_USE}

${INSTALL}

## Docs

- [Data table](${DATA_TABLE_DOCS_URL}): installation, usage, filters, sorting and API reference.
- [Data grid](${DATA_GRID_DOCS_URL}): installation, usage, cell variants, keyboard shortcuts and API reference.

## Demos

${demos}

## Optional

- [Source code](${GITHUB_URL}): the demo app and the component registry.
- [Sitemap](${SITE_URL}/sitemap.xml)
`;

  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
