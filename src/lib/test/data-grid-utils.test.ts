import { describe, expect, it, vi } from "vitest";

import {
  createScrollAxisLock,
  getBooleanCellValue,
  getCellKey,
  getDateCellValue,
  getEmptyCellValue,
  getFilesCellValue,
  getHeaderSizeVar,
  getIsEditableTarget,
  getIsInPopover,
  getIsPointOnScrollbar,
  getNumberCellValue,
  getOptionCellValue,
  getOptionsCellValue,
  getTabTargetCell,
  getWindowedColumns,
  insertTextAtSelection,
  lockGridScrollAxis,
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
    "popover-content",
    "select-content",
    "faceted-content",
  ])("treats elements inside %s as inside a popover", (slot) => {
    const popup = document.createElement("div");
    popup.dataset.slot = slot;
    const option = document.createElement("button");
    popup.append(option);

    expect(getIsInPopover(option)).toBe(true);
  });

  it("ignores elements outside a popover", () => {
    const toolbar = document.createElement("div");
    toolbar.dataset.slot = "button-group";
    const button = document.createElement("button");
    toolbar.append(button);

    expect(getIsInPopover(button)).toBe(false);
    expect(getIsInPopover(null)).toBe(false);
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

describe("scroll axis lock", () => {
  it.each([
    [6, -3, "x"],
    [1, -8, "y"],
    [-6, 4, "both"],
    [4, 4, "both"],
  ] as const)(
    "keeps the initial decision for (%i, %i) through momentum",
    (deltaX, deltaY, axis) => {
      const getAxis = createScrollAxisLock();
      expect(getAxis({ deltaX, deltaY, timeStamp: 0 })).toBe(axis);
      expect(getAxis({ deltaX: 0, deltaY: 5, timeStamp: 100 })).toBe(axis);
      expect(getAxis({ deltaX: 1, deltaY: 0, timeStamp: 200 })).toBe(axis);
    },
  );

  it("accumulates small deltas and forgets them after a pause", () => {
    const getAxis = createScrollAxisLock();
    expect(getAxis({ deltaX: -2, deltaY: 0, timeStamp: 0 })).toBeUndefined();
    expect(getAxis({ deltaX: -1, deltaY: 1, timeStamp: 10 })).toBe("x");
    expect(getAxis({ deltaX: 0, deltaY: 3, timeStamp: 160 })).toBe("y");
  });

  it("allows a fresh swipe to interrupt fading momentum on either axis", () => {
    const getAxis = createScrollAxisLock();
    expect(getAxis({ deltaX: 50, deltaY: 3, timeStamp: 0 })).toBe("x");
    expect(getAxis({ deltaX: 5, deltaY: 1, timeStamp: 20 })).toBe("x");
    expect(getAxis({ deltaX: 0, deltaY: 3, timeStamp: 55 })).toBe("x");
    expect(getAxis({ deltaX: 0, deltaY: 5, timeStamp: 65 })).toBe("y");
    expect(getAxis({ deltaX: 1, deltaY: 8, timeStamp: 75 })).toBe("y");
    expect(getAxis({ deltaX: 2, deltaY: 3, timeStamp: 100 })).toBe("y");
    expect(getAxis({ deltaX: -15, deltaY: 0, timeStamp: 130 })).toBe("y");
    expect(getAxis({ deltaX: -18, deltaY: 0, timeStamp: 140 })).toBe("x");
  });

  it("ignores a single cross-axis spike and a decaying tail", () => {
    const getAxis = createScrollAxisLock();
    expect(getAxis({ deltaX: 3, deltaY: 0, timeStamp: 0 })).toBe("x");
    expect(getAxis({ deltaX: 2, deltaY: 8, timeStamp: 10 })).toBe("x");
    expect(getAxis({ deltaX: 5, deltaY: 0, timeStamp: 20 })).toBe("x");
    expect(getAxis({ deltaX: 0, deltaY: 7, timeStamp: 30 })).toBe("x");
    expect(getAxis({ deltaX: 0, deltaY: 5, timeStamp: 40 })).toBe("x");
    expect(getAxis({ deltaX: 0, deltaY: 5, timeStamp: 50 })).toBe("x");
    expect(getAxis({ deltaX: 0, deltaY: 4, timeStamp: 60 })).toBe("x");
    expect(getAxis({ deltaX: 0, deltaY: 4, timeStamp: 70 })).toBe("x");
    expect(getAxis({ deltaX: 0, deltaY: 5, timeStamp: 80 })).toBe("x");
  });

  it("restores the frozen offset and releases it on other input or cleanup", () => {
    const grid = document.createElement("div");
    const remove = lockGridScrollAxis(grid);
    function scroll(options: WheelEventInit) {
      // happy-dom's WheelEvent drops modifier keys.
      const event = Object.assign(new Event("wheel", { cancelable: true }), {
        deltaMode: 0,
        deltaX: 20,
        deltaY: 4,
        ...options,
      });
      expect(grid.dispatchEvent(event)).toBe(true);
      grid.scrollLeft += event.deltaX;
      grid.scrollTop += event.deltaY;
      grid.dispatchEvent(new Event("scroll"));
      return grid.scrollTop;
    }
    expect(scroll({})).toBe(0);
    expect(grid.scrollLeft).toBe(20);
    expect(scroll({ shiftKey: true })).toBe(4);
    expect(scroll({ ctrlKey: true })).toBe(8);
    expect(scroll({ deltaMode: 1 })).toBe(12);
    expect(scroll({})).toBe(12);
    expect(scroll({ deltaX: 4, deltaY: 20, shiftKey: true })).toBe(32);
    const left = grid.scrollLeft;
    expect(scroll({ deltaX: 4, deltaY: 20 })).toBe(52);
    expect(grid.scrollLeft).toBe(left);
    grid.dispatchEvent(new Event("keydown"));
    grid.scrollTop = 50;
    grid.dispatchEvent(new Event("scroll"));
    expect(grid.scrollTop).toBe(50);
    remove();
    expect(scroll({})).toBe(54);
  });

  it("lets programmatic jumps through and expires drift at a scroll boundary", () => {
    vi.useFakeTimers();
    const grid = document.createElement("div");
    const remove = lockGridScrollAxis(grid);
    try {
      grid.dispatchEvent(new WheelEvent("wheel", { deltaX: 20, deltaY: 4 }));
      grid.scrollTop = 200;
      grid.dispatchEvent(new Event("scroll"));
      expect(grid.scrollTop).toBe(200);
      grid.scrollTop = 0;
      grid.dispatchEvent(new Event("scroll"));
      grid.dispatchEvent(new WheelEvent("wheel", { deltaX: 20, deltaY: -4 }));
      grid.scrollLeft = 20;
      grid.dispatchEvent(new Event("scroll"));
      grid.scrollTop = 2;
      grid.dispatchEvent(new Event("scroll"));
      expect(grid.scrollTop).toBe(2);
      grid.dispatchEvent(new WheelEvent("wheel", { deltaX: 20, deltaY: 4 }));
      vi.advanceTimersByTime(150);
      grid.scrollTop = 4;
      grid.dispatchEvent(new Event("scroll"));
      expect(grid.scrollTop).toBe(4);
    } finally {
      remove();
      vi.useRealTimers();
    }
  });
});
