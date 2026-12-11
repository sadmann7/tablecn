import tailwind from "@tailwindcss/postcss";
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import postcss from "postcss";

export const grids = ["tablecn", "ag", "revo", "rdg", "glide"];
export async function bundle(grid) {
  mkdirSync("dist", { recursive: true });
  if (grid === "tablecn") {
    const from = resolve("../../src/styles/globals.css");
    const css = readFileSync(from, "utf8").replace(
      '@import "tailwindcss";',
      '@import "tailwindcss" source(none);\n@source "../registry/bases/radix/components/data-grid";\n@source "../registry/bases/radix/ui";',
    );
    const result = await postcss([tailwind({ optimize: true })]).process(css, {
      from,
    });
    writeFileSync("dist/theme.css", result.css);
  }
  const output = await build({
    plugins: [installedIcons()],
    entryPoints: [grid + ".jsx"],
    bundle: true,
    jsx: "automatic",
    minify: true,
    keepNames: process.env.PROFILE === "1",
    format: "esm",
    target: "es2022",
    sourcemap: "external",
    outfile: "dist/" + grid + ".js",
    define: { "process.env.NODE_ENV": '"production"' },
    alias: {
      react: grid === "glide" ? "react18" : "react",
      "react-dom": grid === "glide" ? "react-dom18" : "react-dom",
      "@": resolve("../../src"),
    },
    write: false,
  });
  let bytes = 0,
    gzip = 0;
  for (const { path, contents } of output.outputFiles) {
    writeFileSync(path, contents);
    if (!path.endsWith(".map")) {
      bytes += contents.length;
      gzip += gzipSync(contents).length;
    }
  }
  return { bytes, gzip };
}

function installedIcons() {
  return {
    name: "installed-icons",
    setup(builder) {
      builder.onLoad(
        { filter: /\/registry\/bases\/radix\/.*\.tsx$/ },
        ({ path }) => {
          const source = readFileSync(path, "utf8");
          if (!source.includes("IconPlaceholder")) return;
          const icons = new Set();
          const body = source
            .replace(/import \{ IconPlaceholder \} from "[^"]+";/g, "")
            .replace(/<IconPlaceholder\s+lucide="(\w+)"/g, (_, name) => {
              icons.add(name);
              return "<Bench" + name;
            })
            .replace(/\s+(tabler|hugeicons|phosphor|remixicon)="\w+"/g, "");
          if (body.includes("IconPlaceholder"))
            throw Error("Unresolved icon in " + path);
          const imports = Array.from(
            icons,
            (name) => name + " as Bench" + name,
          );
          return {
            contents:
              "import {" +
              imports.join(",") +
              '} from "lucide-react";\n' +
              body,
            loader: "tsx",
          };
        },
      );
    },
  };
}
