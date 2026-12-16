import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test as base, expect } from "@playwright/test";
import { parseRedirectRules, type RedirectRule } from "../redirects";

/** Third-party hosts the site talks to. Tests never reach them. */
const THIRD_PARTY =
  /^https:\/\/(giscus\.app|static\.cloudflareinsights\.com|cloudflareinsights\.com)\//;

/**
 * Errors the stubs cause on the live site. There the zone adds Cloudflare's
 * beacon with an integrity hash, which the empty stub cannot match: Chrome
 * blocks the stub and logs the mismatch, so the beacon never runs.
 */
const STUB_ERRORS = [
  /^console: Failed to find a valid digest in the 'integrity' attribute for resource 'https:\/\/static\.cloudflareinsights\.com\//,
];

const STUB_CONTENT_TYPES: Record<string, string> = {
  document: "text/html",
  script: "text/javascript",
  stylesheet: "text/css",
};

interface Options {
  /**
   * Problems a test expects, matched against the recorded message. A console
   * message ends with the address it came from, since Chrome names a failed
   * request by its status alone.
   */
  allowConsoleErrors: RegExp[];
}

/**
 * `page` fails its test when the page logs a console error, throws, or
 * violates the Content Security Policy.
 */
export const test = base.extend<Options>({
  allowConsoleErrors: [[], { option: true }],

  page: async ({ page, allowConsoleErrors }, use) => {
    const problems: string[] = [];

    await page.route(THIRD_PARTY, route =>
      route.fulfill({
        status: 200,
        contentType:
          STUB_CONTENT_TYPES[route.request().resourceType()] ?? "text/plain",
        body: "",
      })
    );
    page.on("console", message => {
      if (message.type() === "error") {
        const { url } = message.location();
        problems.push(`console: ${message.text()}${url ? ` (${url})` : ""}`);
      }
    });
    page.on("pageerror", error => problems.push(`pageerror: ${error.message}`));
    await page.exposeFunction("__reportCspViolation", (detail: string) => {
      problems.push(`csp: ${detail}`);
    });
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", event => {
        const report = (
          window as unknown as {
            __reportCspViolation: (detail: string) => void;
          }
        ).__reportCspViolation;
        report(
          `${event.effectiveDirective} blocked ${event.blockedURI || "inline"}`
        );
      });
    });

    await use(page);

    const expected = [...STUB_ERRORS, ...allowConsoleErrors];
    const unexpected = problems.filter(
      problem => !expected.some(pattern => pattern.test(problem))
    );
    expect(
      unexpected,
      "console errors, page errors and CSP violations"
    ).toEqual([]);
  },
});

export { expect };

/** Every URL the site served before the redesign, one path per line. */
export function readLegacyUrls(): string[] {
  const file = fileURLToPath(
    new URL("../fixtures/legacy-urls.txt", import.meta.url)
  );
  return readFileSync(file, "utf8")
    .split("\n")
    .map(line => line.trim())
    .filter(line => line !== "");
}

/** The rules in `public/_redirects`, in file order. */
export function readRedirectRules(): RedirectRule[] {
  const file = fileURLToPath(
    new URL("../../public/_redirects", import.meta.url)
  );
  return parseRedirectRules(readFileSync(file, "utf8"));
}
