import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const ICON_PLACEHOLDER = "@/registry/icons/icon-placeholder";

interface RegistryFile {
  path: string;
  type: string;
  target?: string;
}

interface RegistryItem {
  name: string;
  registryDependencies?: string[];
  files: RegistryFile[];
}

const registry = JSON.parse(
  readFileSync(path.join(ROOT, "registry.json"), "utf8"),
) as { items: RegistryItem[] };

const FILE_DIRECTORIES: Record<string, RegExp> = {
  "registry:lib": /^src\/lib\/[^/]+\.tsx?$/,
  "registry:hook": /^src\/(registry\/bases\/radix\/)?hooks\/[^/]+\.tsx?$/,
  "registry:ui": /^src\/registry\/bases\/radix\/ui\/[^/]+\.tsx$/,
  "registry:component": /^src\/registry\/bases\/radix\/components\//,
};

describe("registry.json", () => {
  it("lists only files that exist", () => {
    const missing = registry.items.flatMap((item) =>
      item.files
        .filter((file) => !existsSync(path.join(ROOT, file.path)))
        .map((file) => `${item.name}: ${file.path}`),
    );

    expect(missing).toEqual([]);
  });

  it("keeps each file type in the folder the shadcn CLI installs it from", () => {
    const misplaced = registry.items.flatMap((item) =>
      item.files
        .filter((file) => !FILE_DIRECTORIES[file.type]?.test(file.path))
        .map((file) => `${item.name}: ${file.type} ${file.path}`),
    );

    expect(misplaced).toEqual([]);
  });

  it.each(["radix", "base", "aria"])(
    "ships every local module its %s files import",
    (base) => {
      const unresolved = registry.items
        .filter((item) => getIsItemInBase(item, base))
        .flatMap((item) => {
          const files = item.files.map((file) => resolvePath(file.path, base));
          const shipped = new Set(files);
          const dependencies = new Set(item.registryDependencies ?? []);

          return files.flatMap((file) =>
            getLocalImports(file)
              .filter((specifier) => {
                const primitive = specifier.match(
                  /^@\/registry\/bases\/[a-z]+\/ui\/(.+)$/,
                )?.[1];
                if (primitive && dependencies.has(primitive)) return false;
                return ![".ts", ".tsx"].some((extension) =>
                  shipped.has(`src/${specifier.slice(2)}${extension}`),
                );
              })
              .map((specifier) => `${item.name}: ${file} -> ${specifier}`),
          );
        });

      expect(unresolved).toEqual([]);
    },
  );
});

function getIsItemInBase(item: RegistryItem, base: string) {
  return item.files.every(
    (file) =>
      !/^src\/registry\/bases\/radix\/(components|hooks)\//.test(file.path) ||
      existsSync(path.join(ROOT, toBase(file.path, base))),
  );
}

function resolvePath(filePath: string, base: string) {
  const override = toBase(filePath, base);
  return existsSync(path.join(ROOT, override)) ? override : filePath;
}

function toBase(filePath: string, base: string) {
  return filePath.replace(
    "src/registry/bases/radix/",
    `src/registry/bases/${base}/`,
  );
}

function getLocalImports(filePath: string) {
  const source = readFileSync(path.join(ROOT, filePath), "utf8");
  return Array.from(
    source.matchAll(/from\s+"(@\/[^"]+)"/g),
    (match) => match[1] ?? "",
  ).filter((specifier) => specifier !== ICON_PLACEHOLDER);
}
