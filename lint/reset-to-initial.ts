interface Node {
  type: string;
  range: [number, number];
}

interface Context {
  report: (diagnostic: { node: Node; message: string }) => void;
}

const CONFIG_SEEDED_RESET =
  /^reset(?:Sorting|Pagination|PageIndex|PageSize|JoinOperator|ColumnVisibility|ColumnOrder|ColumnPinning|ColumnSizing|Grouping|Expanded|RowPinning)$/;

export const resetToInitial = {
  meta: {
    type: "problem" as const,
    docs: {
      description:
        "Keeps resets on the table's initial state, which the data table config seeds, instead of the blank default state",
    },
  },
  create(context: Context) {
    return {
      CallExpression(node: Node) {
        const callee = getField(node, "callee");
        const name =
          getField(callee, "type") === "MemberExpression"
            ? getField(getField(callee, "property"), "name")
            : undefined;
        if (typeof name !== "string" || !CONFIG_SEEDED_RESET.test(name)) {
          return;
        }
        const argument = [getField(node, "arguments")].flat()[0];
        if (
          getField(argument, "type") !== "Literal" ||
          getField(argument, "value") !== true
        ) {
          return;
        }
        context.report({
          node,
          message: `Call \`${name}()\` to go back to the initial state; \`${name}(true)\` drops the defaults the config and \`initialState\` set.`,
        });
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
