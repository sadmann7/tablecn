import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";

import { grids } from "./build.mjs";
export async function serve() {
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    const grid = url.searchParams.get("grid");
    if (!grids.includes(grid)) {
      res.writeHead(404).end();
      return;
    }
    const css = "dist/" + grid + ".css";
    const style = existsSync(css) ? readFileSync(css, "utf8") : "";
    res.setHeader("content-type", "text/html");
    res.end(`<!doctype html><meta charset=utf-8><style>${style}
 body{margin:0;font:14px Arial}main{width:1000px;height:600px}#portal{position:fixed;left:0;top:0;z-index:9999}</style><main></main><div id="portal"></div>
 <script type=module>${readFileSync("fixture.mjs", "utf8")}</script>
 <script type=module>${readFileSync("dist/" + grid + ".js", "utf8").replaceAll(/<\/script/gi, "<\\/script")}</script>`);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return { server, url: "http://127.0.0.1:" + server.address().port };
}
