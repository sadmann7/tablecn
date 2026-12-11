import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  findBaseDrift,
  getAllPairs,
  getMustBeIdentical,
  type Pair,
  type Snapshot,
} from "../../../scripts/check-bases";

const SNAPSHOT_PATH = path.resolve(
  import.meta.dirname,
  "../../../registry/base-differences.json",
);

const snapshot = JSON.parse(readFileSync(SNAPSHOT_PATH, "utf8")) as Snapshot;

describe("check-bases", () => {
  it("keeps all registry bases in sync with no waived shared-file drift", () => {
    const pairs = getAllPairs();
    const { drifted, forbiddenDivergence, removed } = findBaseDrift(
      pairs,
      snapshot,
    );

    expect(forbiddenDivergence).toEqual([]);
    expect(drifted).toEqual([]);
    expect(removed).toEqual([]);
  });

  it("locks the shared table and alert primitives in the ui sdk base", () => {
    const pairs = getAllPairs().filter(
      (pair) =>
        pair.base === "ui-sdk" &&
        (pair.file === "ui/table.tsx" || pair.file === "ui/alert.tsx"),
    );

    expect(pairs).toHaveLength(2);
    for (const pair of pairs) {
      expect(pair.mustBeIdentical).toBe(true);
      expect(pair.state).toBe("identical");
    }
  });

  it("locks use-data-table.ts as identical across every base", () => {
    const tableHookPairs = getAllPairs().filter(
      (pair) => pair.file === "hooks/use-data-table.ts",
    );

    expect(tableHookPairs.map((pair) => pair.base)).toEqual([
      "base",
      "aria",
      "ui-sdk",
    ]);
    for (const pair of tableHookPairs) {
      expect(pair.mustBeIdentical).toBe(true);
      expect(pair.state).toBe("identical");
    }
  });

  it("flags drift on a shared hook even if base-differences.json records its hash", () => {
    const driftedPair: Pair = {
      base: "aria",
      file: "hooks/use-data-table.ts",
      state: "deadbeef1234",
      mustBeIdentical: true,
      changes: ["- const a = 1;", "+ const a = 2;"],
    };
    const waivedSnapshot: Snapshot = {
      aria: { "hooks/use-data-table.ts": "deadbeef1234" },
    };

    const result = findBaseDrift([driftedPair], waivedSnapshot);

    expect(result.forbiddenDivergence).toEqual([driftedPair]);
    expect(result.drifted).toEqual([]);
  });

  it("requires identical copies for hooks and base-agnostic files, not base-specific primitives", () => {
    expect(
      getMustBeIdentical(
        "hooks/use-data-grid.ts",
        'import { useDirection } from "@/registry/bases/radix/ui/direction";',
        'import { useDirection } from "@/registry/bases/base/ui/direction";',
      ),
    ).toBe(true);
    expect(
      getMustBeIdentical(
        "ui/skeleton.tsx",
        'import { cn } from "cn";',
        'import { cn } from "cn";',
      ),
    ).toBe(true);
    expect(
      getMustBeIdentical(
        "ui/button.tsx",
        'import { Slot } from "radix-ui";',
        'import { useRender } from "@base-ui/react/use-render";',
      ),
    ).toBe(false);
    expect(
      getMustBeIdentical(
        "ui/input.tsx",
        'import { cn } from "cn";',
        'import { Input } from "@ui-sdk/react/input";',
      ),
    ).toBe(false);
  });
});
