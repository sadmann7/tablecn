import { RuleTester } from "oxlint/plugins-dev";

import { resetToInitial } from "./reset-to-initial.ts";

const ruleTester = new RuleTester();

ruleTester.run("reset-to-initial", resetToInitial, {
  valid: [
    "table.resetSorting();",
    "table.resetColumnVisibility();",
    "table.resetColumnFilters(true);",
    "table.resetRowSelection(true);",
    "table.resetSorting(false);",
  ],
  invalid: [
    {
      code: "table.resetSorting(true);",
      errors: [
        "Call `resetSorting()` to go back to the initial state; `resetSorting(true)` drops the defaults the config and `initialState` set.",
      ],
    },
    {
      code: "table.resetColumnVisibility(true);",
      errors: [
        "Call `resetColumnVisibility()` to go back to the initial state; `resetColumnVisibility(true)` drops the defaults the config and `initialState` set.",
      ],
    },
    {
      code: "props.table.resetJoinOperator(true);",
      errors: [
        "Call `resetJoinOperator()` to go back to the initial state; `resetJoinOperator(true)` drops the defaults the config and `initialState` set.",
      ],
    },
  ],
});
