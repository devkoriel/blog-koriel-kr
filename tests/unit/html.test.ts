import { parse, type HTMLElement } from "node-html-parser";
import { describe, expect, it } from "vitest";
import {
  backslashEscapesIn,
  danglingFragments,
  elementsIn,
  proseOf,
  tagOf,
} from "../html";

/** Parses the way the tests of the build do. */
function html(source: string): HTMLElement {
  return parse(source, { blockTextElements: { script: true, style: true } });
}

describe("elementsIn", () => {
  it("lists the elements directly inside another, in order", () => {
    const [list] = elementsIn(html("<ul><li>a</li><li>b <b>c</b></li></ul>"));

    expect(elementsIn(list).map(item => item.text)).toEqual(["a", "b c"]);
  });

  it("leaves out text, comments and the elements further in", () => {
    const [box] = elementsIn(
      html("<div> one <p>two <em>three</em></p><!-- four --> five</div>")
    );

    expect(elementsIn(box).map(tagOf)).toEqual(["p"]);
  });
});

describe("tagOf", () => {
  it("names an element in lower case", () => {
    const [heading] = elementsIn(html("<H2>Title</H2>"));

    expect(tagOf(heading)).toBe("h2");
  });

  it("has no name for the root of a parsed page, or for nothing", () => {
    expect(tagOf(html("<p>One</p>"))).toBeUndefined();
    expect(tagOf(undefined)).toBeUndefined();
    expect(tagOf(null)).toBeUndefined();
  });
});

describe("proseOf", () => {
  it("returns the text of an element and of the elements inside it", () => {
    expect(proseOf(html("<p>One <em>two</em> three</p>"))).toEqual([
      "One ",
      "two",
      " three",
    ]);
  });

  it.each(["pre", "code", "script", "style"])(
    "leaves out the text of <%s>",
    tag => {
      const root = html(`<div>seen<${tag}>hidden</${tag}></div>`);

      expect(proseOf(root)).toEqual(["seen"]);
    }
  );

  it("leaves out the lines of a highlighted code block", () => {
    const root = html(
      '<pre><code><span class="line">a\\_b</span></code></pre><p>after</p>'
    );

    expect(proseOf(root)).toEqual(["after"]);
  });

  it("decodes character references", () => {
    expect(proseOf(html("<p>a &amp; b &#92;_</p>"))).toEqual(["a & b \\_"]);
  });
});

describe("backslashEscapesIn", () => {
  it.each([
    ["1\\. first", ["\\."]],
    ["snake\\_case and \\*", ["\\_", "\\*"]],
    ["\\[1\\]", ["\\[", "\\]"]],
  ])("finds the escapes in %j", (text, escapes) => {
    expect(backslashEscapesIn(text)).toEqual(escapes);
  });

  it("finds nothing in text without a backslash", () => {
    expect(backslashEscapesIn("snake_case, 1. first [1]")).toEqual([]);
  });

  it("takes a backslash before a letter or a digit for part of the text", () => {
    expect(backslashEscapesIn("C:\\Users\\me, \\n and \\0")).toEqual([]);
  });
});

describe("danglingFragments", () => {
  it("accepts a fragment that an id answers", () => {
    const page = html('<a href="#notes">Notes</a><h2 id="notes">Notes</h2>');

    expect(danglingFragments(page)).toEqual([]);
  });

  it("accepts a fragment that a named anchor answers", () => {
    const page = html('<a href="#notes">Notes</a><a name="notes"></a>');

    expect(danglingFragments(page)).toEqual([]);
  });

  it("reports each fragment that nothing answers", () => {
    const page = html(
      '<a href="#fn1">1</a><a href="#fn2">2</a><li id="fn2">Two</li><a href="#fnref1">back</a>'
    );

    expect(danglingFragments(page)).toEqual(["#fn1", "#fnref1"]);
  });

  it("matches a percent-encoded fragment against the id it encodes", () => {
    const page = html(
      '<a href="#%ED%95%9C%EA%B8%80">한글</a><h2 id="한글"></h2>'
    );

    expect(danglingFragments(page)).toEqual([]);
  });

  it("reports a fragment that only looks percent-encoded", () => {
    expect(danglingFragments(html('<a href="#100%">x</a>'))).toEqual(["#100%"]);
  });

  it.each(["#", "#top", "#TOP"])("accepts %s as the top of the page", href => {
    expect(danglingFragments(html(`<a href="${href}">Up</a>`))).toEqual([]);
  });

  it("is exact about the case of an id", () => {
    const page = html('<a href="#Intro">Intro</a><h2 id="intro">Intro</h2>');

    expect(danglingFragments(page)).toEqual(["#Intro"]);
  });

  it("leaves links to other pages alone", () => {
    const page = html(
      '<a href="/posts/a#part">A</a><a href="https://a.example/#x">B</a>'
    );

    expect(danglingFragments(page)).toEqual([]);
  });
});
