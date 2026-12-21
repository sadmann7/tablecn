# [tablecn](https://tablecn.com)

Data table and data grid components built with shadcn/ui, featuring sorting, filtering, pagination, infinite scrolling, and real-time collaboration.

[![tablecn](./public/images/screenshot.png)](https://tablecn.com)

## Documentation

See the [documentation](https://diceui.com/docs/components/base/data-table) to get started.

### Mark invalid data grid cells

Validate rows in your app after a paste, an import, or a save. Pass each issue as a `CellError` with a stable `rowId`, a `columnId`, and a `message`. The [data grid demo](https://tablecn.com/data-grid) checks edited and pasted email addresses.

```tsx
const { table, ...gridProps } = useDataGrid({
  data,
  columns,
  getRowId: (row) => row.id,
  onDataChange: setData,
})

function onSaveRejected(errors: CellError[]) {
  table.setCellErrors(errors)
}
```

Call `table.setCellErrors` from an event handler or a save callback. It accepts an array or an updater like `(errors) => errors.filter((error) => error.rowId !== savedId)`. Pass `[]` to clear all errors. The grid leaves errors in place until your app updates them. The one exception is pasted text the grid can't read: it skips that cell, adds an error, and removes that error once an edit, paste, or `updateCells` call changes that cell.

- Use `initialState.cellErrors` for initial errors, or pass `state: { cellErrors }` and `onCellErrorsChange: setCellErrors` to control them with React state.
- `table.getCellErrors()` returns the full list. `table.getCellErrorsByRowId()` returns a memoized map keyed by row ID, then column ID.
- A `number` column reads pasted thousands separators, currency signs, percentages, and accounting negatives like `(12.50)`. A lone `.` or `,` before three digits, as in `1.234` or `$2,000`, means different numbers in different locales. The grid reads it from the other values pasted into the same column first, then from a leading `$`, `£`, `¥`, `₹`, or `₩` sign, where a comma marks thousands, then from the browser's locale. It skips values that stay ambiguous, aren't finite, or would lose precision. Set `meta.parseValue` on a column that knows its source format.
- `cell.getError()` returns the first error for that cell or `null`. The grid marks the cell with `aria-invalid` and links its message through `aria-describedby`. Hover over the cell to read the message outside edit mode.

### Format data grid cells on the server

Number and date cells use the `locale` option of `useDataGrid`, or the browser's locale when it isn't set. An app that renders the grid on the server should set `locale`, for example from the request's `Accept-Language` header or the user's settings, so the text doesn't switch to the browser's locale after load.

```tsx
const { table, ...gridProps } = useDataGrid({
  data,
  columns,
  getRowId: (row) => row.id,
  locale: "de-DE",
})
```

- Without `locale`, the server and the first render in the browser use `en-US`, then cells switch to the browser's locale.
- Date strings like `2024-01-15` show the same day in every timezone. `Date` values show the browser's local day.

### Customize the data grid context menu

Pass `contextMenuItems` to add your own items. It gets the IDs of the rows in the selection, in grid order. Return any of `label`, `start`, and `end`, or `undefined` to leave the menu as it is.

```tsx
const { table, ...gridProps } = useDataGrid({
  data,
  columns,
  getRowId: (row) => row.id,
  enableCut: false,
})

<DataGrid
  {...gridProps}
  table={table}
  contextMenuHiddenItems={["clear"]}
  contextMenuItems={(rowIds) => ({
    label: `${rowIds.length} selected`,
    start: (
      <DropdownMenuItem onSelect={() => openDetails(rowIds)}>
        Details
      </DropdownMenuItem>
    ),
    end: (
      <DropdownMenuItem variant="destructive" onSelect={() => remove(rowIds)}>
        Remove
      </DropdownMenuItem>
    ),
  })}
/>
```

- Use your base's `DropdownMenuItem`. Its handler is `onSelect` on Radix and UI SDK, and `onClick` on Base UI.
- `label` is a heading at the top of the menu. `start` items go before the built-in ones and `end` items after them.
- `contextMenuHiddenItems` hides built-in items: `"copy"`, `"cut"`, `"paste"`, `"clear"`, or `"deleteRows"`. Their keyboard shortcuts keep working.
- `enableCut: false` in `useDataGrid` turns cutting off completely: the Ctrl/Cmd+X shortcut, the menu item, and `table.cutSelectedCells()`.
- Paste shows when `enablePaste` is on.

### Respect reduced motion

The components animate with CSS, and most of that CSS lives in the shadcn/ui files you already own. To finish every animation and transition instantly for people who ask their OS to reduce motion, add one rule to your global stylesheet:

```bash
npx shadcn@latest add https://tablecn.com/r/reduced-motion.json
```

- The rule covers your whole app, not only the tables, so it's a separate item and the data table and data grid don't install it for you.
- Nothing changes for people who haven't asked for reduced motion.
- Loading spinners stand still while reduced motion is on, so pair them with text.
- Script animations, such as `element.animate`, need their own `prefers-reduced-motion` check.

## Tech Stack

- **Framework:** [Next.js](https://nextjs.org)
- **Styling:** [Tailwind CSS](https://tailwindcss.com)
- **UI Components:** [shadcn/ui](https://ui.shadcn.com)
- **Table:** [TanStack Table](https://tanstack.com/table/latest)
- **Reactive store:** [TanStack DB](https://tanstack.com/db/latest)
- **Database:** [PostgreSQL](https://www.postgresql.org)
- **ORM:** [Drizzle ORM](https://orm.drizzle.team)
- **Validation:** [Zod](https://zod.dev)
- **Multiplayer:** [PartyServer](https://github.com/cloudflare/partykit/tree/main/packages/partyserver) on Cloudflare Durable Objects

## Features

- [x] Server-side pagination, sorting, and filtering
- [x] Customizable columns
- [x] Auto generated filters from column definitions
- [x] `Notion/Airtable` like advanced filtering
- [x] `Linear` like filter menu for command palette filtering
- [x] Action bar on row selection
- [x] Infinite scrolling with virtualization
- [x] Real-time collaboration

## Running Locally

### Quick Setup (with Docker)

1. **Clone the repository**

   ```bash
   git clone https://github.com/sadmann7/tablecn
   cd tablecn
   ```

1. **Copy the environment variables**

   ```bash
   cp .env.example .env
   ```

1. **Run the setup**

   ```bash
   pnpm ollie
   ```

   This installs dependencies, starts the Docker PostgreSQL instance, pushes the schema, and seeds sample data.

### Manual Setup

1. **Clone the repository**

   ```bash
   git clone https://github.com/sadmann7/tablecn
   cd tablecn
   ```

1. **Install dependencies**

   ```bash
   pnpm install
   ```

1. **Set up environment variables**

   ```bash
   cp .env.example .env
   ```

   Update `.env` with your database credentials.

1. **Start the database and dev server**

   ```bash
   pnpm db:start   # start the PostgreSQL container
   pnpm db:setup   # push schema and seed data
   pnpm dev        # start the Next.js dev server
   ```

### Multiplayer

To run the multiplayer demo locally:

```bash
pnpm dev:multiplayer
```

This starts the Next.js dev server and the [PartyServer](https://github.com/cloudflare/partykit/tree/main/packages/partyserver) worker (via `wrangler dev`) concurrently. Each room keeps its rows in its Durable Object's storage and seeds them the first time it's opened, so no database is needed.

Rooms are temporary: each one resets to fresh seed rows 10 minutes after its last user leaves. When two people edit the same cell at once, the last write wins.

## Deployment

Follow the deployment guides for [Vercel](https://create.t3.gg/en/deployment/vercel), [Netlify](https://create.t3.gg/en/deployment/netlify), and [Docker](https://create.t3.gg/en/deployment/docker).

The multiplayer demo runs on [PartyServer](https://github.com/cloudflare/partykit/tree/main/packages/partyserver) as a Cloudflare Worker with Durable Objects, deployed separately to your Cloudflare account:

```bash
pnpm deploy:multiplayer
```

Set `NEXT_PUBLIC_PARTYKIT_HOST` in your deployment environment variables to the worker's host (for example `tablecn.<your-subdomain>.workers.dev`) after deploying.

## Credits

- [shadcn/ui](https://github.com/shadcn-ui/ui/tree/main/apps/v4/app/(app)/examples/tasks) - For the initial implementation of the data table.
