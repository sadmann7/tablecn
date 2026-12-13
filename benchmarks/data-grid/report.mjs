import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { relative } from "node:path";

const dir = process.argv[2] ?? "output";
const dest = process.argv[3] ?? dir;
const protocol = relative(dest, "README.md").replaceAll("\\", "/");
const rows = readdirSync(dir)
  .filter((f) => /-\d+-\d+\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(dir + "/" + f)));
if (!rows.length) throw Error("No benchmark samples in " + dir);
const environments = new Set(
  rows
    .filter((r) => r.browser)
    .map((r) => JSON.stringify([r.system, r.browser, r.renderer])),
);
if (environments.size > 1)
  throw Error(
    "Separate machines and browsers into different output directories",
  );
const names = {
  tablecn: "tablecn",
  ag: "AG Grid",
  rdg: "react-data-grid",
  revo: "RevoGrid",
  glide: "Glide (canvas)",
};
const sizes = [...new Set(rows.map((r) => r.size))].sort((a, b) => a - b);
const metrics = {
  "Render and input (ms)": [
    "paint",
    "interactive",
    "key",
    "edit",
    "jump0",
    "jump1",
    "jump2",
  ],
  "Operations (ms and counts)": [
    "sort.ms",
    "sort.tasks",
    "sort.block",
    "filter.ms",
    "filter.tasks",
    "filter.block",
  ],
  Wheel: [
    "wheel.fps",
    "wheel.p95",
    "wheel.max",
    "wheel.tasks",
    "wheel.block",
    "wheel.item",
  ],
  "Thumb drag": [
    "drag.fps",
    "drag.p95",
    "drag.max",
    "drag.tasks",
    "drag.block",
    "drag.item",
  ],
  "Memory (MiB) and bundle (bytes)": [
    "loadHeap",
    "scrollHeap",
    "bytes",
    "gzip",
  ],
};
const lines = [
  "# Measurements",
  "",
  [
    rows.find((r) => r.browser)?.browser.join(" ") ?? "Browser unavailable",
    ...rows[0].system,
    rows.find((r) => r.renderer)?.renderer,
  ]
    .filter(Boolean)
    .join(" · "),
  "",
  `Each cell is the median [minimum–maximum]. A fraction indicates partial coverage. A dash means unavailable. See the [protocol](${protocol}) for units, caveats and validation.`,
  "",
];

for (const size of sizes) {
  const groups = Object.keys(names)
    .map((g) => rows.filter((r) => r.grid === g && r.size === size))
    .filter((g) => g.length);
  lines.push("## " + fmt(size) + " rows", "");
  for (const [title, keys] of Object.entries(metrics)) {
    lines.push(
      "### " + title,
      "",
      "| Grid | " + keys.join(" | ") + " |",
      "|---|" + "---:|".repeat(keys.length),
    );
    for (const g of groups)
      lines.push(
        "| " +
          names[g[0].grid] +
          " | " +
          keys.map((k) => cell(g, k)).join(" | ") +
          " |",
      );
    lines.push("");
  }
  lines.push(
    "### Roles and failures",
    "",
    "| Grid | Roles observed | Successful ArrowRight | Item 0 at first rAF | Failures by run |",
    "|---|---|---:|---:|---|",
  );
  for (const g of groups)
    lines.push(
      `| ${names[g[0].grid]} | ${[...new Set(g.flatMap((r) => r.roles ?? []))].join(", ") || "—"} | ${values(g, "key").length}/${g.length} | ${g.filter((r) => r.firstFrame).length}/${g.length} | ${g.map((r) => Object.keys(r.errors).join(", ") || "none").join(" / ")} |`,
    );
  lines.push("");
}

function cell(group, key) {
  const v = values(group, key);
  if (!v.length) return "—";
  const spread =
    v[0] === v.at(-1) ? "" : " [" + fmt(v[0]) + "–" + fmt(v.at(-1)) + "]";
  return (
    fmt(median(v)) +
    spread +
    (v.length === group.length ? "" : " " + v.length + "/" + group.length)
  );
}

function median(v) {
  return (v[Math.floor((v.length - 1) / 2)] + v[Math.floor(v.length / 2)]) / 2;
}

writeFileSync(dest + "/numbers.md", lines.join("\n"));

const panels = ["paint", "sort.ms", "filter.ms", "wheel.p95"];
const titles = ["First row", "Sort", "Filter after sort", "Wheel p95"];
const chart = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="600" viewBox="0 0 1000 600">',
  '<rect width="100%" height="100%" fill="#fafaf8"/>',
  '<g font-family="system-ui,sans-serif" fill="#122132">',
];

const size = sizes.includes(100000) ? 100000 : sizes[0];
label(
  24,
  40,
  fmt(size) + " rows  /  Median milliseconds  /  Lower is better",
  24,
);
label(
  24,
  68,
  "Independent scales per panel. Canvas shown separately in gray. Missing measurements use a dash.",
);
for (const [i, key] of panels.entries()) {
  const left = 24 + (i % 2) * 490;
  const top = 118 + Math.floor(i / 2) * 240;
  label(left, top, titles[i], 19);
  const bars = Object.keys(names).map((grid) => ({
    grid,
    value: median(
      values(
        rows.filter((r) => r.size === size && r.grid === grid),
        key,
      ),
    ),
  }));
  const max = Math.max(...bars.map((b) => b.value || 0));
  for (const [j, { grid, value }] of bars.entries()) {
    const y = top + 34 + 34 * j;
    label(left, y, names[grid]);
    const width = max ? (260 * (value || 0)) / max : 0;
    chart.push(
      `<rect x="${left + 122}" y="${y - 14}" width="${width}" height="17" fill="${grid === "tablecn" ? "#047857" : grid === "glide" ? "#89949c" : "#345481"}"/>`,
    );
    label(left + 130 + width, y, Number.isFinite(value) ? fmt(value) : "—");
  }
}

function values(group, key) {
  return group
    .map((r) => key.split(".").reduce((v, k) => v?.[k], r))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
}

function fmt(n) {
  return Number(n.toFixed(1)).toLocaleString("en-US");
}

function label(x, y, text, size = 14) {
  chart.push(`<text x="${x}" y="${y}" font-size="${size}">${text}</text>`);
}

chart.push("</g></svg>");
writeFileSync(dest + "/chart.svg", chart.join("\n"));
