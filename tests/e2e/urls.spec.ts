import type { APIRequestContext } from "@playwright/test";
import { imageAddresses } from "../dist/site";
import { expect, readLegacyUrls, readRedirectRules, test } from "./fixtures";

const PERMANENT_REDIRECTS = [301, 308];

interface Hop {
  status: number;
  /** Where the response redirects to, as a path on this site. */
  location: string | null;
}

/** One request that does not follow redirects. */
async function fetchOnce(
  request: APIRequestContext,
  path: string
): Promise<Hop> {
  const response = await request.get(path, { maxRedirects: 0 });
  const header = response.headers()["location"];
  if (!header) return { status: response.status(), location: null };
  const target = new URL(header, response.url());
  return {
    status: response.status(),
    location: target.pathname + target.search,
  };
}

/**
 * Cloudflare answers a path it would spell differently (`@` for `%40`) with
 * a 307 to its own spelling. That hop is the platform's, not a rule of ours.
 */
function isRespelling(requested: string, location: string): boolean {
  return decodeURIComponent(requested) === decodeURIComponent(location);
}

test("every legacy URL serves directly or with one 301", async ({
  request,
}) => {
  test.setTimeout(180_000);
  const failures: string[] = [];

  for (const url of readLegacyUrls()) {
    const { status, location } = await fetchOnce(request, url);
    if (status === 200) continue;
    if (
      location === null ||
      !(PERMANENT_REDIRECTS.includes(status) || isRespelling(url, location))
    ) {
      failures.push(`${url} -> ${status} ${location ?? ""}`);
      continue;
    }
    const landed = await fetchOnce(request, location);
    if (landed.status !== 200) {
      failures.push(`${url} -> ${status} ${location} -> ${landed.status}`);
    }
  }

  expect(failures, failures.join("\n")).toEqual([]);
});

test("redirect sources also match without a trailing slash", async ({
  request,
}) => {
  const slashed = readRedirectRules().filter(rule => rule.source.endsWith("/"));
  const failures: string[] = [];

  for (const { source, target } of slashed) {
    const bare = source.slice(0, -1);
    const { status, location } = await fetchOnce(request, bare);
    if (status !== 301 || location !== target) {
      failures.push(
        `${bare} -> ${status} ${location ?? "(no location)"}, want 301 ${target}`
      );
    }
  }

  expect(slashed.length).toBeGreaterThan(0);
  expect(failures, failures.join("\n")).toEqual([]);
});

// Sitemaps and canonicals published before the redesign ended in a slash.
test("page URLs published with a trailing slash still reach the page", async ({
  request,
}) => {
  test.setTimeout(180_000);
  const pages = readLegacyUrls().filter(
    url => url !== "/" && !url.endsWith("/") && !/\.[a-z0-9]+$/i.test(url)
  );
  const failures: string[] = [];

  for (const url of pages) {
    const first = await fetchOnce(request, `${url}/`);
    const landed = first.location
      ? await fetchOnce(request, first.location)
      : first;
    if (landed.status !== 200) {
      failures.push(
        `${url}/ -> ${first.status} ${first.location ?? ""} -> ${landed.status}`
      );
    }
  }

  expect(pages.length).toBeGreaterThan(0);
  expect(failures, failures.join("\n")).toEqual([]);
});

// A page that names an image by another spelling than Cloudflare's costs the
// reader a round trip, to the redirect, before the image.
test("every image a page names is served at that address", async ({
  request,
}) => {
  test.setTimeout(180_000);
  const addresses = imageAddresses();
  const failures: string[] = [];

  for (const address of addresses) {
    const { status, location } = await fetchOnce(request, address);
    if (status !== 200) {
      failures.push(`${address} -> ${status} ${location ?? ""}`);
    }
  }

  expect(addresses.length).toBeGreaterThan(0);
  expect(failures, failures.join("\n")).toEqual([]);
});

// Old tag slugs, and tags that were folded into another, by the tag that
// answers for them now.
const MOVED_TAGS: Record<string, string> = {
  "c-11": "cpp11",
  "modern-c": "cpp11",
  golang: "go",
  "synology-nas": "synology",
  nas: "synology",
  telegrambot: "telegram",
  lambda: "aws-lambda",
  "api-gateway": "aws-api-gateway",
};

test("merged tag URLs redirect once to the surviving tag", async ({
  request,
}) => {
  const failures: string[] = [];

  for (const [from, to] of Object.entries(MOVED_TAGS)) {
    const hops = [
      [`/tags/${from}`, `/tags/${to}`],
      [`/tags/${from}/`, `/tags/${to}`],
      // A later page of the old tag follows it to the same page number.
      [`/tags/${from}/2`, `/tags/${to}/2`],
    ];
    for (const [url, target] of hops) {
      const { status, location } = await fetchOnce(request, url);
      if (status !== 301 || location !== target) {
        failures.push(
          `${url} -> ${status} ${location ?? "(no location)"}, want 301 ${target}`
        );
      }
    }

    const landed = await fetchOnce(request, `/tags/${to}`);
    if (landed.status !== 200) {
      failures.push(`/tags/${to} -> ${landed.status}, want 200`);
    }
  }

  expect(failures, failures.join("\n")).toEqual([]);
});
