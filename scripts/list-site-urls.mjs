#!/usr/bin/env node
// Prints every URL the built site serves, one per line, plus the sources in
// dist/_redirects. tests/fixtures/legacy-urls.txt was captured with it.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** Files in dist/ that have no stable public URL of their own. */
const NOT_SERVED = [
  /^404\.html$/, // the not-found page
  /^_astro\//, // hashed assets, renamed on every build
  /^pagefind\//, // search index, regenerated on every build
  /^_headers$/, // Cloudflare config, never served
  /^_redirects$/,
];

/**
 * Maps a file path relative to dist/ to the URL path it is served at, or null
 * when the file has no stable URL.
 * @param {string} relativeFile forward-slash path relative to dist/
 * @returns {string | null}
 */
export function servedPath(relativeFile) {
  if (NOT_SERVED.some(pattern => pattern.test(relativeFile))) return null;
  if (relativeFile === "index.html") return "/";
  if (relativeFile.endsWith("/index.html")) {
    return `/${relativeFile.slice(0, -"/index.html".length)}`;
  }
  return `/${relativeFile}`;
}

/**
 * @param {string} dir
 * @param {string} [base]
 * @returns {string[]} forward-slash paths relative to base
 */
function listFiles(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listFiles(full, base);
    return [path.relative(base, full).split(path.sep).join("/")];
  });
}

/**
 * @param {string} redirectsFile
 * @returns {string[]} the source column of every rule, as written
 */
function redirectSources(redirectsFile) {
  if (!existsSync(redirectsFile)) return [];
  return readFileSync(redirectsFile, "utf8")
    .split("\n")
    .map(line => line.trim())
    .filter(line => line !== "" && !line.startsWith("#"))
    .map(line => line.split(/\s+/)[0]);
}

function main() {
  const dist = path.resolve(process.argv[2] ?? "dist");
  if (!existsSync(dist)) {
    console.error(`${dist} does not exist. Run pnpm build first.`);
    process.exitCode = 1;
    return;
  }
  const served = listFiles(dist)
    .map(servedPath)
    .filter(url => url !== null);
  const urls = new Set([
    ...served,
    ...redirectSources(path.join(dist, "_redirects")),
  ]);
  console.log([...urls].sort().join("\n"));
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
