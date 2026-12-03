import { parseSync, traverse } from "@babel/core";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const BASE_ROOT = path.resolve(
  import.meta.dirname,
  "../../registry/bases/base",
);

describe("Base UI registry files", () => {
  it("have no asChild attribute for the shadcn CLI to rewrite into render", () => {
    const files = readdirSync(BASE_ROOT, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx"))
      .sort();

    expect(files.flatMap(findAsChildAttributes)).toEqual([]);
  });
});

function findAsChildAttributes(file: string) {
  const ast = parseSync(readFileSync(path.join(BASE_ROOT, file), "utf8"), {
    filename: file,
    babelrc: false,
    configFile: false,
    parserOpts: { plugins: ["jsx", "typescript"] },
  });
  if (!ast) throw new Error(`Couldn't parse ${file}`);
  const found: string[] = [];
  traverse(ast, {
    JSXAttribute({ node }) {
      if (node.name.type === "JSXIdentifier" && node.name.name === "asChild") {
        found.push(`${file}:${node.loc?.start.line}`);
      }
    },
  });
  return found;
}
