import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getBooleanCellValue,
  getCalendarLocale,
  getCellKey,
  getDateCellValue,
  getEmptyCellValue,
  getFilesCellValue,
  getHeaderSizeVar,
  getIsEditableTarget,
  getIsInPopover,
  getIsPointOnScrollbar,
  getIsSameCellValue,
  getNumberCellValue,
  getOptionCellValue,
  getOptionsCellValue,
  getPastedDecimalMark,
  getTabTargetCell,
  getWindowedColumns,
  insertTextAtSelection,
  lockScrollAxis,
  moveCaretToEdge,
  parseCellKey,
  parsePastedCellValue,
  parseTsv,
  replaceEditableText,
  serializeCellValue,
} from "@/lib/data-grid-utils";

describe("cell value narrowing", () => {
  it("narrows number values", () => {
    expect(getNumberCellValue(42)).toBe(42);
    expect(getNumberCellValue("3.5")).toBe(3.5);
    expect(getNumberCellValue("")).toBeNull();
    expect(getNumberCellValue("abc")).toBeNull();
    expect(getNumberCellValue(Number.NaN)).toBeNull();
    expect(getNumberCellValue(undefined)).toBeNull();
  });

  it("narrows boolean values", () => {
    expect(getBooleanCellValue(true)).toBe(true);
    expect(getBooleanCellValue("Yes")).toBe(true);
    expect(getBooleanCellValue(1)).toBe(true);
    expect(getBooleanCellValue("false")).toBe(false);
    expect(getBooleanCellValue(null)).toBe(false);
  });

  it("narrows date values to local date strings", () => {
    expect(getDateCellValue("2026-10-08")).toBe("2026-10-08");
    expect(getDateCellValue(new Date(2026, 9, 8))).toBe("2026-10-08");
    expect(getDateCellValue(new Date("invalid"))).toBe("");
    expect(getDateCellValue(null)).toBe("");
  });

  it("narrows option values", () => {
    expect(getOptionCellValue("regular")).toBe("regular");
    expect(getOptionCellValue(null)).toBeUndefined();
    expect(getOptionsCellValue(["goofy", 1, "regular"])).toEqual([
      "goofy",
      "regular",
    ]);
    expect(getOptionsCellValue("goofy")).toEqual([]);
  });

  it("narrows file values", () => {
    const file = { id: "1", name: "a.png", size: 10, type: "image/png" };
    expect(getFilesCellValue([file, { id: "2" }])).toEqual([file]);
    expect(getFilesCellValue(null)).toEqual([]);
  });
});

describe("parsePastedCellValue", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const number = { variant: "number" } as const;
  const options = [
    { label: "Goofy", value: "goofy" },
    { label: "Regular", value: "regular" },
  ];

  it("parses numbers and rejects non-numeric text", () => {
    expect(parsePastedCellValue("42.5", { variant: "number" })).toEqual({
      value: 42.5,
    });
    expect(parsePastedCellValue("", { variant: "number" })).toEqual({
      value: null,
    });
    expect(parsePastedCellValue("abc", { variant: "number" })).toBeNull();
  });

  it.each([
    ["0", 0],
    ["-42", -42],
    ["0.25", 0.25],
    ["1234.50", 1234.5],
    ["  7  ", 7],
    ["0042", 42],
    [".5", 0.5],
    ["0.125", 0.125],
    ["1234,567", 1234.567],
    ["45,67", 45.67],
    ["1,234.50", 1234.5],
    ["1.234,50", 1234.5],
    ["1\u202f234,50", 1234.5],
    ["1 234 567,89", 1234567.89],
    ["1'234.5", 1234.5],
    ["1,234,567", 1234567],
    ["1.234.567", 1234567],
    ["$1,234.50", 1234.5],
    ["-$12", -12],
    ["$-12", -12],
    ["12 €", 12],
    ["\u22123", -3],
    ["(12.50)", -12.5],
    ["($1,234.50)", -1234.5],
    ["10%", 0.1],
    ["12.5%", 0.125],
    ["1.1%", 0.011],
    ["1.5e3", 1500],
    ["-1.5E-3", -0.0015],
    ["(1e3)", -1000],
    ["9007199254740991", 9007199254740991],
  ])("reads %j as %d", (text, value) => {
    expect(parsePastedCellValue(text, { variant: "number" })).toEqual({
      value,
    });
  });

  it.each([
    "12kg",
    "3/4",
    "1e",
    "123-",
    "5.",
    "--1",
    "$12$",
    "(-12)",
    "€",
    "-",
    "12,34.5",
    "1,2,3",
    "1,234.5.6",
    "1e999",
    "9007199254740993",
    "0.12345678901234567891",
    "1e-400",
  ])("skips %j", (text) => {
    expect(parsePastedCellValue(text, { variant: "number" })).toBeNull();
  });

  it("reads text the grid copied as written", () => {
    mockLocale("de-DE");
    const options = { isGridNumber: true };
    expect(parsePastedCellValue("1.125", number, options)).toEqual({
      value: 1.125,
    });
    expect(parsePastedCellValue("1e+21", number, options)).toEqual({
      value: 1e21,
    });
  });

  describe("a lone separator before three digits", () => {
    it("follows the other values in the pasted column first", () => {
      mockLocale("en-US");
      expect(getPastedDecimalMark(["1.234", "12,5"])).toBe(",");
      expect(getPastedDecimalMark(["1,234", "1.234,56"])).toBe(",");
      expect(getPastedDecimalMark(["1,234", "1,234.50"])).toBe(".");
      expect(getPastedDecimalMark(["1.234", "1.234.567"])).toBe(",");
      expect(getPastedDecimalMark(["$1,234", "(0.125)"])).toBe(".");
      expect(getPastedDecimalMark(["1.234", "1,234", "abc"])).toBeNull();
      expect(getPastedDecimalMark(["1,5", "1.5"])).toBeNull();
      expect(getPastedDecimalMark(["1.234", "1.2.3", "12.03.2024"])).toBeNull();
      expect(
        parsePastedCellValue("1.234", number, { decimalMark: "," }),
      ).toEqual({ value: 1234 });
      expect(
        parsePastedCellValue("$1.234", number, { decimalMark: "," }),
      ).toEqual({ value: 1234 });
    });

    it("reads a comma after a leading $, £, ¥, ₹ or ₩ as thousands", () => {
      mockLocale("de-DE");
      for (const [text, value] of [
        ["$2,000", 2000],
        ["-$2,000", -2000],
        ["($1,250)", -1250],
        ["£1,234", 1234],
        ["¥1,234", 1234],
        ["₹1,234", 1234],
        ["₩1,234", 1234],
      ] as const) {
        expect(parsePastedCellValue(text, number)).toEqual({ value });
      }
      mockLocale("es-CL");
      expect(parsePastedCellValue("$2.000", number)).toEqual({ value: 2000 });
      mockLocale("fr-CA");
      expect(parsePastedCellValue("1,500 $", number)).toEqual({ value: 1.5 });
    });

    it("falls back to the browser locale", () => {
      mockLocale("de-DE");
      expect(parsePastedCellValue("1.234", number)).toEqual({ value: 1234 });
      expect(parsePastedCellValue("1,234 €", number)).toEqual({
        value: 1.234,
      });
      mockLocale("en-US");
      expect(parsePastedCellValue("1.234", number)).toEqual({ value: 1.234 });
      expect(parsePastedCellValue("1,234%", number)).toEqual({
        value: 12.34,
      });
    });

    it("uses a locale passed in instead of looking it up", () => {
      mockLocale("en-US");
      expect(
        parsePastedCellValue("1.234", number, { localeDecimalMark: "," }),
      ).toEqual({ value: 1234 });
      expect(
        parsePastedCellValue("1.234", number, { localeDecimalMark: null }),
      ).toBeNull();
    });

    it("skips what the locale can't settle", () => {
      mockLocale("ar-EG");
      expect(parsePastedCellValue("1.234", number)).toBeNull();
      expect(parsePastedCellValue("1.5", number)).toEqual({ value: 1.5 });
    });
  });

  it("parses checkbox words", () => {
    expect(parsePastedCellValue("Yes", { variant: "boolean" })).toEqual({
      value: true,
    });
    expect(parsePastedCellValue("unchecked", { variant: "boolean" })).toEqual({
      value: false,
    });
    expect(parsePastedCellValue("maybe", { variant: "boolean" })).toBeNull();
  });

  it("matches select options by value or label", () => {
    const meta = { variant: "select" as const, options };
    expect(parsePastedCellValue("Goofy", meta)).toEqual({
      value: "goofy",
    });
    expect(parsePastedCellValue("switch", meta)).toBeNull();
  });

  it("parses multi-select from JSON or comma separated text", () => {
    const meta = { variant: "multi-select" as const, options };
    expect(parsePastedCellValue('["goofy","nope"]', meta)).toEqual({
      value: ["goofy"],
    });
    expect(parsePastedCellValue("Regular, Goofy", meta)).toEqual({
      value: ["regular", "goofy"],
    });
    expect(parsePastedCellValue("nope", meta)).toBeNull();
  });

  it("accepts urls and bare domains only", () => {
    expect(parsePastedCellValue("example.com/a", { variant: "url" })).toEqual({
      value: "example.com/a",
    });
    expect(parsePastedCellValue("not a url", { variant: "url" })).toBeNull();
  });

  it("turns JSON text into readable strings for text cells", () => {
    expect(parsePastedCellValue('["a","b"]', undefined)).toEqual({
      value: "a, b",
    });
    expect(parsePastedCellValue("true", { variant: "text" })).toEqual({
      value: "Checked",
    });
  });

  it("round-trips serialized multi-select values", () => {
    const text = serializeCellValue(["goofy", "regular"], {
      variant: "multi-select",
      options,
    });
    expect(
      parsePastedCellValue(text, { variant: "multi-select", options }),
    ).toEqual({ value: ["goofy", "regular"] });
  });

  it("uses the column's parseValue over its variant", () => {
    const meta = {
      variant: "number" as const,
      parseValue: (text: string) => (text === "skip" ? undefined : text.length),
    };
    expect(parsePastedCellValue("abc", meta)).toEqual({ value: 3 });
    expect(parsePastedCellValue("skip", meta)).toBeNull();
  });

  it("skips an editor column without a variant or parseValue", () => {
    const meta = { editor: () => null };
    expect(parsePastedCellValue('["a"]', meta)).toBeNull();
    expect(parsePastedCellValue("42", { ...meta, variant: "number" })).toEqual({
      value: 42,
    });
  });
});

describe("getEmptyCellValue", () => {
  it("uses the variant's empty value", () => {
    expect(getEmptyCellValue(undefined)).toBe("");
    expect(getEmptyCellValue({ variant: "boolean" })).toBe(false);
    expect(getEmptyCellValue({ variant: "file" })).toEqual([]);
  });

  it("prefers the column's emptyValue", () => {
    expect(getEmptyCellValue({ variant: "number", emptyValue: 0 })).toBe(0);
    expect(getEmptyCellValue({ emptyValue: null })).toBeNull();
  });

  it("clears an editor column without a variant to null", () => {
    expect(getEmptyCellValue({ editor: () => null })).toBeNull();
    expect(getEmptyCellValue({ editor: () => null, emptyValue: [] })).toEqual(
      [],
    );
  });
});

describe("getIsSameCellValue", () => {
  it.each([
    [null, ""],
    [[], undefined],
    [true, 1],
    [false, "false"],
    [5, "5.00"],
    [
      ["Ollie", "Heelflip"],
      ["Ollie", "Heelflip"],
    ],
    ["2024-01-15", new Date("2024-01-15")],
    ["2024-01-15", new Date(2024, 0, 15, 9)],
    ["2024-01-15", "2024-01-15T00:00:00.000Z"],
    [new Date("2024-01-15"), new Date("2024-01-15")],
    [{ lat: 1, label: undefined }, { lat: 1 }],
    [
      { id: "a", name: "a.png", size: 1, type: "image/png", url: "blob:a" },
      { id: "a", name: "a.png", size: 1, type: "image/png", url: "/a.png" },
    ],
  ])("treats %j and %j as the same", (a, b) => {
    expect(getIsSameCellValue(a, b)).toBe(true);
    expect(getIsSameCellValue(b, a)).toBe(true);
  });

  it.each([
    ["Mia", "Theo"],
    ["Mia", ""],
    [5, 6],
    [0, null],
    [false, null],
    [false, 1],
    [true, "Mia"],
    ["1", "01"],
    [["Ollie"], ["Heelflip"]],
    ["2024-01-15", "2024-01-16"],
    ["2024-01-15", new Date(2024, 0, 17)],
    [{ lat: 1 }, { lat: 1, lng: 2 }],
  ])("tells %j and %j apart", (a, b) => {
    expect(getIsSameCellValue(a, b)).toBe(false);
    expect(getIsSameCellValue(b, a)).toBe(false);
  });
});

describe("getIsSameCellValue in New York", () => {
  beforeEach(() => {
    vi.stubEnv("TZ", "America/New_York");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("tells a saved date from the day before it", () => {
    expect(getIsSameCellValue("2024-01-15", new Date("2024-01-15"))).toBe(true);
    expect(getIsSameCellValue("2024-01-15", new Date("2024-01-16"))).toBe(
      false,
    );
    expect(getIsSameCellValue("2024-01-15", new Date(2024, 0, 15))).toBe(true);
  });
});

describe("serializeCellValue", () => {
  const options = [
    { label: "Goofy", value: "goofy" },
    { label: "Regular", value: "regular" },
  ];

  it("uses the column's formatValue over its variant", () => {
    const formatValue = (value: unknown) =>
      Array.isArray(value) ? value.join(" + ") : "";
    expect(
      serializeCellValue(["goofy", "regular"], {
        variant: "multi-select",
        options,
        formatValue,
      }),
    ).toBe("goofy + regular");
  });

  it("writes an opaque value as JSON", () => {
    expect(serializeCellValue({ name: "Ada" }, { editor: () => null })).toBe(
      '{"name":"Ada"}',
    );
    expect(serializeCellValue(null, { editor: () => null })).toBe("");
  });
});

describe("parseTsv", () => {
  describe("basic parsing", () => {
    it("should parse simple single-row TSV", () => {
      expect(parseTsv("Alice\tKickflip\t95", 3)).toEqual([
        ["Alice", "Kickflip", "95"],
      ]);
    });

    it("should parse multiple rows", () => {
      expect(parseTsv("Alice\tKickflip\t95\nBob\tOllie\t88", 3)).toEqual([
        ["Alice", "Kickflip", "95"],
        ["Bob", "Ollie", "88"],
      ]);
    });

    it("should handle single-column paste", () => {
      expect(parseTsv("Alice\nBob\nCharlie", 1)).toEqual([
        ["Alice"],
        ["Bob"],
        ["Charlie"],
      ]);
    });

    it("should skip empty rows", () => {
      expect(parseTsv("Alice\tKickflip\t95\n\nBob\tOllie\t88", 3)).toEqual([
        ["Alice", "Kickflip", "95"],
        ["Bob", "Ollie", "88"],
      ]);
    });
  });

  describe("quoted fields (standard TSV)", () => {
    it("should handle quoted multiline content", () => {
      const text =
        'Alice\tKickflip\t95\nBob\t"Trick with\nmultiple\nlines"\t98';
      expect(parseTsv(text, 3)).toEqual([
        ["Alice", "Kickflip", "95"],
        ["Bob", "Trick with\nmultiple\nlines", "98"],
      ]);
    });

    it("should handle escaped quotes", () => {
      const text = '"She said ""hello"""\t42';
      expect(parseTsv(text, 2)).toEqual([['She said "hello"', "42"]]);
    });

    it("should handle Windows line endings", () => {
      const text = '"Line 1\r\nLine 2"\tvalue';
      expect(parseTsv(text, 2)).toEqual([["Line 1\r\nLine 2", "value"]]);
    });

    it("should handle mixed quoted and unquoted fields", () => {
      const text = 'plain\t"quoted\nfield"\t123';
      expect(parseTsv(text, 3)).toEqual([["plain", "quoted\nfield", "123"]]);
    });
  });

  describe("unquoted multiline (tab counting)", () => {
    it("should handle multiline in last column", () => {
      const text = "Alice\tKickflip\t95\nBob\tTrick with\nmultiple\nlines\t98";
      expect(parseTsv(text, 3)).toEqual([
        ["Alice", "Kickflip", "95"],
        ["Bob", "Trick with\nmultiple\nlines", "98"],
      ]);
    });

    it("should handle multiline in middle column", () => {
      const text =
        "Alice\tShort note\t95\nBob\tLine 1\nLine 2\nLine 3\t88\nCharlie\tSimple\t77";
      expect(parseTsv(text, 3)).toEqual([
        ["Alice", "Short note", "95"],
        ["Bob", "Line 1\nLine 2\nLine 3", "88"],
        ["Charlie", "Simple", "77"],
      ]);
    });

    it("should handle multiple rows with multiline in middle columns", () => {
      const text = [
        "Alice\tShort\t1",
        "Bob\tMulti",
        "line",
        "content\t2",
        "Charlie\tAnother",
        "multi\t3",
        "Dave\tPlain\t4",
      ].join("\n");
      expect(parseTsv(text, 3)).toEqual([
        ["Alice", "Short", "1"],
        ["Bob", "Multi\nline\ncontent", "2"],
        ["Charlie", "Another\nmulti", "3"],
        ["Dave", "Plain", "4"],
      ]);
    });
  });

  describe("data with JSON values (no false positives)", () => {
    it("should use tab counting when quotes are inside field values not delimiters", () => {
      const text = 'Alice\t["React","Node.js"]\t95\nBob\t["Python"]\t88';
      expect(parseTsv(text, 3)).toEqual([
        ["Alice", '["React","Node.js"]', "95"],
        ["Bob", '["Python"]', "88"],
      ]);
    });

    it("should handle JSON values with unquoted multiline", () => {
      const text = [
        'Alice\tShort note\t["React"]\t1',
        "Bob\tLine 1",
        'Line 2\t["Python"]\t2',
        'Charlie\tPlain\t["SQL"]\t3',
      ].join("\n");
      expect(parseTsv(text, 4)).toEqual([
        ["Alice", "Short note", '["React"]', "1"],
        ["Bob", "Line 1\nLine 2", '["Python"]', "2"],
        ["Charlie", "Plain", '["SQL"]', "3"],
      ]);
    });
  });

  describe("edge cases", () => {
    it("should return empty array for empty string", () => {
      expect(parseTsv("", 0)).toEqual([]);
    });

    it("should handle single cell", () => {
      expect(parseTsv("hello", 1)).toEqual([["hello"]]);
    });

    it("should fallback to simple split when no tabs detected", () => {
      expect(parseTsv("line1\nline2\nline3", 1)).toEqual([
        ["line1"],
        ["line2"],
        ["line3"],
      ]);
    });
  });
});

describe("getCellKey", () => {
  it("round-trips row and column ids", () => {
    expect(parseCellKey(getCellKey("row-1", "name"))).toEqual({
      rowId: "row-1",
      columnId: "name",
    });
  });

  it("keeps ids that contain colons or spaces intact", () => {
    expect(parseCellKey(getCellKey("org:42:user 7", "a:b"))).toEqual({
      rowId: "org:42:user 7",
      columnId: "a:b",
    });
  });

  it("returns empty ids for malformed keys", () => {
    expect(parseCellKey("0:name")).toEqual({ rowId: "", columnId: "" });
  });
});

describe("getHeaderSizeVar", () => {
  it("reads the header size variable", () => {
    expect(getHeaderSizeVar("name")).toBe(
      "calc(var(--header-name-size) * 1px)",
    );
  });

  it("escapes ids that are not valid CSS names", () => {
    expect(getHeaderSizeVar("Start Date")).toBe(
      "calc(var(--header-Start\\ Date-size) * 1px)",
    );
    expect(getHeaderSizeVar("address.city")).toBe(
      "calc(var(--header-address\\.city-size) * 1px)",
    );
  });
});

describe("getWindowedColumns", () => {
  const items = ["select", "a", "b", "c", "d", "e", "actions"];

  it("renders every item without a window", () => {
    expect(
      getWindowedColumns(items, null).map((entry) =>
        entry.type === "column" ? entry.item : entry.type,
      ),
    ).toEqual(items);
  });

  it("keeps pinned items and fills gaps around windowed items with spacers", () => {
    const entries = getWindowedColumns(items, {
      startCount: 1,
      centerCount: 5,
      centerStart: 40,
      centerEnd: 540,
      items: [
        { index: 1, start: 140, end: 240 },
        { index: 2, start: 240, end: 340 },
        { index: 4, start: 440, end: 540 },
      ],
    });

    expect(
      entries.map((entry) =>
        entry.type === "column"
          ? `${entry.item}@${entry.colIndex}`
          : `spacer:${entry.size}`,
      ),
    ).toEqual([
      "select@0",
      "spacer:100",
      "b@2",
      "c@3",
      "spacer:100",
      "e@5",
      "actions@6",
    ]);
  });

  it("keeps the leading spacer key stable when the window shifts", () => {
    const getLeadingSpacerKey = (index: number) => {
      const entry = getWindowedColumns(items, {
        startCount: 1,
        centerCount: 5,
        centerStart: 40,
        centerEnd: 540,
        items: [{ index, start: 40 + index * 100, end: 140 + index * 100 }],
      }).find((entry) => entry.type === "spacer");
      return entry?.type === "spacer" ? entry.key : null;
    };

    expect(getLeadingSpacerKey(1)).toBe("spacer-start");
    expect(getLeadingSpacerKey(3)).toBe("spacer-start");
  });

  it("adds a trailing spacer when the window ends before the last column", () => {
    const entries = getWindowedColumns(items, {
      startCount: 1,
      centerCount: 5,
      centerStart: 40,
      centerEnd: 540,
      items: [{ index: 0, start: 40, end: 140 }],
    });

    expect(entries.at(-2)).toEqual({
      type: "spacer",
      key: "spacer-end",
      size: 400,
    });
  });
});

describe("getTabTargetCell", () => {
  const columnIds = ["name", "age", "email"];

  it("should move to the next column in the same row", () => {
    expect(
      getTabTargetCell({
        rowIndex: 1,
        columnId: "name",
        columnIds,
        rowCount: 3,
        isBackward: false,
      }),
    ).toEqual({ rowIndex: 1, columnId: "age" });
  });

  it("should wrap to the first column of the next row", () => {
    expect(
      getTabTargetCell({
        rowIndex: 1,
        columnId: "email",
        columnIds,
        rowCount: 3,
        isBackward: false,
      }),
    ).toEqual({ rowIndex: 2, columnId: "name" });
  });

  it("should wrap to the last column of the previous row on shift+tab", () => {
    expect(
      getTabTargetCell({
        rowIndex: 1,
        columnId: "name",
        columnIds,
        rowCount: 3,
        isBackward: true,
      }),
    ).toEqual({ rowIndex: 0, columnId: "email" });
  });

  it("should return null at the grid edges so focus can leave the grid", () => {
    expect(
      getTabTargetCell({
        rowIndex: 2,
        columnId: "email",
        columnIds,
        rowCount: 3,
        isBackward: false,
      }),
    ).toBeNull();
    expect(
      getTabTargetCell({
        rowIndex: 0,
        columnId: "name",
        columnIds,
        rowCount: 3,
        isBackward: true,
      }),
    ).toBeNull();
  });

  it("should return null for an unknown column", () => {
    expect(
      getTabTargetCell({
        rowIndex: 0,
        columnId: "missing",
        columnIds,
        rowCount: 3,
        isBackward: false,
      }),
    ).toBeNull();
  });

  describe("with utility columns", () => {
    const allColumnIds = ["select", "name", "age", "actions"];
    function getIsColumnTabbable(columnId: string) {
      return columnId !== "select" && columnId !== "actions";
    }

    it("should skip utility columns when wrapping", () => {
      expect(
        getTabTargetCell({
          rowIndex: 0,
          columnId: "age",
          columnIds: allColumnIds,
          rowCount: 3,
          isBackward: false,
          getIsColumnTabbable,
        }),
      ).toEqual({ rowIndex: 1, columnId: "name" });
      expect(
        getTabTargetCell({
          rowIndex: 1,
          columnId: "name",
          columnIds: allColumnIds,
          rowCount: 3,
          isBackward: true,
          getIsColumnTabbable,
        }),
      ).toEqual({ rowIndex: 0, columnId: "age" });
    });

    it("should leave a utility column for the nearest data cell", () => {
      expect(
        getTabTargetCell({
          rowIndex: 1,
          columnId: "select",
          columnIds: allColumnIds,
          rowCount: 3,
          isBackward: false,
          getIsColumnTabbable,
        }),
      ).toEqual({ rowIndex: 1, columnId: "name" });
      expect(
        getTabTargetCell({
          rowIndex: 1,
          columnId: "actions",
          columnIds: allColumnIds,
          rowCount: 3,
          isBackward: true,
          getIsColumnTabbable,
        }),
      ).toEqual({ rowIndex: 1, columnId: "age" });
    });

    it("should return null when no column is tabbable", () => {
      expect(
        getTabTargetCell({
          rowIndex: 0,
          columnId: "select",
          columnIds: ["select", "actions"],
          rowCount: 3,
          isBackward: false,
          getIsColumnTabbable,
        }),
      ).toBeNull();
    });
  });
});

describe("getIsInPopover", () => {
  it.each([
    "dropdown-menu-content",
    "dropdown-menu-sub-content",
    "popover-content",
    "select-content",
    "faceted-content",
  ])("treats elements inside %s as inside a popover", (slot) => {
    const popover = document.createElement("div");
    popover.dataset.slot = slot;
    const option = document.createElement("button");
    popover.append(option);

    expect(getIsInPopover(option, document.createElement("div"))).toBe(true);
  });

  it("ignores a popover that also contains the boundary", () => {
    const popover = document.createElement("div");
    popover.setAttribute("role", "dialog");
    const button = document.createElement("button");
    const grid = document.createElement("div");
    popover.append(button, grid);

    expect(getIsInPopover(button, grid)).toBe(false);
  });

  it("ignores elements outside a popover", () => {
    const toolbar = document.createElement("div");
    toolbar.dataset.slot = "button-group";
    const button = document.createElement("button");
    toolbar.append(button);

    expect(getIsInPopover(button, null)).toBe(false);
    expect(getIsInPopover(null, null)).toBe(false);
  });
});

describe("getIsEditableTarget", () => {
  it("matches fields that take typing", () => {
    expect(getIsEditableTarget(null)).toBe(false);
    expect(getIsEditableTarget(document.createElement("div"))).toBe(false);
    expect(getIsEditableTarget(document.createElement("input"))).toBe(true);
    expect(getIsEditableTarget(document.createElement("textarea"))).toBe(true);
    expect(getIsEditableTarget(document.createElement("select"))).toBe(true);

    const editable = document.createElement("div");
    editable.contentEditable = "true";
    document.body.append(editable);
    expect(getIsEditableTarget(editable)).toBe(true);
    editable.remove();
  });
});

describe("getIsPointOnScrollbar", () => {
  it("detects presses on the vertical scrollbar edge", () => {
    const container = createScrollContainer();
    expect(getIsPointOnScrollbar(container, 795, 300)).toBe(true);
    expect(getIsPointOnScrollbar(container, 700, 300)).toBe(false);
  });

  it("uses the start edge for the vertical scrollbar in rtl", () => {
    const container = createScrollContainer({ dir: "rtl" });
    expect(getIsPointOnScrollbar(container, 5, 300)).toBe(true);
    expect(getIsPointOnScrollbar(container, 795, 300)).toBe(false);
  });

  it("detects presses on the horizontal scrollbar edge", () => {
    const container = createScrollContainer();
    expect(getIsPointOnScrollbar(container, 300, 595)).toBe(true);
    expect(getIsPointOnScrollbar(container, 300, 500)).toBe(false);
  });

  it("ignores edges of axes that do not scroll", () => {
    const container = createScrollContainer({
      canScrollY: false,
      canScrollX: false,
    });
    expect(getIsPointOnScrollbar(container, 795, 300)).toBe(false);
    expect(getIsPointOnScrollbar(container, 300, 595)).toBe(false);
    expect(getIsPointOnScrollbar(null, 795, 300)).toBe(false);
  });
});

function createScrollContainer({
  dir = "ltr",
  canScrollY = true,
  canScrollX = true,
}: {
  dir?: "ltr" | "rtl";
  canScrollY?: boolean;
  canScrollX?: boolean;
} = {}) {
  const container = document.createElement("div");
  container.dir = dir;
  container.style.direction = dir;
  document.body.replaceChildren(container);
  container.getBoundingClientRect = () =>
    ({ left: 0, top: 0, right: 800, bottom: 600 }) as DOMRect;
  Object.defineProperties(container, {
    clientHeight: { value: 600 },
    scrollHeight: { value: canScrollY ? 6000 : 600 },
    clientWidth: { value: 800 },
    scrollWidth: { value: canScrollX ? 4000 : 800 },
  });
  return container;
}

describe("insertTextAtSelection", () => {
  it("inserts at the caret and emits an input event", () => {
    const textarea = document.createElement("textarea");
    textarea.value = "hello";
    textarea.selectionStart = 5;
    textarea.selectionEnd = 5;

    let inputData = "";
    textarea.addEventListener("input", (event) => {
      inputData = event.data ?? "";
    });

    insertTextAtSelection(textarea, "!");

    expect(textarea.value).toBe("hello!");
    expect(textarea.selectionStart).toBe(6);
    expect(textarea.selectionEnd).toBe(6);
    expect(inputData).toBe("!");
  });

  it("replaces the current selection", () => {
    const textarea = document.createElement("textarea");
    textarea.value = "hello";
    textarea.selectionStart = 1;
    textarea.selectionEnd = 4;

    insertTextAtSelection(textarea, "i");

    expect(textarea.value).toBe("hio");
  });
});

describe("replaceEditableText", () => {
  it("replaces the content, moves the caret to the end and emits an input event", () => {
    const element = document.createElement("div");
    element.contentEditable = "true";
    element.textContent = "hello";
    document.body.replaceChildren(element);

    let inputData = "";
    element.addEventListener("input", (event) => {
      inputData = event.data ?? "";
    });

    replaceEditableText(element, "a");

    const selection = window.getSelection();
    expect(element.textContent).toBe("a");
    expect(selection?.isCollapsed).toBe(true);
    expect(selection?.focusOffset).toBe(1);
    expect(inputData).toBe("a");
  });
});

describe("moveCaretToEdge", () => {
  it("moves or extends the selection to either edge and updates scrollLeft", () => {
    const element = document.createElement("div");
    element.contentEditable = "true";
    element.textContent = "Tony Hawk";
    document.body.replaceChildren(element);
    Object.defineProperty(element, "scrollWidth", { value: 240 });
    let scrollLeft = 80;
    Object.defineProperty(element, "scrollLeft", {
      get: () => scrollLeft,
      set: (value: number) => {
        scrollLeft = value;
      },
    });

    moveCaretToEdge(element, "start");
    expect(window.getSelection()?.isCollapsed).toBe(true);
    expect(window.getSelection()?.focusOffset).toBe(0);
    expect(scrollLeft).toBe(0);

    moveCaretToEdge(element, "end");
    expect(window.getSelection()?.isCollapsed).toBe(true);
    expect(window.getSelection()?.focusOffset).toBe(1);
    expect(scrollLeft).toBe(240);

    const textNode = element.firstChild;
    if (textNode) window.getSelection()?.collapse(textNode, 4);
    moveCaretToEdge(element, "start", true);
    expect(window.getSelection()?.toString()).toBe("Tony");
    expect(scrollLeft).toBe(0);

    moveCaretToEdge(element, "end", true);
    expect(window.getSelection()?.toString()).toBe(" Hawk");
    expect(scrollLeft).toBe(240);
  });
});

describe("lockScrollAxis", () => {
  function setup() {
    const grid = document.createElement("div");
    const remove = lockScrollAxis(grid);
    function scroll(deltaX: number, deltaY: number, timeStamp: number) {
      grid.dispatchEvent(
        at(new WheelEvent("wheel", { deltaX, deltaY }), timeStamp),
      );
      grid.scrollLeft += deltaX;
      grid.scrollTop += deltaY;
      grid.dispatchEvent(at(new Event("scroll"), timeStamp + 8));
      return [grid.scrollLeft, grid.scrollTop];
    }
    return { grid, remove, scroll };
  }

  function at<T extends Event>(event: T, timeStamp: number) {
    return Object.defineProperty(event, "timeStamp", { value: timeStamp });
  }

  it("keeps a horizontal swipe on its rows through a decaying tail", () => {
    const { scroll } = setup();
    expect(scroll(40, 4, 0)).toEqual([40, 0]);
    expect(scroll(10, 3, 16)).toEqual([50, 0]);
    expect(scroll(2, 2, 32)).toEqual([52, 0]);
  });

  it("hands over to a new swipe on the other axis", () => {
    const { scroll } = setup();
    scroll(20, 0, 0);
    expect(scroll(0, 6, 16)).toEqual([20, 0]);
    expect(scroll(1, 12, 32)).toEqual([21, 12]);
    expect(scroll(2, 16, 48)).toEqual([21, 28]);
  });

  it("forgets the previous swipe after a pause", () => {
    const { scroll } = setup();
    scroll(40, 0, 0);
    expect(scroll(0, 4, 200)).toEqual([40, 4]);
  });

  it("lets other input and cleanup through", () => {
    const { grid, remove, scroll } = setup();
    scroll(40, 0, 0);
    grid.dispatchEvent(new Event("pointerdown"));
    grid.scrollTop = 80;
    grid.dispatchEvent(at(new Event("scroll"), 16));
    expect(grid.scrollTop).toBe(80);
    remove();
    expect(scroll(40, 4, 32)).toEqual([80, 84]);
  });
});

const RealNumberFormat = Intl.NumberFormat;

function mockLocale(locale: string) {
  vi.spyOn(Intl, "NumberFormat").mockImplementation(function (
    _locales?: Intl.LocalesArgument,
    options?: Intl.NumberFormatOptions,
  ) {
    return new RealNumberFormat(locale, options);
  });
}

describe("getCalendarLocale", () => {
  const week = Array.from(
    { length: 7 },
    (_, day) => new Date(2023, 0, 1 + day),
  );

  it.each([
    ["en-US", ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]],
    ["de-DE", ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"]],
    ["he-IL", ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"]],
    ["zh-CN", ["日", "一", "二", "三", "四", "五", "六"]],
  ])("names %s weekdays so each one is short and distinct", (locale, names) => {
    const { formatters } = getCalendarLocale(locale);

    expect(week.map(formatters.formatWeekdayName)).toEqual(names);
  });

  it("formats dates and months in the locale's language", () => {
    const calendarLocale = getCalendarLocale("de-DE");

    expect(calendarLocale.formatDate(new Date(2024, 2, 5))).toBe(
      "5. März 2024",
    );
    expect(
      calendarLocale.formatters.formatMonthDropdown(new Date(2024, 2, 1)),
    ).toBe("Mär");
    expect(calendarLocale.formatDate(new Date(Number.NaN))).toBe("");
  });
});
