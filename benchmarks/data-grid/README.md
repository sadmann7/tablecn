# Data grid benchmark

[Findings](results.md) · [Medians and ranges](numbers.md) · [Raw runs and Chrome CPU profiles](https://agent-box.tail7ca7c3.ts.net:8444/sadman/data-grid-benchmark/)

From the repository root with Node 24, pnpm and stable Google Chrome installed, run

```sh
pnpm install --frozen-lockfile && cd benchmarks/data-grid && npm ci && npm run bench
```

Repeat with `npm run bench` in this directory. On Linux without Chrome, install it with `npx playwright install --with-deps chrome` after npm ci. Chrome uses Playwright. For actual Safari on macOS, enable Remote Automation in Safari, set macOS to always show scrollbars, then use `BROWSER=safari OUT=output/safari npm run bench`. This path uses Selenium with safaridriver. Safari may reuse a browser process across fresh automation sessions. It lacks CDP heap and accessibility-tree data, so the role probe there only checks explicit DOM roles. Unsupported inputs and observers are missing data. Keep the browser foregrounded.

Each run writes JSON and the first repetition saves a screenshot. Use a new OUT directory for each experiment. The report reads every matching run in that directory. `node report.mjs output` regenerates the Markdown and SVG. Use `node report.mjs output .` to replace the checked-in tables and chart. Options can be combined.

```sh
RUNS=1 SIZES=10000 GRIDS=tablecn,ag,revo,rdg,glide OUT=output/smoke npm run bench
PROFILE=1 GRIDS=tablecn RUNS=1 SIZES=500000,1000000 OUT=output/profile npm run bench
```

Run `node verify.mjs` for a deterministic fixture check. Use `node profiles.mjs output/profile` for inclusive function totals and the last seven frames of each sampled stack, weighted by CPU profile time deltas. Inclusive totals overlap. Open a .cpuprofile in Chrome DevTools Performance. Profile builds retain function names and collect CPU samples during each action. Keep their timings and byte counts separate. RESUME=1 skips JSON files already present, including failed samples. Use only for an interrupted run of the same configuration.

## Workload

The runner bundles each adapter separately with esbuild and serves it on an ephemeral loopback port. Set GPU=1 to request Vulkan in headless Chrome on Linux. Verify renderer and canvas in JSON before treating results as accelerated. No registry entry, site route, production dependency or database. All five libraries are MIT. MUI X Pro and Handsontable are excluded because this comparison skips paid and trial keys.

| Implementation | Version | Setup |
|---|---|---|
| tablecn | [Radix source](https://github.com/sadmann7/tablecn/tree/5adf756ef2f17847a8985f2a6fa6a11422c57c75/src/registry/bases/radix) | useDataGrid, DataGrid, TooltipProvider, stable row IDs, native variants and filters. Build resolves registry icon placeholders to named Lucide imports and compiles Tailwind for the grid and Radix primitives. |
| [AG Grid Community](https://www.ag-grid.com/react-data-grid/dom-virtualisation/) | 37.0.0 | React wrapper, AllCommunityModule, client-side model, default virtualization and animation. |
| [RevoGrid](https://rv-grid.com/guide/overview) | 4.34.0 | Standalone web component with bundled sorting and filter plugin. DOM comparison, no React wrapper. |
| [adazzle react-data-grid](https://github.com/adazzle/react-data-grid) | 7.0.0-beta.64 | Controlled rows, built-in text editor, virtualized columns and rows. |
| [Glide Data Grid](https://github.com/glideapps/glide-data-grid) | 6.0.3 | **Canvas reference only**. Text display through getCellContent. Uses supported React 18.3.1 via npm aliases. Other React builds use 19.3.0. |

The checked-in run uses the linked Radix revision. The command benchmarks the local checkout, including any later changes. For that exact revision, extract [the measured adapters and runner](https://agent-box.tail7ca7c3.ts.net:8444/sadman/data-grid-benchmark/source.tar.gz) into an empty benchmarks/data-grid directory with `tar --strip-components=1 -xzf source.tar.gz` in a checkout of the linked commit.

The fixed seed (42) creates the same ordered objects for every grid. Four groups of five columns use text, a random unsigned integer, a four-state enum, ISO date text and a boolean. Values are identical, presentation follows each library. Only the first text column is edited. Grid dimensions are 1000 × 600 CSS px, rows 36 px, columns 150 px. No pagination, remote data, workers or custom overscan. Each size gets three fresh Chrome launches per grid, sequentially, rotating the starting grid between rounds.

## Reading the tables

- Times use the page clock in ms. “Paint” is a proxy from mount to finding the expected first cell at the first row plus two animation frames. Glide uses a canvas text draw. Data generation, loading code, setting up column definitions and creating the React root are outside the timer. Interactive runs from the same start through a real click and verified first-column focus. Neither measures physical display latency.
- Key times ArrowRight to second-column focus. Edit includes a double click with a 30 ms Playwright mouse delay, waiting for an editor, select all, typing z, checking the editor, Enter and verifying the displayed value. Driver round trips and two settling frames are included. Role checks use Chrome's nonignored accessibility tree. The firstFrame flag samples the first record at the first animation callback after mount. This neither verifies every row nor detects every blank paint. Presence and one arrow move cannot establish full accessibility.
- Wheel sends 30 vertical 540 px inputs. Drag presses the native scrollbar thumb and moves it 450 px in 30 steps. Both pause 12 ms between commands. FPS is animation-frame intervals divided by wall time, p95 is nearest rank and max is the longest interval in ms. Item is the approximate leading record after motion. A drag must reach at least halfway down the data. AG Grid has a shorter track below the header, so the same pointer distance travels farther. Input dispatch may slow under load. High FPS can coexist with stale or blank frames.
- Long tasks are PerformanceObserver entries overlapping the measurement. Block sums the part beyond 50 ms of each clipped duration. Sort and filter start in a timer task so synchronous work is visible to the observer. Heap is used JS MiB after forced GC following the first interaction and after both scrolls and resets. It includes the shared input and excludes native and GPU memory.
- Jumps target fixed fractions 73.183%, 16.402% and 97.361% in sequence. The adapter calls the library's scroll API or sets the grid's scrollTop using the fixed height. Failure to reach the target is recorded separately, with the observed viewport when available. Glide requires both a draw and the target visible-region origin. A miss means the requested alignment was unverified, not necessarily that the record is unreachable by other means.
- Sort is ascending numeric score. Filter then selects one status on the sorted view, chosen to exclude the previous first result. A linear scan before mount determines both expected first names. Grid APIs perform the work where provided. For controlled react-data-grid and Glide, the application supplies immutable toSorted and filter. Timings compare complete local workflows, including debounce and rendering.
- Bytes and gzip are sums across minified JS and CSS files including each adapter, runtime, theme and dependencies, excluding the shared fixture, driver, HTML and source maps. For tablecn this includes the site theme and scans all Radix UI primitives, including unused ones. This is an upper bound for that CSS setup. These are standalone costs, sensitive to module choice, theme and React version. Existing applications can share dependencies.
