import { afterEach, describe, expect, it, vi } from "vitest";

import { generateId } from "@/lib/id";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("generateId", () => {
  it("returns 12 alphanumeric characters by default", () => {
    expect(generateId()).toMatch(/^[0-9A-Za-z]{12}$/);
  });

  it("applies options passed as the first argument", () => {
    expect(generateId({ alphabet: "01", length: 32 })).toMatch(/^[01]{32}$/);
  });

  it("prefixes the ID when given a string", () => {
    expect(generateId("task")).toMatch(/^task_[0-9A-Za-z]{12}$/);
  });

  it("applies options alongside a prefix", () => {
    expect(generateId("filter", { alphabet: "xyz", length: 8 })).toMatch(
      /^filter_[xyz]{8}$/,
    );
  });

  it("returns an empty ID for a zero length", () => {
    expect(generateId({ length: 0 })).toBe("");
  });

  it("throws for an empty alphabet", () => {
    expect(() => generateId({ alphabet: "" })).toThrow(RangeError);
  });

  it.each([1.5, -1, Number.POSITIVE_INFINITY, Number.NaN])(
    "throws for a length of %s",
    (length) => {
      expect(() => generateId({ length })).toThrow(RangeError);
    },
  );

  it("draws from crypto.getRandomValues", () => {
    const spy = vi.spyOn(crypto, "getRandomValues");

    generateId();

    expect(spy).toHaveBeenCalled();
  });

  it("rejects values that would bias the modulo", () => {
    const biased = 2 ** 32 - 1;
    const batches = [[biased, 0], [1]];

    vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => {
      const target = array as Uint32Array;
      target.set(batches.shift() ?? []);
      return target;
    });

    expect(generateId({ alphabet: "abc", length: 2 })).toBe("ab");
  });

  it("uses every character of the alphabet about equally", () => {
    const alphabet = "abcdefghij";
    const counts = new Map<string, number>();

    for (const char of generateId({ alphabet, length: 50_000 })) {
      counts.set(char, (counts.get(char) ?? 0) + 1);
    }

    expect(counts.size).toBe(alphabet.length);
    for (const count of counts.values()) {
      expect(count).toBeGreaterThan(4_500);
      expect(count).toBeLessThan(5_500);
    }
  });
});
