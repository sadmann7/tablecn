import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

export interface RegistryFile {
  path: string;
  target?: string;
  type: string;
}

export interface RegistryItem {
  name: string;
  dependencies?: string[];
  registryDependencies?: string[];
  files?: RegistryFile[];
  css?: Record<string, unknown>;
}

export interface Registry {
  items: RegistryItem[];
}

export function resolveBaseItems(registry: Registry, baseName: string) {
  return registry.items
    .filter((item) => getIsItemInBase(item, baseName))
    .map((item) => {
      const files = item.files?.map((file) => resolveFile(file, baseName));

      return {
        ...item,
        dependencies: withImportedDependencies(item.dependencies, files),
        registryDependencies:
          baseName === "ui-sdk"
            ? withImportedPrimitives(item.registryDependencies, files)
            : item.registryDependencies,
        files,
      };
    });
}

// Components and hooks import their base's primitives, so a radix fallback for
// one would mix two bases in one install. Primitives still fall back.
function getIsItemInBase(item: RegistryItem, baseName: string) {
  return (item.files ?? []).every((file) => {
    const isBaseCode = ["components/", "hooks/"].some((dir) =>
      file.path.startsWith(`${baseTree("radix")}${dir}`),
    );
    if (!isBaseCode) return true;

    const override = file.path.replace(baseTree("radix"), baseTree(baseName));
    return existsSync(path.join(ROOT, override));
  });
}

// `target` stays untouched so consumers get the same paths in every base.
function resolveFile(file: RegistryFile, baseName: string): RegistryFile {
  if (baseName === "radix") return file;

  const override = file.path.replace(baseTree("radix"), baseTree(baseName));

  return existsSync(path.join(ROOT, override))
    ? { ...file, path: override }
    : file;
}

function baseTree(baseName: string) {
  return `src/registry/bases/${baseName}/`;
}

// Base UI and React Aria are peers of their base trees, not of registry.json, so
// each item gets the dependencies its resolved files import.
function withImportedDependencies(
  dependencies: string[] | undefined,
  files: RegistryFile[] | undefined,
) {
  const contents =
    files?.map((file) => readFileSync(path.join(ROOT, file.path), "utf8")) ??
    [];

  const next = [...(dependencies ?? [])];

  for (const pkg of [
    "@dnd-kit/core",
    "@dnd-kit/modifiers",
    "@dnd-kit/sortable",
    "@dnd-kit/utilities",
    "@base-ui/react",
    "@base-ui/utils",
    "react-aria",
    "react-aria-components",
    "@ui-sdk/core",
    "@ui-sdk/react",
    "@internationalized/date",
    "zod",
  ] as const) {
    if (contents.some((content) => importsPackage(content, pkg))) {
      const dependency = getPinnedDependency(pkg);
      if (!next.includes(dependency)) next.push(dependency);
    }
  }

  if (next.includes(getPinnedDependency("@ui-sdk/react"))) {
    const core = getPinnedDependency("@ui-sdk/core");
    if (!next.includes(core)) next.push(core);
  }

  return next.length > 0 ? next : dependencies;
}

// UI SDK items skip shadcn primitives they don't import, like the slider that
// renders every thumb at index 0, which the slider filter replaces.
function withImportedPrimitives(
  registryDependencies: string[] | undefined,
  files: RegistryFile[] | undefined,
) {
  if (!registryDependencies || !files) return registryDependencies;

  const contents = files.map((file) =>
    readFileSync(path.join(ROOT, file.path), "utf8"),
  );

  return registryDependencies.filter(
    (name) =>
      name.includes("/") ||
      name.includes(":") ||
      contents.some((content) => content.includes(`/ui/${name}"`)),
  );
}

const PINNED_PACKAGES = new Set([
  "@base-ui/utils",
  "@ui-sdk/core",
  "@ui-sdk/react",
]);

// A 0.x package can break in a minor release, and registry users would
// otherwise install the latest one.
function getPinnedDependency(pkg: string) {
  if (!PINNED_PACKAGES.has(pkg)) return pkg;
  const manifest = JSON.parse(
    readFileSync(path.join(ROOT, "package.json"), "utf8"),
  ) as { dependencies: Record<string, string> };
  return `${pkg}@${manifest.dependencies[pkg]}`;
}

// A bare prefix would make `"react-aria` match `"react-aria-components`.
function importsPackage(content: string, pkg: string) {
  return content.includes(`"${pkg}"`) || content.includes(`"${pkg}/`);
}
