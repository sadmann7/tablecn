import { readdirSync, readFileSync } from "node:fs";
const dir = process.argv[2] ?? "output/profile";
for (const file of readdirSync(dir)
  .filter((name) => name.endsWith(".cpuprofile"))
  .sort()) {
  const { nodes, samples, timeDeltas } = JSON.parse(
    readFileSync(dir + "/" + file),
  );
  const parents = new Map();
  const names = new Map();
  for (const node of nodes) {
    names.set(node.id, node.callFrame.functionName || "(anonymous)");
    for (const child of node.children ?? []) parents.set(child, node.id);
  }
  const stacks = new Map();
  const totals = new Map();
  let total = 0;
  for (const [i, id] of samples.entries()) {
    const time = timeDeltas[i] / 1000;
    total += time;
    const path = [];
    for (let current = id; current; current = parents.get(current))
      path.unshift(names.get(current));
    for (const name of new Set(path))
      totals.set(name, (totals.get(name) ?? 0) + time);
    const stack = path.slice(-7).join(" > ");
    stacks.set(stack, (stacks.get(stack) ?? 0) + time);
  }
  console.log("\n" + file + "  " + Math.round(total) + " ms sampled");
  for (const counts of [totals, stacks]) {
    for (const [name, time] of [...counts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12))
      console.log(time.toFixed(1).padStart(9), name);
  }
}
