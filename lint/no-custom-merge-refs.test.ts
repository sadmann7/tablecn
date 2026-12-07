import { RuleTester } from "oxlint/plugins-dev";

import { noCustomMergeRefs } from "./no-custom-merge-refs.ts";

const ruleTester = new RuleTester();

ruleTester.run("no-custom-merge-refs", noCustomMergeRefs, {
  valid: [
    'import { useMergedRefs } from "@base-ui/utils/useMergedRefs";\nconst merged = useMergedRefs(a, b);',
    "function mergeQuery(a, b) { return { ...a, ...b }; }",
    "const mergedRef = useMergedRefs(a, b);",
  ],
  invalid: [
    {
      code: "function mergeRefs(...refs) { return (node) => {}; }",
      errors: [
        "Use `useMergedRefs` from `@base-ui/utils/useMergedRefs` instead of a local `mergeRefs` helper.",
      ],
    },
    {
      code: "const composeRefs = (...refs) => (node) => {};",
      errors: [
        "Use `useMergedRefs` from `@base-ui/utils/useMergedRefs` instead of a local `composeRefs` helper.",
      ],
    },
    {
      code: "function useComposedRefs(a, b) { return a; }",
      errors: [
        "Use `useMergedRefs` from `@base-ui/utils/useMergedRefs` instead of a local `useComposedRefs` helper.",
      ],
    },
  ],
});
