interface Comment {
  type: "Line" | "Block" | "Shebang";
  value: string;
  range: [number, number];
}

interface Context {
  sourceCode: {
    getAllComments: () => Comment[];
  };
  report: (diagnostic: {
    node: Pick<Comment, "type" | "range">;
    message: string;
  }) => void;
}

const DISABLE_DIRECTIVE =
  /^\s*(?:oxlint|eslint)-disable(?:-next-line|-line)?(?:\s+([\s\S]*))?$/;
const RULES_OF_HOOKS = /^(?:react(?:-hooks)?\/)?rules-of-hooks$/;

export const noRulesOfHooksDisable = {
  meta: {
    type: "problem" as const,
    docs: {
      description:
        "Disallows suppressing rules-of-hooks so hooks are always called unconditionally or split at the component boundary",
    },
  },
  create(context: Context) {
    return {
      "Program:exit"() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (comment.type === "Shebang") continue;
          const match = DISABLE_DIRECTIVE.exec(comment.value);
          if (!match) continue;
          const rulesPart = (match[1] ?? "").split("--")[0]?.trim() ?? "";
          if (!rulesPart) {
            context.report({
              node: comment,
              message:
                "Do not use a blanket lint disable; name the rule, and never suppress `rules-of-hooks`.",
            });
            continue;
          }
          const rules = rulesPart.split(/[\s,]+/).filter(Boolean);
          if (rules.some((rule) => RULES_OF_HOOKS.test(rule))) {
            context.report({
              node: comment,
              message:
                "Do not suppress `rules-of-hooks`; call hooks unconditionally or split into separate hooks at the component boundary.",
            });
          }
        }
      },
    };
  },
};
