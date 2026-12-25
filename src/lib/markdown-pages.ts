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

To keep a table's query in the URL, add the \`data-table-url-state\` item too. Its \`useDataTableUrlState\` hook uses [nuqs](https://nuqs.47ng.com), so wrap your app in the \`NuqsAdapter\` for your framework. Tables without it don't need nuqs.`;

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
- [Data table with TanStack Query](${SITE_URL}/data-table-query): rows loaded in the browser, with loading, refreshing and error states.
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
      `This page is a live demo of the ${SITE_NAME} data table loading rows in the browser with TanStack Query. The table's page, sorting and filters live in the URL and become the query key. The table waits until typing pauses before it changes the query, so typing a filter sends one request instead of one per key.`,
      `The filter counts come from a second query, so the rows never wait for them. The first load shows skeleton rows. Later loads keep the previous rows on screen and dim them if the load takes more than a moment. A failed request shows an error notice with a Retry button.`,
    ],
    body: `## Usage

A config names the row type and lists the columns the table filters and sorts by:

\`\`\`tsx
export const tasksTableConfig = createDataTableConfig<Task>()({
  columns: {
    title: { variant: "text" },
    status: { variant: "select" },
    estimatedHours: { variant: "number" },
    createdAt: { variant: "date" },
  },
  defaultSorting: [{ id: "createdAt", desc: true }],
});
\`\`\`

- The call has two steps because TypeScript can't infer the columns in a call that already names the row type.
- A column id the row type doesn't have is a type error, and so is default sorting on a column that isn't listed or has \`enableSorting: false\`. A nested field joins its path with \`_\`, as in \`owner_name\`.
- Name the ids of computed columns, and any other \`id\` you set yourself, second: \`createDataTableConfig<Task, "total">()({ ... })\`.

\`useDataTable\` takes the query as one controlled \`queryState\` object: the config, the \`query\` and its \`onQueryChange\`. \`useDataTableUrlState\` keeps the query in the URL and returns that object:

\`\`\`tsx
const queryState = useDataTableUrlState(tasksTableConfig);
const { query } = queryState;
const tasks = useQuery({
  queryKey: ["tasks", query],
  queryFn: ({ signal }) => fetchTasks(query, { signal }),
  placeholderData: keepPreviousData,
  retry: 1,
});
const { table } = useDataTable({
  queryState,
  columns,
  data: tasks.data?.rows,
  rowCount: tasks.data?.rowCount,
  isFetching: tasks.fetchStatus !== "idle",
  error: tasks.error,
  onRetry: () => void tasks.refetch(),
});
\`\`\`

- \`fetchTasks\` builds its request with \`tasksTableConfig.serialize(query)\`, and the route reads it back with \`tasksTableConfig.parse(searchParams)\`.
- Pass \`data\` as \`undefined\` until rows arrive, not \`[]\`: \`[]\` means an empty result. \`placeholderData: keepPreviousData\` keeps the previous page on screen while the next one loads.
- Use \`fetchStatus !== "idle"\` for \`isFetching\`, so a request paused offline shows as refreshing rather than as settled.
- \`retry: 1\` shows a server error after one retry instead of TanStack Query's default of three, which can take about 7 seconds.
- Typed text and number filters and the search box reach \`onQueryChange\` once typing pauses for 300 ms. Sorting, paging and select, date and boolean filters reach it at once. A custom control that calls \`table.setGlobalFilter\` or \`column.setFilterValue\` gets the same wait; one that calls \`onQueryChange\` itself applies at once. Text still waiting for that pause when the table unmounts isn't sent, because \`onQueryChange\` could then change a page the user already left.
- When rows are deleted or filtered away and the current page no longer exists, the table moves to the last page that does and calls \`onQueryChange\` once. It waits until loading and fetching end, so pass \`isFetching\`. A server table moves only when \`data\` is empty and \`rowCount\` says the page is gone; without \`rowCount\` it stays.

### Filter counts and ranges

\`facets\` puts a count beside each option of a select filter and sets the bounds of number filters. It's keyed by column id: counts by option value, or \`[min, max]\`. \`InferDataTableFacets\` types it from the config:

\`\`\`tsx
type TaskFacets = InferDataTableFacets<typeof tasksTableConfig>;
// { status?: Record<string, number>; estimatedHours?: [min: number, max: number]; ... }

export async function getTaskFacets(
  query: InferDataTableQuery<typeof tasksTableConfig>,
): Promise<TaskFacets> {
  ...
  return { status: { todo: 12, done: 28 }, estimatedHours: [1, 24] };
}
\`\`\`

The columns stay defined once, outside the component:

\`\`\`tsx
const facets = useQuery({
  queryKey: ["task-facets", query.filters, query.joinOperator],
  queryFn: ({ signal }) => fetchTaskFacets(query, { signal }),
  placeholderData: keepPreviousData,
});
const { table } = useDataTable({
  ...
  facets: facets.data,
});
\`\`\`

- The table works without \`facets\`, so pass \`undefined\` until they load. An option missing from its column's counts shows 0.
- \`facets\` win over \`count\` on an option and over \`min\` and \`max\` in \`meta\`. Set \`min\` and \`max\` too when a number column's facets load late, so its filter is a slider from the start instead of turning into one.
- With a config, only its \`select\` and \`number\` columns take facets. A misspelled column is a type error where the object is written, so give the function that returns it the type above. Without a config, any column id is accepted.
- Pass the same object until the facets change, as with \`columns\`. A new object on every render rebuilds the columns each time.

### Other places to keep the query

Any state works, and the object can be built inline. React state needs no extra hook:

\`\`\`tsx
const [query, setQuery] = React.useState(tasksTableConfig.defaultQuery);
const { table } = useDataTable({
  queryState: { config: tasksTableConfig, query, onQueryChange: setQuery },
  ...
});
\`\`\`

A router reads the query from its search params and writes it back with \`config.serialize\`:

\`\`\`tsx
const { table } = useDataTable({
  queryState: {
    config: tasksTableConfig,
    query: tasksTableConfig.parse(searchParams),
    onQueryChange: (next) =>
      router.replace(pathname + tasksTableConfig.serialize(next)),
  },
  ...
});
\`\`\`

To let Back step through changes, push an entry for each one, except when the second argument asks to replace it. The table does that when it moves off a page that no longer exists:

\`\`\`tsx
onQueryChange: (next, options) => {
  const url = pathname + tasksTableConfig.serialize(next);
  if (options?.replace) router.replace(url);
  else router.push(url);
},
\`\`\`

\`useDataTableUrlState\` replaces the history entry by default, so the browser's Back button skips table changes. Pass \`{ history: "push" }\` to make Back step through them.

### When the app has the last word

The table shows its latest change until \`query\` catches up, so a router that commits a step later doesn't undo typed text or a sort. Pass every query back through \`query\`; the table keeps showing a change the app drops. When the app commits a different query than the last one it was sent, such as a clamped page, the table follows it. If that query matches an earlier change, the table first waits 0.8 seconds for a newer one. Pass \`isFetching\` while a slow router is still working, and the wait starts when it ends.

Return a promise from \`onQueryChange\` when the app may answer with another query, such as page 3 for a click to page 4. The table shows the change as refreshing until the promise settles, then follows \`query\`:

\`\`\`tsx
const requestRef = React.useRef(0);

async function onQueryChange(next) {
  const request = ++requestRef.current;
  const answer = await saveQuery(next);
  if (request === requestRef.current) setQuery(answer);
}
\`\`\`

- Return a native promise and settle it once \`query\` holds the final answer. TanStack Router's \`navigate\` already returns such a promise. \`useDataTableUrlState\` returns one too.
- Only the promise for the newest change counts, so older ones can settle in any order. Ignore their answers too, as above, or a slow one replaces a newer \`query\`.
- Text the table hasn't sent yet stays when a promise settles, and goes out on top of the final \`query\`.
- A rejection also puts the table back on \`query\`. The table doesn't catch the error, so handle it with \`try\` and \`catch\` inside \`onQueryChange\`, or return the promise that \`.catch()\` gives you. Set \`query\` only once the change is accepted, because the table treats a later rollback as a new query.
- The table stays on the change while a promise is open, unless \`query\` reaches that change first. A promise that never settles is replaced by the user's next change.

### Server and client tables

- The rows in \`data\` need every field of the config's row type, and can have more. A component that takes any config for its rows adds a type parameter, \`TConfig extends AnyDataTableConfig<TData>\`, and types \`queryState\` as \`DataTableQueryState<TConfig>\`.
- A server component renders the rows for \`tasksTableConfig.parse(searchParams)\`. Pass \`{ shallow: false }\` to \`useDataTableUrlState\` so a URL change renders the server again, and pass its \`isPending\` as \`isFetching\` so the table shows refreshing meanwhile.
- With \`mode: "client"\`, the table keeps the query in the URL but sorts, filters and pages every row of \`data\` in the browser.
- A table that sorts, filters and pages \`data\` in memory and has no need to read its query leaves out \`queryState\`: \`useDataTable({ data, columns })\`. It stays on its page when \`data\` changes, or moves to the last page if its own is gone, and goes back to page 1 when sorting or filters do.
- To use one config under two ids, wrap the call in a function that takes the \`id\` and call it for each. A finished config can't be spread.

${INSTALL}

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
