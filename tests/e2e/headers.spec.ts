import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./fixtures";

/** The headers that every page carries, as public/_headers writes them. */
const SECURITY_HEADERS: Record<string, string> = {
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy":
    "accelerometer=(), camera=(), geolocation=(), gyroscope=(), microphone=(), payment=(), usb=()",
};

/** A list page and a post. */
const HTML_PAGES = ["/", "/posts/modern-cpp-lambda-features"];

/** Files whose names change with their content. */
const IMMUTABLE = "public, max-age=31536000, immutable";
/** Files the build writes again whenever a post is published. */
const HOURLY = "public, max-age=3600";
/** Images, whose names stay when they are replaced. */
const DAILY = "public, max-age=86400";

const GENERATED = [
  "/sitemap-index.xml",
  "/sitemap-0.xml",
  "/llms.txt",
  "/ai.txt",
  "/robots.txt",
];
const PLAIN_TEXT = ["/llms.txt", "/ai.txt", "/robots.txt"];

/** The headers of a response that must succeed. */
async function headersOf(
  request: APIRequestContext,
  path: string
): Promise<Record<string, string>> {
  const response = await request.get(path);
  expect(response.status(), path).toBe(200);
  return response.headers();
}

/** The first address that `pattern` captures in the page at `path`. */
async function addressIn(
  request: APIRequestContext,
  path: string,
  pattern: RegExp
): Promise<string> {
  const html = await (await request.get(path)).text();
  const address = pattern.exec(html)?.[1];
  if (!address) throw new Error(`${path} names no address like ${pattern}`);
  return address;
}

test("HTML carries the security headers", async ({ request }) => {
  for (const path of HTML_PAGES) {
    const headers = await headersOf(request, path);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(headers[name], `${path} ${name}`).toBe(value);
    }
    expect(headers["content-security-policy"], path).toContain(
      "frame-ancestors 'none'"
    );
  }
});

test("the browser knows every feature the permissions policy names", async ({
  page,
}) => {
  // A feature the browser does not know does nothing, and Chrome warns
  // about it on every page.
  const warnings: string[] = [];
  page.on("console", message => {
    if (message.text().includes("Permissions-Policy")) {
      warnings.push(message.text());
    }
  });
  await page.goto("/");
  expect(warnings).toEqual([]);
});

test("hashed assets are immutable", async ({ request }) => {
  const sheet = await addressIn(request, "/", /href="(\/_astro\/[^"]+\.css)"/);
  const headers = await headersOf(request, sheet);
  expect(headers["cache-control"], sheet).toBe(IMMUTABLE);
});

test("the feed has short caching", async ({ request }) => {
  const headers = await headersOf(request, "/rss.xml");
  expect(headers["cache-control"]).toBe(HOURLY);
});

test("other generated files and images keep their caching and types", async ({
  request,
}) => {
  for (const path of GENERATED) {
    const headers = await headersOf(request, path);
    expect(headers["cache-control"], path).toBe(HOURLY);
    if (PLAIN_TEXT.includes(path)) {
      expect(headers["content-type"], path).toBe("text/plain; charset=utf-8");
    }
  }

  const image = await addressIn(
    request,
    "/posts/synology-nas-teslamate-guide",
    /src="(\/images\/[^"]+)"/
  );
  const headers = await headersOf(request, image);
  expect(headers["cache-control"], image).toBe(DAILY);
});
