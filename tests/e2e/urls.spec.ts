import { expect, readLegacyUrls, test } from "./fixtures";

const MAX_REDIRECTS = 2;

test("every legacy URL still resolves", async ({ request, baseURL }) => {
  test.setTimeout(180_000);
  const failures: string[] = [];

  for (const url of readLegacyUrls()) {
    let current = url;
    let status = 0;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const response = await request.get(current, { maxRedirects: 0 });
      status = response.status();
      const location = response.headers()["location"];
      if (status < 300 || status >= 400 || !location) break;
      const next = new URL(location, new URL(current, baseURL));
      current = next.pathname + next.search;
    }
    if (status !== 200) failures.push(`${url} -> ${status} at ${current}`);
  }

  expect(failures, failures.join("\n")).toEqual([]);
});
