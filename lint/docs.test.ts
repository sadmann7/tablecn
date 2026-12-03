import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
const DOCS = ["AGENTS.md", "REVIEW.md", "CONTRIBUTING.md"];
const PNPM_BUILTINS = new Set(["add", "dlx", "exec", "i", "install", "run"]);
const CODE_SPAN = /`([^`\n]+)`/g;
const PNPM_COMMAND = /\bpnpm (?:run )?([\w:-]+)/g;
const FILE_EXTENSION = /\.(?:[cm]?[jt]sx?|json|jsonc|md|ya?ml|css)$/;

describe("agent docs", () => {
  const scripts = new Set(
    Object.keys(
      JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")).scripts,
    ),
  );
  const topLevel = new Set(readdirSync(ROOT));

  it.each(DOCS.filter((doc) => existsSync(path.join(ROOT, doc))))(
    "%s names only paths and scripts that exist",
    (doc) => {
      const text = readFileSync(path.join(ROOT, doc), "utf8");
      expect(findStaleReferences(text, { scripts, topLevel })).toEqual([]);
    },
  );

  it("flags a missing path and an unknown script", () => {
    const text =
      "Run `pnpm check:everything`, then read `src/hooks/use-missing.ts`. `Notion/Airtable` is prose.";
    expect(findStaleReferences(text, { scripts, topLevel })).toEqual([
      "path src/hooks/use-missing.ts",
      "script pnpm check:everything",
    ]);
  });
});

function findStaleReferences(
  text: string,
  { scripts, topLevel }: { scripts: Set<string>; topLevel: Set<string> },
) {
  const stale: string[] = [];
  for (const [, span = ""] of text.matchAll(CODE_SPAN)) {
    if (!isRepoPath(span, topLevel)) continue;
    if (!existsSync(path.join(ROOT, span)) && !isIgnored(span)) {
      stale.push(`path ${span}`);
    }
  }
  for (const [, script = ""] of text.matchAll(PNPM_COMMAND)) {
    if (!scripts.has(script) && !PNPM_BUILTINS.has(script)) {
      stale.push(`script pnpm ${script}`);
    }
  }
  return stale;
}

function isRepoPath(span: string, topLevel: Set<string>) {
  if (/[\s*<>{}$:]|^@|^https?:/.test(span)) return false;
  const [first = ""] = span.split("/");
  return (
    span.includes("/") && (topLevel.has(first) || FILE_EXTENSION.test(span))
  );
}

function isIgnored(file: string) {
  try {
    execFileSync("git", ["check-ignore", "-q", file], { cwd: ROOT });
    return true;
  } catch {
    return false;
  }
}
