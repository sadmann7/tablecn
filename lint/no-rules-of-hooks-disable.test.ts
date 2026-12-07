import { RuleTester } from "oxlint/plugins-dev";

import { noRulesOfHooksDisable } from "./no-rules-of-hooks-disable.ts";

const ruleTester = new RuleTester();

ruleTester.run("no-rules-of-hooks-disable", noRulesOfHooksDisable, {
  valid: [
    "// oxlint-disable-next-line react-hooks/exhaustive-deps -- callback reads ref\nuseEffect(() => {}, []);",
    {
      code: "// oxlint-disable-next-line typescript/no-unnecessary-type-assertion -- narrows unknown\nconst x = String(v as string);",
      filename: "file.ts",
    },
    "// Regular comment mentioning react/rules-of-hooks.\nconst a = 1;",
  ],
  invalid: [
    {
      code: "// oxlint-disable-next-line react/rules-of-hooks -- fixed at mount\nconst store = (isControlled ? useA : useB)();",
      errors: [
        "Do not suppress `rules-of-hooks`; call hooks unconditionally or split into separate hooks at the component boundary.",
      ],
    },
    {
      code: "// eslint-disable-next-line react-hooks/rules-of-hooks\nconst store = useA();",
      errors: [
        "Do not suppress `rules-of-hooks`; call hooks unconditionally or split into separate hooks at the component boundary.",
      ],
    },
    {
      code: "/* oxlint-disable react/exhaustive-deps, react/rules-of-hooks */\nconst store = useA();",
      errors: [
        "Do not suppress `rules-of-hooks`; call hooks unconditionally or split into separate hooks at the component boundary.",
      ],
    },
    {
      code: "// oxlint-disable-next-line\nconst store = useA();",
      errors: [
        "Do not use a blanket lint disable; name the rule, and never suppress `rules-of-hooks`.",
      ],
    },
  ],
});
