import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// Cloudflare Pages bills a Worker when the deploy contains Pages Functions
// or a _worker.js. The site has to stay a static export.
const hits = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const info = statSync(full);
    if (name === "_worker.js" && info.isFile()) hits.push(full);
    if (name === "functions" && info.isDirectory()) hits.push(full);
    else if (info.isDirectory()) walk(full);
  }
}

if (!existsSync("out")) {
  console.error("Missing out/. Run the build first.");
  process.exit(1);
}

walk("out");

for (const extra of ["functions", "_worker.js"]) {
  if (existsSync(extra)) hits.push(extra);
}

// Middleware (Next 15) and proxy (Next 16) need a server. A static export
// cannot run them, so neither file may come back.
for (const dir of [".", "src"]) {
  for (const base of ["middleware", "proxy"]) {
    for (const ext of [".ts", ".tsx", ".js", ".mjs"]) {
      const file = join(dir, `${base}${ext}`);
      if (existsSync(file)) hits.push(file);
    }
  }
}

if (hits.length > 0) {
  console.error("Static hosting cannot include Pages Functions, a worker, middleware or proxy:");
  for (const hit of hits) console.error(`  ${hit}`);
  process.exit(1);
}

const configModule = await import(pathToFileURL(join(process.cwd(), "next.config.ts")).href);
const config = configModule.default ?? configModule;
if (config.output !== "export") {
  console.error('next.config must keep output: "export".');
  process.exit(1);
}

console.log("Static export only: output is export, out/ has no worker, no middleware or proxy.");
