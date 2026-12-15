import { describe, expect, it } from "vitest";
import { backslashEscapesIn, danglingFragments, proseOf } from "../html";
import { listPages, loadPage } from "./site";

const pages = listPages().map(page => ({
  path: page.path,
  root: loadPage(page.path),
}));

// The two sites that posts still link over http. The first has no https.
// The second turns automated checks away, so its https stays unconfirmed.
const HTTP_ONLY_HOSTS = new Set(["www.ceri.memphis.edu", "www.groklaw.net"]);

const SHELL_LANGUAGES = new Set(["bash", "sh", "shell", "shellscript", "zsh"]);
// The single and double quotes that an editor curls.
const TYPOGRAPHIC_QUOTE = /[\u2018\u2019\u201C\u201D]/;

describe("rendered content", () => {
  it("in-page anchors resolve on every page", () => {
    const dangling = pages.flatMap(({ path, root }) =>
      danglingFragments(root).map(href => `${path} ${href}`)
    );

    expect(pages.length).toBeGreaterThan(0);
    expect(dangling).toEqual([]);
  });

  it("links use https, except to the sites known not to offer it", () => {
    const insecure = pages.flatMap(({ path, root }) =>
      root
        .querySelectorAll("a[href]")
        .map(anchor => anchor.getAttribute("href") ?? "")
        .filter(
          href =>
            /^http:/i.test(href) && !HTTP_ONLY_HOSTS.has(new URL(href).host)
        )
        .map(href => `${path} ${href}`)
    );

    expect(insecure).toEqual([]);
  });

  // Ghost escaped Markdown that it then exported as plain text, so a reader
  // would see "1\." or "\_" where the post means "1." or "_".
  it("no backslash escapes show in rendered text", () => {
    const shown = pages.flatMap(({ path, root }) =>
      proseOf(root).flatMap(text =>
        backslashEscapesIn(text).map(
          escape => `${path} ${escape} in ${JSON.stringify(text.trim())}`
        )
      )
    );

    expect(shown).toEqual([]);
  });

  // A curled quote breaks the command for whoever pastes it.
  it("no shell command carries a typographic quote", () => {
    const curled = pages.flatMap(({ path, root }) =>
      root
        .querySelectorAll("pre[data-language]")
        .filter(pre =>
          SHELL_LANGUAGES.has(pre.getAttribute("data-language") ?? "")
        )
        .flatMap(pre => pre.text.split("\n"))
        .filter(
          line =>
            !line.trimStart().startsWith("#") && TYPOGRAPHIC_QUOTE.test(line)
        )
        .map(line => `${path} ${line.trim()}`)
    );

    expect(curled).toEqual([]);
  });
});
