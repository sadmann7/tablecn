// oxlint-disable -- Throwaway spike code that never ships, so style rules are off.
export type TextKind = "latin" | "emoji" | "cjk" | "url" | "rtl" | "mixed";

export interface SpikeColumn {
  id: string;
  label: string;
  width: number;
}

export interface SpikeData {
  rowCount: number;
  columns: SpikeColumn[];
  texts: string[][];
  kinds: TextKind[][];
}

export const SPIKE_COLUMNS: SpikeColumn[] = [
  { id: "title", label: "Title", width: 180 },
  { id: "notes", label: "Notes", width: 300 },
  { id: "i18n", label: "Translation", width: 220 },
  { id: "link", label: "Link", width: 200 },
];

const LATIN_WORDS =
  "the grid row height wraps text across columns before rendering so the scrollbar stays honest while people scroll quickly through ticket notes invoices translated strings and long comments about shipping dates customers refunds".split(
    " ",
  );
const EMOJI = ["🚀", "🎉", "👍🏽", "👨‍👩‍👧", "🇯🇵", "✅", "🔥", "❤️"];
const CJK =
  "春天到了数据表格的行高需要在渲染前计算出来日本語の文章も折り返して表示されます한국어텍스트도줄바꿈됩니다";
const RTL_WORDS =
  "بدأت الرحلة في الصباح الباكر مع فريق العمل שלום עולם זה טקסט בעברית".split(
    " ",
  );
const URL_PARTS = [
  "dashboard",
  "settings",
  "a-very-long-path-segment-without-breaks",
  "invoices",
  "2026",
  "export.csv",
  "utm_source=newsletter&utm_medium=email&utm_campaign=winter",
];

function createRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(random: () => number, items: readonly T[]): T {
  return items[Math.floor(random() * items.length)] as T;
}

function words(random: () => number, source: readonly string[], max: number) {
  const count = Math.floor(random() * random() * max);
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(pick(random, source));
  return out.join(" ");
}

function makeText(random: () => number, kind: TextKind): string {
  switch (kind) {
    case "latin":
      return words(random, LATIN_WORDS, 60);
    case "emoji": {
      const count = Math.floor(random() * random() * 40);
      const out: string[] = [];
      for (let i = 0; i < count; i++) {
        out.push(
          random() < 0.3 ? pick(random, EMOJI) : pick(random, LATIN_WORDS),
        );
      }
      return out.join(" ");
    }
    case "cjk": {
      const start = Math.floor(random() * CJK.length);
      const length = Math.floor(random() * random() * 120);
      let out = "";
      for (let i = 0; i < length; i++) out += CJK[(start + i) % CJK.length];
      return out;
    }
    case "url": {
      const count = 1 + Math.floor(random() * 6);
      const parts: string[] = [];
      for (let i = 0; i < count; i++) parts.push(pick(random, URL_PARTS));
      return `https://example.com/${parts.join("/")}?id=${Math.floor(random() * 1e9)}`;
    }
    case "rtl":
      return words(random, RTL_WORDS, 40);
    case "mixed":
      return `${words(random, LATIN_WORDS, 8)} ${words(random, RTL_WORDS, 8)} ${makeText(random, "cjk").slice(0, 20)} ${pick(random, EMOJI)} ${Math.floor(random() * 1e6)}`.trim();
  }
}

const I18N_KINDS: TextKind[] = ["cjk", "rtl", "emoji", "mixed"];

export function createSpikeData(rowCount: number, seed = 669): SpikeData {
  const random = createRandom(seed);
  const texts: string[][] = SPIKE_COLUMNS.map(() => new Array(rowCount));
  const kinds: TextKind[][] = SPIKE_COLUMNS.map(() => new Array(rowCount));
  for (let row = 0; row < rowCount; row++) {
    const columnKinds: TextKind[] = [
      random() < 0.8 ? "latin" : "emoji",
      random() < 0.7 ? "latin" : "emoji",
      pick(random, I18N_KINDS),
      "url",
    ];
    for (let column = 0; column < columnKinds.length; column++) {
      const kind = columnKinds[column] as TextKind;
      (texts[column] as string[])[row] = makeText(random, kind);
      (kinds[column] as TextKind[])[row] = kind;
    }
  }
  return { rowCount, columns: SPIKE_COLUMNS, texts, kinds };
}
