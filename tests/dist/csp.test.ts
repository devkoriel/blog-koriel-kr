import { createHash } from "node:crypto";
import type { HTMLElement } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { isRunnableScript, listPages, loadPage } from "./site";

/** A directive's name, lowercased, and its sources in the order written. */
type Policy = Map<string, string[]>;

/**
 * Sources that pages need from the policy. The end-to-end tests stub Giscus
 * and the analytics beacon, which Cloudflare adds only in production, so
 * this list is what holds them.
 */
const REQUIRED_SOURCES: [directive: string, source: string][] = [
  // Pagefind searches its index in WebAssembly.
  ["script-src", "'wasm-unsafe-eval'"],
  // Giscus: its script, the stylesheet it adds, and the frame it opens.
  ["script-src", "https://giscus.app"],
  ["style-src", "https://giscus.app"],
  ["frame-src", "https://giscus.app"],
  // The analytics beacon and where it reports.
  ["script-src", "https://static.cloudflareinsights.com"],
  ["connect-src", "https://cloudflareinsights.com"],
];

interface Page {
  path: string;
  root: HTMLElement;
}

function allPages(): Page[] {
  return listPages().map(({ path }) => ({ path, root: loadPage(path) }));
}

/** The policy elements of a page, which Astro writes into the head. */
function policyMetas(root: HTMLElement): HTMLElement[] {
  return root
    .querySelectorAll("meta[http-equiv]")
    .filter(
      meta =>
        meta.getAttribute("http-equiv")?.toLowerCase() ===
        "content-security-policy"
    );
}

function parsePolicy(text: string): Policy {
  const policy: Policy = new Map();
  for (const part of text.split(";")) {
    const [name, ...sources] = part.trim().split(/\s+/);
    if (name) policy.set(name.toLowerCase(), sources);
  }
  return policy;
}

/** The page's one policy, or undefined when it has none or more than one. */
function policyOf(root: HTMLElement): Policy | undefined {
  const metas = policyMetas(root);
  if (metas.length !== 1) return undefined;
  return parsePolicy(metas[0]?.getAttribute("content") ?? "");
}

/** The sources that decide which script elements may run. */
function scriptElementSources(policy: Policy): string[] {
  return (
    policy.get("script-src-elem") ??
    policy.get("script-src") ??
    policy.get("default-src") ??
    []
  );
}

/** The source that allows a script by its text, as a policy writes it. */
function hashSource(text: string): string {
  return `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;
}

describe("content security policy", () => {
  it("every page carries the CSP meta", () => {
    const pages = allPages();
    expect(pages.length).toBeGreaterThan(100);
    const problems: string[] = [];

    for (const { path, root } of pages) {
      const metas = policyMetas(root);
      if (metas.length !== 1) {
        problems.push(`${path}: ${metas.length} policy elements`);
        continue;
      }
      if (metas[0]?.parentNode !== root.querySelector("head")) {
        problems.push(`${path}: the policy is not in head`);
      }
      const policy = parsePolicy(metas[0]?.getAttribute("content") ?? "");
      for (const [directive, source] of REQUIRED_SOURCES) {
        if (!policy.get(directive)?.includes(source)) {
          problems.push(`${path}: ${directive} lacks ${source}`);
        }
      }
    }

    expect(problems).toEqual([]);
  });

  it("every inline script is allowed by hash", () => {
    const problems: string[] = [];
    let checked = 0;

    for (const { path, root } of allPages()) {
      const policy = policyOf(root);
      if (!policy) {
        problems.push(`${path}: no single policy`);
        continue;
      }
      const allowed = scriptElementSources(policy);
      const inline = root
        .querySelectorAll("script")
        .filter(
          script => isRunnableScript(script) && !script.hasAttribute("src")
        );

      for (const script of inline) {
        checked += 1;
        if (!allowed.includes(hashSource(script.rawText))) {
          const start = script.rawText.trim().slice(0, 40);
          problems.push(`${path}: no hash allows the script "${start}"`);
        }
      }
    }

    // Every page has the theme script at least, so none counted is a fault.
    expect(checked).toBeGreaterThan(100);
    expect(problems).toEqual([]);
  });

  it("no inline event handler attributes", () => {
    const problems: string[] = [];

    for (const { path, root } of allPages()) {
      for (const element of root.querySelectorAll("*")) {
        const handlers = Object.keys(element.attributes).filter(name =>
          /^on/i.test(name)
        );
        for (const name of handlers) {
          problems.push(`${path}: <${element.rawTagName} ${name}>`);
        }
      }
    }

    expect(problems).toEqual([]);
  });
});
