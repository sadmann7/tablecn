import type { Metadata } from "next";

import {
  DOCS_URL,
  GITHUB_URL,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
} from "@/lib/site";

interface MarkdownPage {
  title: string;
  description: string;
  intro: string[];
  body: string;
}

export const DATA_TABLE_DOCS_URL = `${DOCS_URL}/data-table`;
export const DATA_GRID_DOCS_URL = `${DOCS_URL}/data-grid`;

export const WHEN_TO_USE = `## When to use which

- **Data table**: read-mostly lists such as admin pages, task lists and search results. It keeps pagination, sorting and filters in the URL, so a server can query only the rows it needs, and it also runs on rows already on the client. Pick it when rows are viewed, filtered and acted on in bulk, not edited cell by cell.
- **Data grid**: spreadsheet-like editing of rows held on the client. It virtualizes rows and columns, so it stays fast with hundreds of thousands of rows, and supports keyboard navigation, cell selection, copy and paste, undo and redo, and inline cell editors. Pick it when people edit values in place.`;

export const INSTALL = `## Install

Both components install into your project through the shadcn CLI from the Dice UI registry, as the [documentation](${DATA_TABLE_DOCS_URL}) describes:

\`\`\`bash
npx shadcn@latest add "@diceui/data-table"
npx shadcn@latest add "@diceui/data-grid"
\`\`\`

The data table keeps its state in the URL with [nuqs](https://nuqs.47ng.com), so wrap your app in the \`NuqsAdapter\` for your framework.`;

const LINKS = `## Links

- [Data table documentation](${DATA_TABLE_DOCS_URL})
- [Data grid documentation](${DATA_GRID_DOCS_URL})
- [Source code](${GITHUB_URL})
- [llms.txt](${SITE_URL}/llms.txt)`;

export const MARKDOWN_PAGES = {
  "/": {
    title: "Data Table",
    description: SITE_DESCRIPTION,
    intro: [
      `${SITE_NAME} is the home of two open source React components built with shadcn/ui and TanStack Table: a server-side data table and a spreadsheet-like data grid. You copy them into your project with the shadcn CLI and own the code.`,
      `This page is a live demo of the data table. It reads tasks from PostgreSQL through Drizzle, with pagination, sorting and filtering done on the server. Switch between server and client data modes, and between plain, advanced (Notion and Airtable style) and command (Linear style) filters. Selecting rows opens an action bar for bulk updates, export and deletion.`,
    ],
    body: `${WHEN_TO_USE}

${INSTALL}

## Demos

- [Data table](${SITE_URL}/): server-side pagination, sorting and filtering.
- [Data table with TanStack Query](${SITE_URL}/data-table-query), [with a fetcher](${SITE_URL}/data-table-fetcher), [with a controlled query](${SITE_URL}/data-table-controlled) and [with Load more](${SITE_URL}/data-table-cursor): rows loaded in the browser, with loading, error and Load more states.
- [Data grid](${SITE_URL}/data-grid): editable grid with up to 500,000 rows.
- [Data grid multiplayer](${SITE_URL}/data-grid-multiplayer): real-time collaboration in shared rooms.
- [Data grid rapid](${SITE_URL}/data-grid-rapid): live market data updating many times a second.
- [Data grid DOOM](${SITE_URL}/data-grid-doom): DOOM rendered as colored grid cells.

${LINKS}`,
  },
  "/data-grid": {
    title: "Data Grid",
    description:
      "A spreadsheet-like data grid for shadcn/ui with virtualization, keyboard navigation, cell editing, copy and paste, and undo and redo.",
    intro: [
      `This page is a live demo of the ${SITE_NAME} data grid. It renders 10,000, 100,000 or 500,000 generated rows on the client, virtualized so only the visible cells mount.`,
      `Try selecting ranges of cells, editing them in place, pasting from a spreadsheet, searching, sorting and filtering, adding and deleting rows, and undoing changes.`,
    ],
    body: `${WHEN_TO_USE}

${INSTALL}

${LINKS}`,
  },
  "/data-grid-multiplayer": {
    title: "Data Grid Multiplayer",
    description:
      "Real-time collaboration for the data grid, with shared rooms and presence.",
    intro: [
      `This page is a live demo of the ${SITE_NAME} data grid with real-time collaboration. Everyone in a room sees who is in the room, which cells others have focused, and their edits as they happen. Rooms run on PartyServer on Cloudflare Durable Objects, and rows sync through TanStack DB.`,
      `The multiplayer layer is part of this demo app, not of the installable data grid component.`,
    ],
    body: `${INSTALL}

${LINKS}`,
  },
  "/data-grid-rapid": {
    title: "Data Grid Rapid",
    description:
      "The data grid under live data, with prices updating many times a second, flashing cells and sparklines.",
    intro: [
      `This page is a stress demo of the ${SITE_NAME} data grid. Simulated market data updates many times a second, with cells that flash on change and sparklines that redraw, while the page reports frames per second.`,
    ],
    body: `${INSTALL}

${LINKS}`,
  },
  "/data-grid-doom": {
    title: "Data Grid DOOM",
    description: "DOOM rendered as colored cells in the data grid.",
    intro: [
      `This page runs DOOM and draws each frame into the cells of the ${SITE_NAME} data grid, as a showcase of how many cell updates the grid can take.`,
      `Frames are 192 by 120 cells by default, and the resolution goes up to the native 320 by 200. Move with W and S or the up and down arrows, sidestep with A and D, turn with the left and right arrows, fire with F or Ctrl (or a click while playing), use doors and switches with E or Space, run with Shift, and switch weapons with 1 to 7.`,
    ],
    body: `${INSTALL}

${LINKS}`,
  },
  "/data-table-launch": {
    title: "Data Table Launch",
    description: "A self-playing launch demo of the tablecn data table.",
    intro: [
      `This page plays a scripted, self-playing walkthrough of the ${SITE_NAME} data table.`,
    ],
    body: `${INSTALL}

${LINKS}`,
  },
  "/data-table-query": {
    title: "Data Table with TanStack Query",
    description:
      "A data table whose rows come from TanStack Query, keyed by the table's query.",
    intro: [
      `This page is a live demo of the ${SITE_NAME} data table loading rows in the browser with TanStack Query. The table's query (page, sorting and filters) lives in the URL and becomes the query key, so each change fetches one page from a JSON API route.`,
      `While a request runs the table shows a skeleton on first load and keeps the previous rows dimmed on later loads. If a request fails it shows the error with a Retry button.`,
    ],
    body: `${INSTALL}

${LINKS}`,
  },
  "/data-table-fetcher": {
    title: "Data Table with a fetcher",
    description:
      "A data table whose rows come from useDataTableFetch, a small fetch hook for apps without TanStack Query.",
    intro: [
      `This page is a live demo of the ${SITE_NAME} data table loading rows with useDataTableFetch, a small hook for apps that don't use TanStack Query. It cancels stale requests, keeps the previous rows while the next page loads, and retries on request.`,
    ],
    body: `${INSTALL}

${LINKS}`,
  },
  "/data-table-controlled": {
    title: "Data Tables with a controlled query",
    description:
      "Two data tables on one page, each holding its query in local state instead of the URL.",
    intro: [
      `This page shows two ${SITE_NAME} data tables side by side, open tasks and closed tasks. Each holds its page, sorting and filters in React state instead of the URL, so the two never share or overwrite each other's state.`,
    ],
    body: `${INSTALL}

${LINKS}`,
  },
  "/data-table-cursor": {
    title: "Data Table with Load more",
    description:
      "A data table that loads keyset pages with useInfiniteQuery and appends each page with a Load more row.",
    intro: [
      `This page is a live demo of the ${SITE_NAME} data table with cursor pagination. Rows load newest first in keyset pages through TanStack Query's useInfiniteQuery, and a Load more row at the end of the table appends the next page and moves focus to its first row.`,
    ],
    body: `${INSTALL}

${LINKS}`,
  },
} satisfies Record<string, MarkdownPage>;

export type MarkdownPathname = keyof typeof MARKDOWN_PAGES;

export function getMarkdownPage(pathname: string) {
  if (!Object.hasOwn(MARKDOWN_PAGES, pathname)) return null;
  const page = MARKDOWN_PAGES[pathname as MarkdownPathname];

  return `# ${page.title}

> ${page.description}

${[...page.intro, page.body].join("\n\n")}
`;
}

export function getMarkdownNotFound() {
  return `# Page not found

There is no page at this address on ${SITE_NAME}.

- [Home](${SITE_URL}/)
- [llms.txt](${SITE_URL}/llms.txt)
- [Sitemap](${SITE_URL}/sitemap.xml)
- [Data table documentation](${DATA_TABLE_DOCS_URL})
- [Data grid documentation](${DATA_GRID_DOCS_URL})
`;
}

export function getPageMetadata(pathname: MarkdownPathname): Metadata {
  const page = MARKDOWN_PAGES[pathname];
  return { title: page.title, description: page.description };
}
