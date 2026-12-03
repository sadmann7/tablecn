import { RuleTester } from "oxlint/plugins-dev";

import { jsdocPlacement } from "./jsdoc-placement.ts";

const ruleTester = new RuleTester();

ruleTester.run("jsdoc-placement", jsdocPlacement, {
  valid: [
    {
      code: "/** Sorts the rows by the active sort. */\nexport function sortRows() {}",
      filename: "rows.ts",
    },
    {
      code: "/** Reads the table state from the URL. */\nexport function useTableState() {}",
      filename: "use-table-state.tsx",
    },
    {
      code: "interface Props {\n  /** Whether the row can be selected. */\n  isSelectable?: boolean;\n}",
      filename: "row.tsx",
    },
    {
      code: "/**\n * Builds the registry.\n */\nfunction main() {}",
      filename: "build.ts",
    },
    {
      code: "/** Sorts the rows. */\nfunction sortRows() {}\nexport { sortRows };",
      filename: "rows.ts",
    },
    {
      code: "// Radix reads this before mount.\nfunction getDir() {}",
      filename: "dir.ts",
    },
  ],
  invalid: [
    {
      code: "const a = 1;\n/** Renders the toolbar. */\nexport function Toolbar() {}",
      filename: "toolbar.tsx",
      errors: [
        "Drop the JSDoc on the `Toolbar` component; document its props instead.",
      ],
    },
    {
      code: "const a = 1;\n/** The row. */\nexport const Row = React.memo(function Row() {});",
      filename: "row.tsx",
      errors: [
        "Drop the JSDoc on the `Row` component; document its props instead.",
      ],
    },
    {
      code: "export const a = 1;\n/** Clamps the index. */\nfunction clampIndex() {}",
      filename: "rows.ts",
      errors: [
        "Drop the JSDoc on the internal helper `clampIndex`; only exported API gets JSDoc.",
      ],
    },
    {
      code: "export const a = 1;\n/** Clamps the index. */\nconst clampIndex = () => {};",
      filename: "rows.ts",
      errors: [
        "Drop the JSDoc on the internal helper `clampIndex`; only exported API gets JSDoc.",
      ],
    },
  ],
});
