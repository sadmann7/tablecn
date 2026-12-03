# Review

tablecn ships copy-paste components through a shadcn registry. A bug here lands in other people's apps, so failure means a component that breaks, drifts, or slows down after someone copies it.

`pnpm check` and `pnpm test` cover lint, format, types, base drift, the registry manifest, and the form of comments; CI adds e2e, axe, and screen reader runs. Don't re-review what they catch.

## What to look for

- **Bases drift.** A fix in one copy under `src/registry/bases` and not the others is a bug, even when `check:bases` passes after `--update`. A change to `registry/base-differences.json` needs a reason.
- **Public API.** Props, hook options, and column meta are used by people who copied an older version. Renames and removed options need the docs and the demos updated in the same change.
- **Data grid interaction.** Focus, selection, keyboard navigation, cell editing, undo/redo, and pinned columns. Check the keyboard path, not only the pointer path.
- **Render cost.** The grid is virtualized. Look for new re-renders per cell, per scroll, or per keystroke, unstable references passed to rows, and extra URL writes.
- **Server and data.** Filters and sorts build SQL through Drizzle. Look for user input reaching raw SQL and for filters that silently drop rows.
- **Multiplayer.** `party/types.ts` is shared by the client and the room server. Message changes need both sides updated.
- **Fixes.** A bug fix names the cause and fixes it, not the symptom.
- **Comments.** Comments that restate the code, narrate steps, or explain the fix. Lint checks the form and JSDoc placement, not whether a comment earns its place.

## Skip

- `pnpm-lock.yaml`, `drizzle/` migrations, `public/r`, `recordings/`, `test-results/`.

## Format

- Start with a count: `N important, N nit, N pre-existing`. Say plainly when nothing needs fixing.
- Every finding gives `file:line` and the input or state that breaks.
- At most three nits.
