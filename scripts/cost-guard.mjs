import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// Fail the pull request if a visit would leave the static files and run on a
// server: middleware or proxy, a route rendered on demand, an Edge OG image,
// or Next.js image optimisation.
const root = process.cwd();
const errors = [];

const skipDirs = new Set([
  ".git",
  ".next",
  "node_modules",
  "out",
  "coverage",
  "playwright-report",
  "test-results",
  "blob-report",
]);

const codeExt = /\.(?:[cm]?[jt]sx?)$/;
const ogRoute = /(?:^|\/)(?:opengraph-image|twitter-image)\.(?:[cm]?[jt]sx?)$/;
const middlewareOrProxy = /^(?:middleware|proxy)\.(?:[cm]?[jt]sx?)$/;

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue;
    const full = join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}

const files = walk(root);

for (const file of files) {
  const rel = relative(root, file).replaceAll("\\", "/");
  const base = rel.split("/").pop();
  if (middlewareOrProxy.test(base) && (rel === base || rel === `src/${base}`)) {
    errors.push(`${rel} runs on every visit. Remove it.`);
  }
  if (ogRoute.test(rel)) {
    errors.push(`${rel} is an Edge OG route. Keep a static image instead.`);
  }
}

for (const file of files) {
  const rel = relative(root, file).replaceAll("\\", "/");
  if (!codeExt.test(rel)) continue;
  if (rel === "scripts/cost-guard.mjs") continue;
  const text = readFileSync(file, "utf8");
  if (/\bforce-dynamic\b/.test(text)) {
    errors.push(`${rel} sets force-dynamic. Pages must stay static.`);
  }
  if (/\bImageResponse\b/.test(text) || /from\s+["']next\/og["']/.test(text)) {
    errors.push(`${rel} builds an OG image on the server. Keep a static image instead.`);
  }
}

const configNames = ["next.config.ts", "next.config.js", "next.config.mjs"];
const configFile = configNames.find((name) => existsSync(join(root, name)));
if (!configFile) {
  errors.push("Missing next.config. Image optimisation must stay off.");
} else {
  const config = readFileSync(join(root, configFile), "utf8");
  const uncommented = config
    .split("\n")
    .map((line) => line.split("//")[0])
    .join("\n");
  if (!/unoptimized\s*:\s*true/.test(uncommented)) {
    errors.push(`${configFile} must set images.unoptimized to true.`);
  }
  if (/unoptimized\s*:\s*false/.test(uncommented)) {
    errors.push(`${configFile} turns image optimisation back on.`);
  }
}

if (errors.length > 0) {
  console.error("Cost guard failed:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(
  "Cost guard passed. No middleware or proxy, no force-dynamic SSR, no Edge OG routes, image optimisation stays off.",
);
