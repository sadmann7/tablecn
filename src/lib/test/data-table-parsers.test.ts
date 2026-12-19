import { describe, expect, it } from "vitest";

import {
  getColumnFilterCodec,
  getColumnFilters,
  getColumnFiltersKey,
  getSortingCodec,
  parseColumnFilter,
  serializeColumnFilter,
} from "@/lib/data-table-parsers";

describe("parseColumnFilter", () => {
  it("uses the variant default when the param has no operator", () => {
    expect(parseColumnFilter("status", "select", "todo,done")).toMatchObject({
      operator: "inArray",
      value: ["todo", "done"],
    });
    expect(parseColumnFilter("title", "text", "the")).toMatchObject({
      operator: "iLike",
      value: "the",
    });
    expect(parseColumnFilter("estimatedHours", "number", "2,8")).toMatchObject({
      operator: "isBetween",
      value: ["2", "8"],
    });
  });

  it("reads short operator names, internal names, and any case", () => {
    expect(parseColumnFilter("status", "select", "not.in.todo")).toMatchObject({
      operator: "notInArray",
      value: ["todo"],
    });
    expect(
      parseColumnFilter("status", "select", "notInArray.todo"),
    ).toMatchObject({ operator: "notInArray", value: ["todo"] });
    expect(
      parseColumnFilter("estimatedHours", "number", "LTE.8"),
    ).toMatchObject({ operator: "lte", value: "8" });
    expect(parseColumnFilter("title", "text", "is.empty")).toMatchObject({
      operator: "isEmpty",
      value: "",
    });
    expect(parseColumnFilter("title", "text", "not.is.empty")).toMatchObject({
      operator: "isNotEmpty",
      value: "",
    });
  });

  it("keeps a lookalike operator as text when the variant does not support it", () => {
    expect(parseColumnFilter("title", "text", "in")).toMatchObject({
      operator: "iLike",
      value: "in",
    });
    expect(parseColumnFilter("title", "text", "in.progress")).toMatchObject({
      operator: "iLike",
      value: "in.progress",
    });
    expect(parseColumnFilter("priority", "select", "bogus.xyz")).toMatchObject({
      operator: "inArray",
      value: ["bogus.xyz"],
    });
  });

  it("keeps open bounds and quotes items that contain commas", () => {
    expect(parseColumnFilter("estimatedHours", "number", ",3")).toMatchObject({
      value: ["", "3"],
    });
    expect(parseColumnFilter("estimatedHours", "number", "2,")).toMatchObject({
      value: ["2", ""],
    });
    expect(parseColumnFilter("status", "select", '"to,do",done')).toMatchObject(
      { value: ["to,do", "done"] },
    );
    expect(parseColumnFilter("status", "select", '" todo "')).toMatchObject({
      value: [" todo "],
    });
  });

  it("stores dates as calendar days", () => {
    expect(
      parseColumnFilter("createdAt", "date", "2026-10-01,2026-10-07"),
    ).toMatchObject({
      operator: "isBetween",
      value: ["2026-10-01", "2026-10-07"],
    });
    expect(
      parseColumnFilter("createdAt", "date", "lte.2026-06-30"),
    ).toMatchObject({ operator: "lte", value: "2026-06-30" });
  });

  it("parses quoted quotes, empty list items, and a single between bound", () => {
    expect(
      parseColumnFilter("status", "select", '"say ""hi""",done'),
    ).toMatchObject({ value: ['say "hi"', "done"] });
    expect(parseColumnFilter("status", "select", "todo,,done")).toMatchObject({
      value: ["todo", "done"],
    });
    expect(
      parseColumnFilter("estimatedHours", "number", "between.5"),
    ).toMatchObject({ operator: "isBetween", value: ["5", ""] });
  });

  it("drops non-numeric range bounds and swaps reversed ones", () => {
    expect(parseColumnFilter("estimatedHours", "number", "abc")).toMatchObject({
      operator: "eq",
      value: "abc",
    });
    expect(
      parseColumnFilter("estimatedHours", "number", "2,abc"),
    ).toMatchObject({ value: ["2", ""] });
    expect(parseColumnFilter("estimatedHours", "number", "8,2")).toMatchObject({
      value: ["2", "8"],
    });
    expect(
      parseColumnFilter("estimatedHours", "number", "between.8,2"),
    ).toMatchObject({ operator: "isBetween", value: ["2", "8"] });
    expect(
      serializeColumnFilter(
        parseColumnFilter("estimatedHours", "number", "8,2"),
      ),
    ).toBe("2,8");
  });

  it("reads a comma as between for numbers and dates", () => {
    expect(parseColumnFilter("estimatedHours", "number", "1,5")).toMatchObject({
      operator: "isBetween",
      value: ["1", "5"],
    });
    expect(parseColumnFilter("estimatedHours", "number", "5")).toMatchObject({
      operator: "eq",
      value: "5",
    });
    expect(
      parseColumnFilter("createdAt", "date", "2026-01-01,2026-12-31"),
    ).toMatchObject({
      operator: "isBetween",
      value: ["2026-01-01", "2026-12-31"],
    });
    expect(parseColumnFilter("createdAt", "date", "2026-01-01")).toMatchObject({
      operator: "eq",
      value: "2026-01-01",
    });
    expect(parseColumnFilter("title", "text", "a,b")).toMatchObject({
      operator: "iLike",
      value: "a,b",
    });
  });

  it("swaps a reversed date range", () => {
    expect(
      parseColumnFilter("createdAt", "date", "2026-10-07,2026-10-01"),
    ).toMatchObject({ value: ["2026-10-01", "2026-10-07"] });
    expect(
      parseColumnFilter("createdAt", "date", "between.2026-10-07,2026-10-01"),
    ).toMatchObject({
      operator: "isBetween",
      value: ["2026-10-01", "2026-10-07"],
    });
  });

  it("reads a filter without a value as no filter", () => {
    const codec = getColumnFilterCodec("title", "text");

    expect(codec.parse("ilike.")).toBeNull();
    expect(codec.parse("")).toBeNull();
    expect(codec.parse("the")).toMatchObject({
      operator: "iLike",
      value: "the",
    });
    expect(codec.parse("is.empty")).toMatchObject({
      operator: "isEmpty",
      value: "",
    });
  });
});

describe("serializeColumnFilter", () => {
  it("leaves out the default operator and writes the others", () => {
    expect(
      serializeColumnFilter(parseColumnFilter("status", "select", "todo,done")),
    ).toBe("todo,done");
    expect(
      serializeColumnFilter(
        parseColumnFilter("status", "select", "not.in.todo"),
      ),
    ).toBe("not.in.todo");
    expect(
      serializeColumnFilter(
        parseColumnFilter("estimatedHours", "number", "gte.1.5"),
      ),
    ).toBe("gte.1.5");
    expect(
      serializeColumnFilter(parseColumnFilter("title", "text", "is.empty")),
    ).toBe("is.empty");
    expect(
      serializeColumnFilter(
        parseColumnFilter("status", "select", '"to,do",done'),
      ),
    ).toBe('"to,do",done');
    expect(
      serializeColumnFilter(
        parseColumnFilter("title", "text", "ilike.eq.hello"),
      ),
    ).toBe("ilike.eq.hello");
    expect(
      serializeColumnFilter(
        parseColumnFilter("status", "select", '"say ""hi""",done'),
      ),
    ).toBe('"say ""hi""",done');
  });

  it("writes the shorthand back", () => {
    expect(
      serializeColumnFilter({
        id: "estimatedHours",
        filterId: "estimatedHours-0",
        variant: "number",
        operator: "isBetween",
        value: ["1", "5"],
      }),
    ).toBe("1,5");
    expect(
      serializeColumnFilter({
        id: "estimatedHours",
        filterId: "estimatedHours-0",
        variant: "number",
        operator: "eq",
        value: "5",
      }),
    ).toBe("5");
    expect(
      serializeColumnFilter({
        id: "status",
        filterId: "status-0",
        variant: "select",
        operator: "inArray",
        value: ["todo", "done"],
      }),
    ).toBe("todo,done");
  });

  it("serializes one param per filter through the codec", () => {
    const codec = getColumnFilterCodec("estimatedHours", "number");

    expect(
      [
        parseColumnFilter("estimatedHours", "number", "gte.2"),
        parseColumnFilter("estimatedHours", "number", "lte.8"),
      ].map(codec.serialize),
    ).toEqual(["gte.2", "lte.8"]);
  });
});

describe("getColumnFilters", () => {
  it("numbers filters per column and builds a stable key", () => {
    const title = parseColumnFilter("title", "text", "the");
    const status = parseColumnFilter("status", "select", "todo");
    const filters = getColumnFilters(["title", "status"], {
      title: [title, title],
      status: [status],
    });

    expect(filters.map((filter) => filter.filterId)).toEqual([
      "title-0",
      "title-1",
      "status-0",
    ]);
    expect(getColumnFiltersKey([status, title])).toBe("status=todo&title=the");
    expect(getColumnFiltersKey([])).toBe("");
  });
});

describe("getSortingCodec", () => {
  const parser = getSortingCodec(["title", "createdAt"]);

  it("reads the compact form and rejects unknown columns", () => {
    expect(parser.parse("createdAt.desc,title.asc")).toEqual([
      { id: "createdAt", desc: true },
      { id: "title", desc: false },
    ]);
    expect(parser.parse("missing.desc")).toBeNull();
  });

  it("writes compact sort and falls back to JSON when that cannot round-trip", () => {
    expect(
      parser.serialize([
        { id: "createdAt", desc: true },
        { id: "title", desc: false },
      ]),
    ).toBe("createdAt.desc,title.asc");
    const commaParser = getSortingCodec(["a,b"] as const);
    expect(commaParser.serialize([{ id: "a,b", desc: true }])).toBe(
      JSON.stringify([{ id: "a,b", desc: true }]),
    );
    expect(getSortingCodec().serialize([{ id: "[title]", desc: false }])).toBe(
      JSON.stringify([{ id: "[title]", desc: false }]),
    );
    expect(parser.serialize([])).toBe("[]");
  });

  it("reads JSON sorting and rejects a broken list", () => {
    expect(parser.parse('[{"id":"title","desc":true}]')).toEqual([
      { id: "title", desc: true },
    ]);
    expect(parser.parse("[]")).toEqual([]);
    expect(parser.parse("[")).toBeNull();
    expect(parser.parse("title")).toBeNull();
    expect(parser.parse(".desc")).toBeNull();
    expect(getSortingCodec().parse("missing.desc")).toEqual([
      { id: "missing", desc: true },
    ]);
    expect(getSortingCodec(new Set(["title"])).parse("title.asc")).toEqual([
      { id: "title", desc: false },
    ]);
    expect(getSortingCodec(new Set(["title"])).parse("missing.asc")).toBe(null);
  });

  it("treats the same sort list as equal", () => {
    const sorting = [{ id: "title" as const, desc: true }];
    expect(parser.eq(sorting, [{ id: "title", desc: true }])).toBe(true);
    expect(parser.eq(sorting, [{ id: "title", desc: false }])).toBe(false);
    expect(parser.eq(sorting, [])).toBe(false);
  });
});
