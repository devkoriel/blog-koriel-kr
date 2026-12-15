import { gzipSync } from "node:zlib";
import type { HTMLElement } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { loadPage, ORIGIN, readDist, readDistBytes } from "./site";

/** The pages the budgets hold on: one of each kind, and two long posts. */
const PAGES = [
  "/",
  "/posts",
  "/tags",
  "/archives",
  "/search",
  "/about",
  "/posts/modern-cpp-lambda-features",
  "/posts/where-vim-came-from",
];

/** Bytes of gzip of the scripts that a page loads with it. */
const JS_BUDGET = 4096;
/** Bytes of gzip of the styles that a page loads with it. */
const CSS_BUDGET = 12288;

/**
 * A script type that the browser runs: none, "module" or a JavaScript MIME
 * type. Any other type, such as JSON-LD, marks a block of data.
 */
const SCRIPT_TYPE =
  /^(?:module|(?:text|application)\/(?:x-)?(?:java|ecma)script)?$/i;

/**
 * A module that a module names in an import or export statement, which loads
 * with it. A dynamic import() waits until the code asks, so it is left out.
 */
const STATIC_IMPORT =
  /(?:^|[\s;}])(?:import|export)\s*(?:[\w$*{},\s]*?\bfrom\s*)?["']([^"']+)["']/g;

/** What a page loads with it: files on this site by path, and code in the page. */
interface Load {
  files: Set<string>;
  inline: string[];
}

/** The path that an address names on this site, or undefined for another site. */
function ownPath(address: string, base: string): string | undefined {
  const url = new URL(address, base);
  return url.origin === ORIGIN ? decodeURIComponent(url.pathname) : undefined;
}

function addImports(code: string, base: string, files: Set<string>): void {
  for (const [, specifier] of code.matchAll(STATIC_IMPORT)) {
    const path = ownPath(specifier, base);
    if (path !== undefined) addModule(path, files);
  }
}

/** Adds a module and, through its import statements, every module it loads. */
function addModule(path: string, files: Set<string>): void {
  if (files.has(path)) return;
  files.add(path);
  addImports(readDist(path.slice(1)), new URL(path, ORIGIN).href, files);
}

function scriptsOf(page: HTMLElement, pagePath: string): Load {
  const base = new URL(pagePath, ORIGIN).href;
  const load: Load = { files: new Set(), inline: [] };

  for (const script of page.querySelectorAll("script")) {
    const type = script.getAttribute("type")?.trim() ?? "";
    if (!SCRIPT_TYPE.test(type)) continue;
    const isModule = type.toLowerCase() === "module";
    const src = script.getAttribute("src");
    if (src === undefined) {
      load.inline.push(script.rawText);
      if (isModule) addImports(script.rawText, base, load.files);
      continue;
    }
    const path = ownPath(src, base);
    if (path === undefined) continue;
    if (isModule) addModule(path, load.files);
    else load.files.add(path);
  }

  for (const link of page.querySelectorAll('link[rel~="modulepreload"]')) {
    const path = ownPath(link.getAttribute("href") ?? "", base);
    if (path !== undefined) addModule(path, load.files);
  }
  return load;
}

function stylesOf(page: HTMLElement, pagePath: string): Load {
  const base = new URL(pagePath, ORIGIN).href;
  const links = page.querySelectorAll(
    'link[rel~="stylesheet"], link[rel~="preload"][as="style"]'
  );
  const paths = links
    .map(link => ownPath(link.getAttribute("href") ?? "", base))
    .filter(path => path !== undefined);
  return {
    files: new Set(paths),
    inline: page.querySelectorAll("style").map(style => style.rawText),
  };
}

/** Bytes of gzip of a load, each file and each piece of code on its own. */
function weight({ files, inline }: Load): number {
  const sizes = [
    ...[...files].map(path => gzipSync(readDistBytes(path.slice(1))).length),
    ...inline.map(code => gzipSync(code).length),
  ];
  return sizes.reduce((sum, size) => sum + size, 0);
}

describe("budgets", () => {
  it("pages stay within the JS and CSS budgets", () => {
    const problems = PAGES.flatMap(path => {
      const page = loadPage(path);
      const scripts = scriptsOf(page, path);
      const styles = stylesOf(page, path);
      const js = weight(scripts);
      const css = weight(styles);
      return [
        // Every page runs the theme script and links the stylesheet, so a
        // page with nothing counted means the counting is broken.
        scripts.files.size + scripts.inline.length === 0 &&
          `${path}: no script counted`,
        styles.files.size === 0 && `${path}: no stylesheet counted`,
        js > JS_BUDGET && `${path}: JS ${js} B of ${JS_BUDGET}`,
        css > CSS_BUDGET && `${path}: CSS ${css} B of ${CSS_BUDGET}`,
      ].filter(problem => problem !== false);
    });

    expect(problems).toEqual([]);
  });

  it("a page's scripts count the modules they import", () => {
    // The search page's own script imports the search code, which therefore
    // loads with the page.
    const { files } = scriptsOf(loadPage("/search"), "/search");
    const searchCode = [...files].filter(path =>
      /^\/_astro\/controller\.[\w-]+\.js$/.test(path)
    );
    expect(searchCode).toHaveLength(1);
  });
});
