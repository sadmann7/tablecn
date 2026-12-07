interface Node {
  type: string;
  range: [number, number];
}

interface Context {
  report: (diagnostic: { node: Node; message: string }) => void;
}

const CUSTOM_REF_MERGER = /^(?:use)?(?:merge|merged|compose|composed)Refs$/i;

export const noCustomMergeRefs = {
  meta: {
    type: "suggestion" as const,
    docs: {
      description:
        "Keeps ref merging on `@base-ui/utils/useMergedRefs` instead of local hand-rolled helpers",
    },
  },
  create(context: Context) {
    function checkId(id: unknown) {
      if (getField(id, "type") !== "Identifier") return;
      const name = getField(id, "name");
      if (typeof name !== "string" || !CUSTOM_REF_MERGER.test(name)) return;
      context.report({
        node: id as Node,
        message: `Use \`useMergedRefs\` from \`@base-ui/utils/useMergedRefs\` instead of a local \`${name}\` helper.`,
      });
    }

    return {
      FunctionDeclaration(node: Node) {
        checkId(getField(node, "id"));
      },
      VariableDeclarator(node: Node) {
        const init = getField(node, "init");
        const initType = getField(init, "type");
        if (
          initType !== "ArrowFunctionExpression" &&
          initType !== "FunctionExpression"
        ) {
          return;
        }
        checkId(getField(node, "id"));
      },
    };
  },
};

function getField(node: unknown, key: string): unknown {
  if (typeof node !== "object" || node === null || !(key in node)) {
    return undefined;
  }
  return (node as Record<string, unknown>)[key];
}
