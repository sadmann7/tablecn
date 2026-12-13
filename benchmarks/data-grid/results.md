# Can tablecn claim the fastest accessible DOM grid?

**No.** In this workload, react-data-grid leads on first render and filtering, and the fastest wheel results are close to the browser's 60 Hz ceiling. Tablecn has competitive keyboard navigation and some fast jumps, but a large gap on scrolling and cold mount. No single grid wins every task.

[Full medians, ranges and failed samples](numbers.md) · [Protocol and setup](README.md) · [Per-run JSON, screenshots and profiles](https://agent-box.tail7ca7c3.ts.net:8444/sadman/data-grid-benchmark/)

![Median first row, sort, filter and wheel p95 at 100,000 rows](chart.svg)

## What was compared

Three sequential runs per grid and size, each in fresh headless Google Chrome 159.0.8154.58 on an otherwise idle high-memory Colab CPU runtime (Linux x64, 8 vCPUs, Intel Xeon 2.20 GHz, 50 GiB, SwiftShader). The browser viewport was 1280 × 800 at 1×. The [measured tablecn revision](https://github.com/sadmann7/tablecn/commit/5adf756ef2f17847a8985f2a6fa6a11422c57c75) predates a subsequent upstream overlay edit fix. The benchmark imports the local checkout on reruns.

The shared box was used for smoke tests only. An initial Colab pass exposed a blind spot in long-task observation for work executed directly inside automation. All reported timings use the subsequent pass with timer-dispatched operations. On a separate [Colab Tesla T4 run](https://agent-box.tail7ca7c3.ts.net:8444/sadman/data-grid-benchmark/gpu/), Chrome still reported SwiftShader and software canvas. Those samples are excluded. Glide uses Canvas 2D and is outside the DOM ranking.

Treat the results as relative comparisons on this machine. Three samples expose large differences but cannot settle small ones. The two controlled grids use application code for sort and filter. AG Grid includes default animation, RevoGrid includes sort debounce and tablecn renders formatted dates, switches and enum badges where some adapters show text. This compares the configured workflows. It cannot isolate the rendering engine or establish a universal ranking.

## DOM rankings

At 100k rows, tablecn placed **second in sort**, **third in filter and drag FPS**, and **fourth in mount time, edit time, wheel FPS and heap**. It sorted about 4× faster than AG Grid but took 48% longer than react-data-grid. Its wheel frames took 13.2 ms longer at p95 than RevoGrid's, nearly another frame at 60 Hz.

| 100k workflow | DOM order, best first | tablecn | Best |
|---|---|---:|---:|
| First row (ms) | react-data-grid, RevoGrid, AG Grid, tablecn | 396.5 | 60.2 |
| Interactive (ms) | react-data-grid, RevoGrid, AG Grid, tablecn | 446.2 | 99.5 |
| Wheel (FPS) | RevoGrid ≈ react-data-grid, AG Grid, tablecn | 40.4 | 60.0 |
| Drag (FPS) | react-data-grid, RevoGrid, tablecn, AG Grid | 41.2 | 50.0 |
| Jump back to 16,402 (ms) | tablecn, react-data-grid, RevoGrid, AG Grid | 44.8 | 44.8 |
| Sort (ms) | react-data-grid, tablecn, RevoGrid, AG Grid | 218.9 | 148.0 |
| Filter (ms) | react-data-grid, RevoGrid, tablecn, AG Grid | 153.1 | 47.8 |
| ArrowRight (ms) | react-data-grid, tablecn, AG Grid, RevoGrid | 29.8 | 26.1 |
| Edit (ms) | react-data-grid, AG Grid, RevoGrid, tablecn | 345.4 | 196.6 |
| Loaded JS heap (MiB) | react-data-grid, RevoGrid, AG Grid, tablecn | 105.5 | 51.9 |
| Standalone gzip (bytes) | react-data-grid, RevoGrid, tablecn, AG Grid | 256,596 | 95,572 |

The jump advantage is narrow and direction-specific. At 100k the outward jump took 59.3 ms against react-data-grid's 29.1 ms. Drag p95 was better than react-data-grid's (36.7 vs 41.8 ms) despite lower FPS. At 10k, sort already trailed react-data-grid (70.4 vs 47.6 ms), and the wheel gap was about the same. The [raw tables](numbers.md) include Glide alongside the four DOM grids.

## What to investigate first

These are hypotheses for separate experiments. Each figure below comes from either the three uninstrumented 1M runs or a separate named-build [CPU profile](https://agent-box.tail7ca7c3.ts.net:8444/sadman/data-grid-benchmark/profiles/) on the same machine. The [stack excerpts](https://agent-box.tail7ca7c3.ts.net:8444/sadman/data-grid-benchmark/profiles/stacks.txt) sum sample intervals. Parent and child times overlap. Profiler startup, idle and unattributed program time make totals unsuitable as wall-clock timings. The possible gains are estimates, not measured speedups.

1. **Startup and memory.** First row took 1,841.9 ms against react-data-grid's 57.3 ms, with 981.9 vs 499.2 MiB loaded. In the paint profile two stacks ending in `calculateRange → getMeasurements` accounted for 373.8 and 291.6 ms of self time. GC took 534.4 ms. The [core model](../../src/lib/data-grid-row-models.ts#L259) also visits every input row and keeps several indexes. Measure a fixed-height calculation and lazy row allocation separately. Halving just the two measurement stacks would remove about 330 ms of sampled work. The 483 MiB heap gap is an upper target, not all recoverable memory.
2. **Main-thread ordering and filtering.** Sort took 2,518.7 ms with 2,412 ms blocking. The sort profile spent 1,052.2 ms in a comparator path under `OL → … → QX → v` and another 821.2 ms directly in `v`. See [the index sort](../../src/lib/data-grid-row-models.ts#L493). Filtering the sorted model took 1,672.2 ms with 1,559 ms blocking, including a profiled 306.6 ms under `OL → … → QX` and 509.5 ms of GC. A separate instrumented 500k sample recorded 1,034 ms sort blocking and 824 ms filter blocking. That is consistent in scale with the previously reported ~850 ms sort, under different conditions. A worker that returns compact indexes could move seconds of CPU work off the UI thread, but transfer, reconciliation and virtual measurements would remain. RevoGrid's 108 ms filter blocking gives a concrete comparison.
3. **Editing a filtered, sorted view.** Double click through committed text took 1,403.2 ms vs 196.5 ms for react-data-grid. The edit profile shows 504.4 ms in `FL → … → PL → … → OL → …`, 101.8 ms in a path ending in `yG` and 192.8 ms of GC. The edited name participates in neither operation. Check whether the existing row-change hints can also preserve unaffected filtered and sorted results. Avoiding half of that first stack would save about 250 ms of CPU work on this sample.
4. **Scroll updates.** Wheel FPS stayed near 40 from 10k through 1M, pointing to per-frame work. The 1M wheel profile included 305.3 ms in `maybeNotify → notify → flushSync` and 35.1 ms in an `appendChild` stack. Inspect synchronous React commits and cell mount churn before changing overscan. At 40.8 FPS the mean interval is 24.5 ms. Hitting 60 requires about 7.8 ms less per frame. The profile alone cannot show that all this time can be recovered.
5. **Scroll range is a correctness constraint.** Three of three jumps to 973,610 missed in both tablecn and react-data-grid. [One recorded viewport](https://agent-box.tail7ca7c3.ts.net:8444/sadman/data-grid-benchmark/final/tablecn-1000000-1.json) shows a scrollHeight of 33,554,430 px, scrollTop of 33,553,848 and item 932,052. The [spacer](../../src/registry/bases/radix/components/data-grid/data-grid.tsx#L513) needs 36 million px. Segmented or scaled offsets could restore access to roughly 68k tail rows at this density. AG Grid and RevoGrid reached all three targets. Glide missed all three exact alignments at 1M, including an overshoot to 999,985 on the last jump.

## Accessibility and coverage

Chrome exposed grid, row and gridcell for tablecn, AG Grid, react-data-grid and Glide's canvas fallback, and treegrid, row and gridcell for RevoGrid. All 45 ArrowRight checks and edits succeeded. For tablecn the first record was present at the first animation callback in two of nine launches. That sample can precede the first browser paint. It does not establish that a user saw a blank grid, or that all rows were present. A filmstrip synchronized with paint events would test the reported missing-row issue.

The historical Safari slowdown needs a paired Mac run. Real Safari, VoiceOver, other screen readers, touch, high-refresh displays, hardware-accelerated canvas, production network loads, native paint timestamps and a full accessibility audit remain unmeasured. An animation-frame callback can run while content lags. Read the movement checks alongside FPS. A broader claim would need repeated results on representative devices, comparable rendering features and assistive technology testing of editing, focus recovery and virtualized navigation.
