const params = new URLSearchParams(location.search);
const count = Number(params.get("size"));
const grid = params.get("grid");

const states = (window.states = ["open", "closed", "pending", "paused"]);
const dates = Array.from({ length: 365 }, (_, i) =>
  new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10),
);
const keys = ["name", "score", "status", "date", "active"];
window.fields = Array.from({ length: 20 }, (_, i) => ({
  key: keys[i % 5] + (i < 5 ? "" : Math.floor(i / 5)),
  variant: ["text", "number", "select", "date", "boolean"][i % 5],
}));
const names = Array.from({ length: 500 }, (_, i) => "Group " + i);
const random = seededRandom(42);
const rows = (window.rows = Array.from({ length: count }, (_, i) => {
  const row = { id: String(i) };
  for (let j = 0; j < 4; j++) {
    const suffix = j || "";
    row["name" + suffix] = j ? names[random() % 500] : "Item " + i;
    row["score" + suffix] = random();
    row["status" + suffix] = states[random() >>> 30];
    row["date" + suffix] = dates[random() % 365];
    row["active" + suffix] = random() > 2147483647;
  }
  return row;
}));

function seededRandom(seed) {
  return function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed;
  };
}

const min = (a, b) => (a.score < b.score ? a : b);
const first = rows.reduce(min);
window.match = states[(states.indexOf(first.status) + 1) % 4];
const filtered = rows.reduce(
  (a, b) => (b.status === window.match ? min(a, b) : a),
  { score: Infinity },
);
window.expected = { sort: first.name, filter: filtered.name };

const tasks = [];
const hasTasks = PerformanceObserver.supportedEntryTypes.includes("longtask");
if (hasTasks)
  new PerformanceObserver((list) => tasks.push(...list.getEntries())).observe({
    type: "longtask",
  });
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const now = () => performance.now();
const settle = async () => {
  await frame();
  await frame();
};
const main = document.querySelector("main");
const canvasRows = new Map();
if (grid === "glide") {
  const fill = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
    if (text.startsWith("Item ") || text === "z") canvasRows.set(text, now());
    return fill.call(this, text, ...args);
  };
}

let start;
let frames;

window.bench = {
  item() {
    if (grid === "glide") return window.topRow;
    return Number(
      document
        .elementFromPoint(65, 72)
        ?.textContent.trim()
        .match(/^Item (\d+)$/)?.[1],
    );
  },
  async mount() {
    start = now();
    window.start();
    await frame();
    const firstFrame = visible("Item 0");
    const end = await until(() => visible("Item 0"), 30000);
    window.firstFrame = firstFrame;
    return end - start;
  },
  async focus(x) {
    return (await until(() => position() === x, 1200)) - start;
  },
  begin() {
    start = now();
  },
  async editor() {
    await until(
      () =>
        document.activeElement.matches("input,textarea,[contenteditable=true]"),
      1200,
    );
  },
  async typed() {
    await until(
      () =>
        (document.activeElement.value ?? document.activeElement.textContent) ===
        "z",
      1000,
    );
  },
  async edited() {
    return (await until(() => visible("z"), 1500)) - start;
  },
  async operation(op) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    canvasRows.clear();
    const t = now();
    await window.control[op]();
    const end = await until(() => visible(window.expected[op]), 10000);
    await settle();
    return { ms: end - t, ...blocking(t, end) };
  },
  viewport() {
    const element = main.querySelector('[role="grid"]');
    return {
      item: this.item(),
      height: element?.scrollHeight,
      top: element?.scrollTop,
    };
  },
  async jump(i) {
    const t = now();
    await jump(i);
    return (await until(() => visible("Item " + i, i), 1200)) - t;
  },
  async scroll() {
    await frame();
    frames = [];
    tick();
  },
  async stop() {
    await settle();
    const times = frames;
    frames = null;
    const intervals = times
      .slice(1)
      .map((v, i) => v - times[i])
      .sort((a, b) => a - b);
    const end = times.at(-1);
    await settle();
    return {
      fps: (1000 * intervals.length) / (end - times[0]),
      p95: intervals[Math.ceil(intervals.length * 0.95) - 1],
      max: intervals.at(-1),
      ...blocking(times[0], end),
    };
  },
  roles() {
    return [
      ...new Set([...main.querySelectorAll("[role]")].map((e) => e.role)),
    ];
  },
};

function visible(name, index = 0) {
  if (grid === "glide") return canvasRows.has(name) && window.topRow === index;
  const cell = document.elementFromPoint(65, 64);
  return (
    cell?.textContent.trim() === name ||
    cell?.closest('[role="gridcell"],.rgCell')?.textContent.trim() === name
  );
}

async function until(test, limit = 3000) {
  const start = now();
  while (!test()) {
    if (now() - start > limit) throw Error("timeout: " + test);
    await frame();
  }
  await settle();
  return now();
}

function position() {
  if (grid === "glide") return window.focused?.[0];
  const el = document.activeElement.closest('[role="gridcell"]');
  if (el) return Number(el.getAttribute("aria-colindex")) - 1;
  return undefined;
}

function blocking(start, end) {
  if (!hasTasks) return {};
  const durations = tasks
    .filter((t) => t.startTime + t.duration > start && t.startTime < end)
    .map(
      (t) =>
        Math.min(end, t.startTime + t.duration) - Math.max(start, t.startTime),
    );
  return {
    tasks: durations.length,
    block: durations.reduce((sum, d) => sum + Math.max(0, d - 50), 0),
  };
}
async function jump(i) {
  canvasRows.clear();
  if (window.control.jump) await window.control.jump(i);
  else main.querySelector('[role="grid"]').scrollTop = i * 36;
}

function tick() {
  if (!frames) return;
  frames.push(now());
  requestAnimationFrame(tick);
}
