import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const LOCAL_IMPORT = /\bfrom\s+["']@\/([^"']+)["']/g;
const PRIMITIVE = /^registry\/bases\/radix\/ui\/([\w-]+)$/;
const ICONS = "registry/icons/icon-placeholder";
const BASES = ["radix", "base", "aria"];

interface RegistryItem {
  name: string;
  registryDependencies?: string[];
  files?: { path: string }[];
}

const registry: { items: RegistryItem[] } = JSON.parse(
  readFileSync(path.join(ROOT, "registry.json"), "utf8"),
);

describe("registry.json", () => {
  it.each(registry.items.map((item) => [item.name, item] as const))(
    "%s ships every local file its files import",
    (_, item) => {
      expect(findMissingImports(item)).toEqual([]);
    },
  );

  it("flags an import the item doesn't ship", () => {
    const item = registry.items.find((entry) => entry.name === "data-grid");
    if (!item) throw new Error("Expected a data-grid item");
    const trimmed = {
      ...item,
      files: item.files?.filter(
        (file) => !file.path.endsWith("data-grid-utils.ts"),
      ),
    };
    expect(findMissingImports(trimmed)).toContain("src/lib/data-grid-utils.ts");
  });
});

function findMissingImports(item: RegistryItem) {
  const shipped = new Set(item.files?.map((file) => file.path));
  const dependencies = new Set(item.registryDependencies);
  const missing = new Set<string>();
  for (const file of item.files ?? []) {
    if (!existsSync(path.join(ROOT, file.path))) {
      missing.add(file.path);
      continue;
    }
    for (const specifier of getLocalImports(file.path)) {
      if (specifier === ICONS) continue;
      const primitive = PRIMITIVE.exec(specifier)?.[1];
      if (primitive && dependencies.has(primitive)) continue;
      const resolved = resolveImport(`src/${specifier}`);
      if (!shipped.has(resolved)) missing.add(resolved);
    }
  }
  return [...missing].sort();
}

function getLocalImports(radixPath: string) {
  const copies = BASES.map((base) =>
    radixPath.replace("/bases/radix/", `/bases/${base}/`),
  ).filter((copy) => existsSync(path.join(ROOT, copy)));
  return copies.flatMap((copy) =>
    Array.from(
      readFileSync(path.join(ROOT, copy), "utf8").matchAll(LOCAL_IMPORT),
      ([, specifier = ""]) =>
        specifier.replace(/^registry\/bases\/\w+\//, "registry/bases/radix/"),
    ),
  );
}

function resolveImport(specifier: string) {
  const extension = [".ts", ".tsx"].find((candidate) =>
    existsSync(path.join(ROOT, specifier + candidate)),
  );
  return specifier + (extension ?? "");
}
