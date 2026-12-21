import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { BASES } from "../../../registry/bases";
import {
  type Registry,
  type RegistryItem,
  resolveBaseItems,
} from "../../../scripts/resolve-registry-items";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const IMPORT_SPECIFIER = /\bfrom\s+["']([^"']+)["']/g;
const ICONS = "@/registry/icons/icon-placeholder";
const BASE_NAMES = BASES.map((base) => base.name);

const FILE_DIRECTORIES: Record<string, RegExp> = {
  "registry:lib": /^src\/lib\/[^/]+\.tsx?$/,
  "registry:hook": /^src\/(registry\/bases\/radix\/)?hooks\/[^/]+\.tsx?$/,
  "registry:ui": /^src\/registry\/bases\/radix\/ui\/[^/]+\.tsx$/,
  "registry:component": /^src\/registry\/bases\/radix\/components\//,
};

// Peer, icon, and shadcn-rewritten packages installed outside item dependencies.
const IMPLICIT_PACKAGES = new Set(["cn", "lucide-react", "react", "react-dom"]);

// TODO: https://linear.app/gamepad/issue/BASE-289 React Aria has no data grid yet.
const MISSING_ITEMS: Record<string, RegExp> = {
  aria: /^data-grid/,
};

const PRIMITIVE_PACKAGES: Record<string, string> = {
  cmdk: "command",
  "react-day-picker": "calendar",
};

const BASE_PACKAGES: Record<string, string> = {
  radix: "radix-ui",
  base: "@base-ui/react",
  aria: "react-aria-components",
  "ui-sdk": "@ui-sdk/react",
};

const REPLACED_PACKAGES: Record<string, string[]> = {
  "ui-sdk": ["cmdk", "react-day-picker"],
};

const registry = JSON.parse(
  readFileSync(path.join(ROOT, "registry.json"), "utf8"),
) as Registry;

describe("registry.json", () => {
  it("lists only files that exist", () => {
    const missing = registry.items.flatMap((item) =>
      (item.files ?? [])
        .filter((file) => !existsSync(path.join(ROOT, file.path)))
        .map((file) => `${item.name}: ${file.path}`),
    );

    expect(missing).toEqual([]);
  });

  it("keeps each file type in the folder the shadcn CLI installs it from", () => {
    const misplaced = registry.items.flatMap((item) =>
      (item.files ?? [])
        .filter((file) => !FILE_DIRECTORIES[file.type]?.test(file.path))
        .map((file) => `${item.name}: ${file.type} ${file.path}`),
    );

    expect(misplaced).toEqual([]);
  });

  it.each(BASE_NAMES)(
    "ships every local module its %s items import",
    (base) => {
      const unresolved = resolveBaseItems(registry, base).flatMap((item) =>
        findMissingLocalImports(item, base).map(
          (specifier) => `${item.name}: ${specifier}`,
        ),
      );

      expect(unresolved).toEqual([]);
    },
  );

  it.each(BASE_NAMES)(
    "declares every external package its %s items import",
    (base) => {
      const undeclared = resolveBaseItems(registry, base).flatMap((item) =>
        findMissingPackageDependencies(item, base).map(
          (pkg) => `${item.name}: ${pkg}`,
        ),
      );

      expect(undeclared).toEqual([]);
    },
  );

  it.each(BASE_NAMES)("registers the same items in %s as in radix", (base) => {
    const getNames = (name: string) =>
      resolveBaseItems(registry, name).map((item) => item.name);
    const expected = getNames("radix").filter(
      (name) => !MISSING_ITEMS[base]?.test(name),
    );

    expect(getNames(base)).toEqual(expected);
  });

  it.each(BASE_NAMES)(
    "keeps everything %s's components reach free of other bases' packages",
    (base) => {
      const foreign = Object.entries(BASE_PACKAGES)
        .filter(([owner]) => owner !== base)
        .map(([, pkg]) => pkg)
        .concat(REPLACED_PACKAGES[base] ?? []);
      const leaks = listReachableFiles(base).flatMap((file) =>
        [...new Set(getImportSpecifiers(file).map(getPackageName))]
          .filter((pkg) => foreign.includes(pkg))
          .map((pkg) => `${file} imports ${pkg}`),
      );

      expect(leaks).toEqual([]);
    },
  );

  it("ships the reduced motion rule this app uses", () => {
    const item = registry.items.find(({ name }) => name === "reduced-motion");
    const css = JSON.stringify(item?.css)
      .replaceAll(/["\s]/g, "")
      .replaceAll(":{", "{")
      .replaceAll(/,(?=[a-z-]+:)/g, ";");
    const globals = readFileSync(
      path.join(ROOT, "src/styles/globals.css"),
      "utf8",
    );
    const [rule] =
      /@media \(prefers-reduced-motion: reduce\) \{[^}]+\}\s*\}/.exec(
        globals,
      ) ?? [];

    expect(rule).toBeDefined();
    expect(css).toContain(rule?.replaceAll(/\s/g, "").replaceAll(";}", "}"));
  });

  it("installs only the ui sdk primitives each item imports", () => {
    const unused = resolveBaseItems(registry, "ui-sdk").flatMap((item) => {
      const contents = (item.files ?? []).map((file) =>
        readFileSync(path.join(ROOT, file.path), "utf8"),
      );
      return (item.registryDependencies ?? [])
        .filter((name) => !name.includes("/") && !name.includes(":"))
        .filter(
          (name) =>
            !contents.some((content) => content.includes(`/ui/${name}"`)),
        )
        .map((name) => `${item.name}: ${name}`);
    });

    expect(unused).toEqual([]);
  });

  it("flags a local import the item doesn't ship", () => {
    const item = resolveBaseItems(registry, "radix").find(
      (entry) => entry.name === "data-grid",
    );
    if (!item) throw new Error("Expected a data-grid item");
    const trimmed = {
      ...item,
      files: item.files?.filter(
        (file) => !file.path.endsWith("data-grid-utils.ts"),
      ),
    };
    expect(findMissingLocalImports(trimmed, "radix")).toContain(
      "src/lib/data-grid-utils.ts",
    );
  });

  it("flags an external package missing from dependencies", () => {
    const item = resolveBaseItems(registry, "radix").find(
      (entry) => entry.name === "data-table-sort-menu",
    );
    if (!item) throw new Error("Expected a data-table-sort-menu item");
    const trimmed = {
      ...item,
      dependencies: item.dependencies?.filter(
        (dep) => !dep.startsWith("@dnd-kit/"),
      ),
    };
    expect(findMissingPackageDependencies(trimmed, "radix")).toContain(
      "@dnd-kit/core",
    );
  });
});

function findMissingLocalImports(item: RegistryItem, base: string) {
  const shipped = new Set(item.files?.map((file) => file.path));
  const registryDependencies = new Set(item.registryDependencies ?? []);
  const primitivePattern = new RegExp(
    `^@/registry/bases/${base}/ui/([\\w-]+)$`,
  );
  const missing = new Set<string>();

  for (const file of item.files ?? []) {
    for (const specifier of getImportSpecifiers(file.path)) {
      if (!specifier.startsWith("@/") || specifier === ICONS) continue;
      const primitive = primitivePattern.exec(specifier)?.[1];
      if (primitive && registryDependencies.has(primitive)) continue;
      const resolved = resolveLocalPath(`src/${specifier.slice(2)}`);
      if (!shipped.has(resolved)) missing.add(resolved);
    }
  }

  return [...missing].sort();
}

function findMissingPackageDependencies(item: RegistryItem, base: string) {
  const declared = new Set((item.dependencies ?? []).map(stripPackageVersion));
  const registryDependencies = new Set(item.registryDependencies ?? []);
  const missing = new Set<string>();

  for (const file of item.files ?? []) {
    for (const specifier of getImportSpecifiers(file.path)) {
      if (
        specifier.startsWith(".") ||
        specifier.startsWith("@/") ||
        specifier.startsWith("node:")
      ) {
        continue;
      }
      const pkg = getPackageName(specifier);
      if (IMPLICIT_PACKAGES.has(pkg)) continue;
      if (base === "radix" && pkg === "radix-ui") continue;
      const requiredPrimitive = PRIMITIVE_PACKAGES[pkg];
      if (requiredPrimitive && registryDependencies.has(requiredPrimitive)) {
        continue;
      }
      if (!declared.has(pkg)) missing.add(pkg);
    }
  }

  return [...missing].sort();
}

function getImportSpecifiers(filePath: string) {
  const source = readFileSync(path.join(ROOT, filePath), "utf8");
  return Array.from(
    source.matchAll(IMPORT_SPECIFIER),
    ([, specifier = ""]) => specifier,
  );
}

function listReachableFiles(base: string) {
  const tree = `src/registry/bases/${base}`;
  const pending = ["components", "hooks"].flatMap((dir) =>
    listFiles(`${tree}/${dir}`),
  );
  const seen = new Set<string>();

  for (let file = pending.pop(); file; file = pending.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    for (const specifier of getImportSpecifiers(file)) {
      if (!specifier.startsWith(`@/registry/bases/${base}/`)) continue;
      pending.push(resolveLocalPath(`src/${specifier.slice(2)}`));
    }
  }

  return [...seen].sort();
}

function listFiles(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(
    (entry) =>
      entry.isDirectory()
        ? listFiles(`${dir}/${entry.name}`)
        : [`${dir}/${entry.name}`],
  );
}

function resolveLocalPath(specifier: string) {
  const extension = [".ts", ".tsx"].find((candidate) =>
    existsSync(path.join(ROOT, specifier + candidate)),
  );
  return specifier + (extension ?? "");
}

function getPackageName(specifier: string) {
  if (specifier.startsWith("@")) {
    return specifier.split("/").slice(0, 2).join("/");
  }
  return specifier.split("/")[0] ?? specifier;
}

function stripPackageVersion(dependency: string) {
  const versionAt = dependency.startsWith("@")
    ? dependency.indexOf("@", 1)
    : dependency.indexOf("@");
  return versionAt === -1 ? dependency : dependency.slice(0, versionAt);
}
