import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import type { HTMLElement } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { existsInDist, listPages, loadPage, readDist } from "./site";

const THEME_INIT = fileURLToPath(
  new URL("../../src/scripts/theme-init.js", import.meta.url)
);
const ASTRO_ASSETS = fileURLToPath(
  new URL("../../dist/_astro/", import.meta.url)
);

const SOURCE_URL = "https://github.com/devkoriel/blog-koriel-kr";

/** What the client router leaves in a page: its tags and its attributes. */
const ROUTER_MARKUP = [
  'meta[name^="astro-view-transitions"]',
  'script[src*="ClientRouter"]',
  "[data-astro-rerun]",
  "[data-astro-transition-scope]",
  "[data-astro-transition-persist]",
].join(", ");

/** Events that only the client router fires. */
const ROUTER_EVENT =
  /astro:(page-load|after-swap|before-swap|[a-z]+-preparation)/;

const FOCUSABLE =
  "a[href], button, input, select, textarea, summary, [tabindex]";

const parsed = new Map<string, HTMLElement>();

function pageAt(path: string): HTMLElement {
  const known = parsed.get(path);
  if (known) return known;
  const root = loadPage(path);
  parsed.set(path, root);
  return root;
}

function allPages(): { path: string; root: HTMLElement }[] {
  return listPages().map(({ path }) => ({ path, root: pageAt(path) }));
}

/** The single element that matches, or a failure that names the page. */
function only(root: HTMLElement, selector: string, path: string): HTMLElement {
  const found = root.querySelectorAll(selector);
  expect(found, `${selector} on ${path}`).toHaveLength(1);
  return found[0];
}

const textOf = (element: HTMLElement): string =>
  element.textContent.replace(/\s+/g, " ").trim();

describe("layout shell", () => {
  it("no page ships ClientRouter or data-astro-rerun", () => {
    const leftovers: string[] = [];

    for (const { path, root } of allPages()) {
      for (const element of root.querySelectorAll(ROUTER_MARKUP)) {
        leftovers.push(`${path}: ${element.outerHTML.slice(0, 80)}`);
      }
      for (const script of root.querySelectorAll("script")) {
        const event = ROUTER_EVENT.exec(script.innerHTML);
        if (event) leftovers.push(`${path}: a script waits for ${event[0]}`);
      }
    }
    for (const file of readdirSync(ASTRO_ASSETS)) {
      if (!file.endsWith(".js")) continue;
      const event = ROUTER_EVENT.exec(readDist(`_astro/${file}`));
      if (event) leftovers.push(`_astro/${file}: waits for ${event[0]}`);
    }

    expect(leftovers).toEqual([]);
  });

  it("the theme script is the first script in head", () => {
    const misplaced: string[] = [];

    for (const { path, root } of allPages()) {
      const [charset, script] = only(root, "head", path).children;
      const firstScript = root.querySelector("head script");
      const inPlace =
        charset?.tagName === "META" &&
        charset.hasAttribute("charset") &&
        script?.tagName === "SCRIPT" &&
        script === firstScript &&
        !script.hasAttribute("src") &&
        !script.hasAttribute("type");
      if (!inPlace) misplaced.push(path);
    }
    expect(misplaced, "pages whose head does not start with it").toEqual([]);

    // Every page carries the file as it is written, so one hash covers them.
    const source = readFileSync(THEME_INIT, "utf8");
    const changed = allPages()
      .filter(
        ({ root }) => root.querySelector("head script")?.innerHTML !== source
      )
      .map(({ path }) => path);
    expect(changed, "pages whose script differs from the file").toEqual([]);
  });

  it("every page has a skip link to #main", () => {
    const pages = allPages();
    expect(pages.length).toBeGreaterThan(100);

    for (const { path, root } of pages) {
      const body = only(root, "body", path);
      const firstStop = body.querySelector(FOCUSABLE);
      expect(firstStop?.getAttribute("href"), `first stop on ${path}`).toBe(
        "#main"
      );
      expect(textOf(firstStop!), path).toBe("Skip to content");
      // The page may be Korean. The link's words are English.
      expect(firstStop!.getAttribute("lang"), path).toBe("en");

      expect(only(root, "main", path).id, path).toBe("main");
      expect(
        body.children
          .map(child => child.tagName)
          .filter(tag => ["HEADER", "MAIN", "FOOTER"].includes(tag)),
        `landmarks of ${path}`
      ).toEqual(["HEADER", "MAIN", "FOOTER"]);
    }
  });

  it("the header has the wordmark, the main nav, search and the theme toggle", () => {
    const header = only(
      pageAt("/posts/where-vim-came-from"),
      "body > header",
      "the post"
    );
    expect(header.getAttribute("lang")).toBe("en");

    const home = only(header, 'a[href="/"]', "the header");
    expect(textOf(home)).toBe("devkoriel");

    const nav = only(header, 'nav[aria-label="Main"]', "the header");
    expect(
      nav
        .querySelectorAll("a")
        .map(link => [textOf(link), link.getAttribute("href")])
    ).toEqual([
      ["Posts", "/posts"],
      ["Tags", "/tags"],
      ["Archive", "/archives"],
      ["About", "/about"],
    ]);

    const search = only(header, "a[data-search-open]", "the header");
    expect(search.getAttribute("href")).toBe("/search");
    expect(textOf(search)).toBe("Search Ctrl K");
    expect(
      textOf(only(search, "kbd[data-search-kbd]", "the search link"))
    ).toBe("Ctrl K");

    const toggle = only(header, "button#theme-toggle", "the header");
    expect(toggle.getAttribute("type")).toBe("button");
    expect(toggle.getAttribute("aria-label")).toBe("Dark theme");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(toggle.querySelectorAll("svg")).toHaveLength(2);
  });

  it.each([
    ["/posts/where-vim-came-from", "Posts"],
    ["/posts", "Posts"],
    ["/posts/2", "Posts"],
    ["/tags", "Tags"],
    ["/tags/development", "Tags"],
    ["/tags/development/2", "Tags"],
    ["/archives", "Archive"],
    ["/about", "About"],
    ["/", null],
    ["/search", null],
    ["/404", null],
  ])("header marks the current section: %s is under %s", (path, section) => {
    const nav = only(
      pageAt(path),
      'body > header nav[aria-label="Main"]',
      path
    );
    const current = nav.querySelectorAll("[aria-current]");

    expect(current.map(textOf)).toEqual(section === null ? [] : [section]);
    for (const link of current) {
      expect(link.getAttribute("aria-current")).toBe("page");
    }
  });

  it("the footer names the author and links to the feed and the source", () => {
    const footer = only(
      pageAt("/posts/where-vim-came-from"),
      "body > footer",
      "the post"
    );
    expect(footer.getAttribute("lang")).toBe("en");
    expect(textOf(footer)).toMatch(/© 20\d\d Jinsoo Heo/);
    expect(
      footer
        .querySelectorAll("a")
        .map(link => [textOf(link), link.getAttribute("href")])
    ).toEqual([
      ["RSS", "/rss.xml"],
      ["Source", SOURCE_URL],
    ]);
  });

  // aria-controls and aria-activedescendant point at an id, and the search
  // page holds a search box of its own beside the dialog's.
  it("no page repeats an id", () => {
    const repeated = allPages().flatMap(({ path, root }) => {
      const ids = root.querySelectorAll("[id]").map(element => element.id);
      const twice = ids.filter((id, index) => ids.indexOf(id) !== index);
      return [...new Set(twice)].map(id => `${path}: #${id}`);
    });

    expect(repeated).toEqual([]);
  });
});

/** What every page carries to open the search, in bytes of gzip. */
const SEARCH_LOADER_BUDGET = 1024;
/** The file of search code that the loader imports when it is first asked. */
const SEARCH_CODE_ADDRESS = /["'`](\/_astro\/controller\.[\w-]+\.js)["'`]/;

describe("search dialog", () => {
  it("every page has one, closed, after the footer", () => {
    const problems: string[] = [];

    for (const { path, root } of allPages()) {
      const dialogs = root.querySelectorAll("dialog");
      if (dialogs.length !== 1 || dialogs[0].id !== "search-dialog") {
        const found = dialogs.map(dialog => `#${dialog.id}`).join(", ");
        problems.push(`${path}: ${found || "no dialog"}`);
        continue;
      }
      const [dialog] = dialogs;
      const parent = dialog.parentNode?.tagName;
      if (parent !== "BODY") problems.push(`${path}: inside ${parent}`);
      if (dialog.hasAttribute("open")) problems.push(`${path}: open`);
    }

    expect(problems).toEqual([]);
  });

  it("has a named combobox that controls a named listbox, a status and a Close button", () => {
    const dialog = only(pageAt("/"), "dialog#search-dialog", "/");
    expect(dialog.getAttribute("aria-label")).toBe("Search");
    expect(dialog.getAttribute("lang")).toBe("en");

    const input = only(dialog, 'input[type="search"]', "the dialog");
    const list = only(dialog, 'ul[role="listbox"]', "the dialog");
    expect(input.getAttribute("role")).toBe("combobox");
    expect(input.getAttribute("aria-label")).toBe("Search posts");
    expect(input.getAttribute("aria-expanded")).toBe("false");
    expect(input.getAttribute("aria-autocomplete")).toBe("list");
    expect(list.id).not.toBe("");
    expect(input.getAttribute("aria-controls")).toBe(list.id);
    expect(list.getAttribute("aria-label")).toBe("Results");
    expect(textOf(only(dialog, '[role="status"]', "the dialog"))).toBe(
      "Type to search."
    );
    // A form with method="dialog" closes it without a script of its own.
    expect(
      textOf(only(dialog, 'form[method="dialog"] button', "the dialog"))
    ).toBe("Close");
  });

  it("every page opens it with one small script in the page, and loads the search only when asked", () => {
    const problems: string[] = [];
    const loaders = new Set<string>();

    for (const { path, root } of allPages()) {
      // The search page runs the search at once, so it loads all of it.
      if (path === "/search") continue;
      const files = root.querySelectorAll('script[src^="/_astro/"]').length;
      const inPage = root
        .querySelectorAll("script:not([src])")
        .map(script => script.rawText.trim())
        .filter(code => code.includes("search-dialog"));
      if (files === 0 && inPage.length === 1) loaders.add(inPage[0]);
      else problems.push(`${path}: ${files} files, ${inPage.length} loaders`);
    }

    expect(problems).toEqual([]);
    expect([...loaders]).toHaveLength(1);
    const [code] = loaders;
    expect(gzipSync(code).length).toBeLessThan(SEARCH_LOADER_BUDGET);
    // The code that talks to Pagefind sits in a file of its own, which the
    // loader names by its address from the root.
    expect(code).not.toContain("pagefind");
    const address = SEARCH_CODE_ADDRESS.exec(code)?.[1] ?? "no address";
    expect(existsInDist(address), address).toBe(true);
  });
});
