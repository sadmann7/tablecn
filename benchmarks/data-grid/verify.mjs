import { deepStrictEqual, equal, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const fixture = readFileSync("fixture.mjs", "utf8");
const window = {};
runInNewContext(fixture, {
  window,
  location: { search: "?size=10000&grid=tablecn" },
  URLSearchParams,
  PerformanceObserver: { supportedEntryTypes: [] },
  document: { querySelector: () => null },
});
const { fields, rows, expected, match } = window;
equal(fields.length, 20);
equal(rows.length, 10000);
equal(rows[0].score, 1083814273);
const sorted = rows.toSorted((a, b) => a.score - b.score);
equal(expected.sort, sorted[0].name);
equal(expected.filter, sorted.find((r) => r.status === match).name);
deepStrictEqual([expected.sort, expected.filter], ["Item 3149", "Item 2114"]);
for (const { key } of fields) ok(rows.every((row) => Object.hasOwn(row, key)));
console.log("Seed, 20 fields and both result oracles verified.");
