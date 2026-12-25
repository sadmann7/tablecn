import { describe, expect, it } from "vitest";

import { getColumnLabel } from "@/lib/column-label";

describe("getColumnLabel", () => {
  it.each([
    ["the label", { header: "Est. hours", meta: { label: "Hours" } }, "Hours"],
    ["a text header", { header: "Est. hours", meta: {} }, "Est. hours"],
    ["the id for a custom header", { header: () => null }, "estHours"],
    ["the id for an empty header", { header: "", meta: {} }, "estHours"],
  ])("uses %s", (_, columnDef, label) => {
    expect(getColumnLabel({ id: "estHours", columnDef })).toBe(label);
  });
});
