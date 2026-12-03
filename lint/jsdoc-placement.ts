interface Node {
  type: string;
  range: [number, number];
}

interface Comment {
  type: "Line" | "Block" | "Shebang";
  value: string;
  range: [number, number];
}

interface Context {
  filename: string;
  sourceCode: {
    text: string;
    ast: { body: Node[] };
    getAllComments: () => Comment[];
  };
  report: (diagnostic: { node: Comment; message: string }) => void;
}

const FUNCTION_TYPES = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);
const EXPORT_TYPES = new Set([
  "ExportNamedDeclaration",
  "ExportDefaultDeclaration",
]);
const WRAPPERS = new Set(["forwardRef", "memo"]);
const COMPONENT_NAME = /^[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)*$/;
const JSX_FILE = /\.[jt]sx$/;

export const jsdocPlacement = {
  meta: {
    type: "suggestion" as const,
    docs: {
      description:
        "Keeps JSDoc on the public API: components and internal helpers get none, since their props and names carry the meaning",
    },
  },
  create(context: Context) {
    return {
      "Program:exit"() {
        const { body } = context.sourceCode.ast;
        const exported = getExportedNames(body);
        for (const statement of body) {
          const isExport = EXPORT_TYPES.has(statement.type);
          const name = getFunctionName(
            isExport ? getField(statement, "declaration") : statement,
          );
          if (!name) continue;
          const jsdoc = getJSDoc(context, statement);
          if (!jsdoc) continue;
          if (JSX_FILE.test(context.filename) && COMPONENT_NAME.test(name)) {
            context.report({
              node: jsdoc,
              message: `Drop the JSDoc on the \`${name}\` component; document its props instead.`,
            });
          } else if (!isExport && !exported.has(name)) {
            context.report({
              node: jsdoc,
              message: `Drop the JSDoc on the internal helper \`${name}\`; only exported API gets JSDoc.`,
            });
          }
        }
      },
    };
  },
};

function getFunctionName(declaration: unknown) {
  const type = getField(declaration, "type");
  if (type === "FunctionDeclaration") {
    return getName(getField(declaration, "id"));
  }
  if (type !== "VariableDeclaration") return undefined;
  const declarators = [getField(declaration, "declarations")].flat();
  if (declarators.length !== 1) return undefined;
  const [declarator] = declarators;
  if (!isFunction(getField(declarator, "init"))) return undefined;
  return getName(getField(declarator, "id"));
}

function isFunction(node: unknown): boolean {
  const type = getField(node, "type");
  if (typeof type === "string" && FUNCTION_TYPES.has(type)) return true;
  if (type !== "CallExpression") return false;
  const callee = getField(node, "callee");
  const calleeName =
    getField(callee, "type") === "MemberExpression"
      ? getName(getField(callee, "property"))
      : getName(callee);
  return (
    calleeName !== undefined &&
    WRAPPERS.has(calleeName) &&
    isFunction([getField(node, "arguments")].flat()[0])
  );
}

function getJSDoc(context: Context, statement: Node) {
  const { text } = context.sourceCode;
  const jsdoc = context.sourceCode
    .getAllComments()
    .filter((comment) => comment.range[1] <= statement.range[0])
    .at(-1);
  if (
    jsdoc?.type !== "Block" ||
    !jsdoc.value.startsWith("*") ||
    text.slice(jsdoc.range[1], statement.range[0]).trim()
  ) {
    return null;
  }
  const isFileHeader = !text.slice(0, jsdoc.range[0]).trim();
  return isFileHeader ? null : jsdoc;
}

function getExportedNames(body: Node[]) {
  const names = new Set<string>();
  for (const statement of body) {
    if (statement.type === "ExportDefaultDeclaration") {
      const name = getName(getField(statement, "declaration"));
      if (name) names.add(name);
    }
    if (statement.type !== "ExportNamedDeclaration") continue;
    for (const specifier of [getField(statement, "specifiers")].flat()) {
      const name = getName(getField(specifier, "local"));
      if (name) names.add(name);
    }
  }
  return names;
}

function getName(node: unknown) {
  if (getField(node, "type") !== "Identifier") return undefined;
  const name = getField(node, "name");
  return typeof name === "string" ? name : undefined;
}

function getField(node: unknown, key: string): unknown {
  if (typeof node !== "object" || node === null || !(key in node)) {
    return undefined;
  }
  return (node as Record<string, unknown>)[key];
}
