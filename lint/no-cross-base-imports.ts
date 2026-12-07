import path from "node:path";

interface Node {
  type: string;
  range: [number, number];
}

interface Context {
  filename: string;
  report: (diagnostic: { node: Node; message: string }) => void;
}

const FILE_BASE_PATTERN = /(?:^|\/)src\/registry\/bases\/([^/]+)\//;
const ALIAS_BASE_PATTERN = /^@\/registry\/bases\/([^/]+)(?:\/(.*))?$/;
const RESOLVED_BASE_PATTERN =
  /(?:^|\/)src\/registry\/bases\/([^/]+)(?:\/(.*))?$/;

export const noCrossBaseImports = {
  meta: {
    type: "problem" as const,
    docs: {
      description:
        "Keeps each registry base self-contained so files under one base cannot import primitives or components from another base",
    },
  },
  create(context: Context) {
    const normalizedFilename = context.filename.replaceAll("\\", "/");
    const matchedBase = FILE_BASE_PATTERN.exec(normalizedFilename)?.[1];
    if (!matchedBase) return {};
    const fileBase: string = matchedBase;

    function checkSource(source: unknown) {
      if (getField(source, "type") !== "Literal") return;
      const specifier = getField(source, "value");
      if (typeof specifier !== "string") return;

      const match = matchCrossBase(normalizedFilename, fileBase, specifier);
      if (!match) return;

      const replacement = match.rest
        ? `@/registry/bases/${fileBase}/${match.rest}`
        : `@/registry/bases/${fileBase}`;

      context.report({
        node: source as Node,
        message: `Import from \`${replacement}\` instead of \`${specifier}\`; files under \`${fileBase}\` must not import from \`${match.otherBase}\`.`,
      });
    }

    return {
      ImportDeclaration(node: Node) {
        checkSource(getField(node, "source"));
      },
      ExportNamedDeclaration(node: Node) {
        checkSource(getField(node, "source"));
      },
      ExportAllDeclaration(node: Node) {
        checkSource(getField(node, "source"));
      },
      ImportExpression(node: Node) {
        checkSource(getField(node, "source"));
      },
    };
  },
};

function matchCrossBase(
  normalizedFilename: string,
  fileBase: string,
  specifier: string,
) {
  const aliasMatch = ALIAS_BASE_PATTERN.exec(specifier);
  if (aliasMatch) {
    const [, otherBase = "", rest = ""] = aliasMatch;
    return otherBase !== fileBase ? { otherBase, rest } : null;
  }

  if (!specifier.startsWith(".")) return null;

  const resolved = path.posix.normalize(
    path.posix.join(path.posix.dirname(normalizedFilename), specifier),
  );
  const resolvedMatch = RESOLVED_BASE_PATTERN.exec(resolved);
  if (!resolvedMatch) return null;

  const [, otherBase = "", rest = ""] = resolvedMatch;
  return otherBase !== fileBase ? { otherBase, rest } : null;
}

function getField(node: unknown, key: string): unknown {
  if (typeof node !== "object" || node === null || !(key in node)) {
    return undefined;
  }
  return (node as Record<string, unknown>)[key];
}
