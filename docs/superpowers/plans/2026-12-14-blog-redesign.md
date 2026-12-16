# blog.koriel.kr redesign 2026 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the "quiet technical editorial" redesign and the `AUDIT.md` maintenance sweep on branch `redesign-2026`, with every existing URL still working and Lighthouse at 100.

**Architecture:** The site is static Astro 7 output served by Cloudflare Workers static assets. Pure logic (URLs, tags, dates, ordering, reading time, feed HTML, search URLs, social cards) lives in small TypeScript modules with Vitest unit tests. Vitest "dist" tests read the built `dist/`. Playwright runs against `wrangler dev`, which applies `_headers`, `_redirects` and `html_handling` the way production does, so redirects, headers, CSP, keyboard flows and axe checks are tested over real HTTP.

**Tech Stack:** Astro 7.5 with `@astrojs/markdown-remark` 7.4 (unified processor), Tailwind CSS 4.3, Shiki 4 dual themes, Pagefind 1.6 JS API, satori 0.65 with resvg, Vitest 5, Playwright 1.66 with axe-core, wrangler 4.173, pnpm 10.30.1, Node 24.

**Spec:** `docs/superpowers/specs/2026-12-14-blog-redesign-design.md`. File and line references for findings are in `AUDIT.md` (see its 2026-12-14 correction note). Read both before starting.

## Global Constraints

- Branch `redesign-2026`, small conventional commits (`feat`, `fix`, `chore`, `refactor`, `docs`, `test`, `style`, `ci`, `security`). Never push, deploy, open or merge a PR, or change Cloudflare settings without Jinsoo's explicit yes. Never bypass hooks.
- Run pnpm as `ASDF_NODEJS_VERSION=25.6.1 pnpm ...` (on this Mac pnpm exists only under that asdf Node). Written as plain `pnpm` below.
- No `rm -rf` (blocked). Tracked files: `git rm`. Untracked trees: `find <dir> -delete`.
- Every URL in `tests/fixtures/legacy-urls.txt` answers 200, or one 301 to a 200. Retiring a URL needs Jinsoo's approval and its line removed in the same commit.
- Emitted URLs are slashless. Only the root keeps its slash (`https://blog.koriel.kr/`).
- Toolchain: Astro 7, Tailwind CSS 4, pnpm 10.30.1 (`packageManager`), Node 24 (`.node-version`), TypeScript 6 (7 is held because `@astrojs/check` 0.9.12 accepts `^5 || ^6`).
- Color tokens, light / dark:

  | Token | Light | Dark |
  | --- | --- | --- |
  | bg | `#fbfbfa` | `#0c0e13` |
  | surface | `#f3f3f1` | `#13161d` |
  | line | `#e1e1dc` | `#262b35` |
  | ink | `#1f2328` | `#e6edf3` |
  | ink-2 | `#424a53` | `#c3ccd6` |
  | muted | `#59636e` | `#9ba5b1` |
  | accent | `#0550ae` | `#79c0ff` |
  | green | `#116329` | `#56d364` |
  | yellow | `#7d4e00` | `#e3b341` |
  | red | `#a40e26` | `#ff7b72` |

  Accent is only for links, the focus ring, the progress bar, the active TOC item and the current nav item.
- Fonts:
  - Geist Variable for Latin and UI, Geist Mono Variable for code and metadata. Both stay self-hosted through fontsource, and the existing Geist Latin preload stays.
  - Then the system stack `"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif`. No Hangul web font.
- Type scale:

  | Role | Size |
  | --- | --- |
  | display | `clamp(2.25rem, 1.6rem + 2.6vw, 3.5rem)` |
  | post title | `clamp(2rem, 1.5rem + 2vw, 3rem)` |
  | h2 | 1.5rem |
  | h3 | 1.2rem |
  | body | 1.0625rem |
  | small | 0.875rem |
  | mono metadata | 0.8125rem |
  | code | 0.875rem |

  - Titles use weight 650 with tight tracking. The article column is 68ch.
  - Line height is 1.75 on `:lang(ko)` and 1.65 on `:lang(en)`.
  - Prose, titles and descriptions get `word-break: keep-all` and `overflow-wrap: anywhere`.
  - Headings get `text-wrap: balance`, paragraphs `text-wrap: pretty`.
- Spacing uses a 4 px unit. Hairlines are 1 px in `line`, and the radius is 6 px. No shadows except the search dialog. The dot grid appears only behind the home intro and on social cards.
- Motion:
  - `@view-transition { navigation: auto; }` and smooth scrolling exist only inside `@media (prefers-reduced-motion: no-preference)`.
  - The root cross-fade lasts 150 to 200 ms.
  - The post title morphs through `view-transition-name: post-<id>`. The `post-` prefix keeps ids such as `10-years-as-a-developer-part-1` valid idents.
  - No `ClientRouter`, no `transition:*` directives.
- Budgets:
  - JS: at most 4096 bytes gzip per page, excluding the on-demand search chunk and Giscus.
  - CSS: at most 12288 bytes gzip per page.
- Accessibility:
  - WCAG 2.2 AA in both themes, a visible focus ring, full keyboard access, reduced motion respected.
  - English UI strings on a Korean page sit in an element with `lang="en"`.
  - No layout shift: nothing that JS fills in may change the size of an element that is already in the layout.
- UI copy is plain English in the author's voice: no em or en dashes, no emojis, no exclamation marks.
- Pagination stays at 6 per page (`SITE.postPerPage`). Pagefind keeps `--force-language en` and one index.
- Giscus stays, with these values unchanged:
  - repo `devkoriel/blog-koriel-kr`, repo-id `R_kgDORVH_1w`
  - category `General`, category-id `DIC_kwDORVH_184C247J`
  - mapping `pathname`
- Every list sorts by `pubDatetime`, newest first. "Updated" shows only when `modDatetime - pubDatetime >= 1 day`.
- Components use token colors only (no `dark:` variants), so the no-JS `prefers-color-scheme` fallback works. No `console.log` in `src`.
- Posts are flat files in `src/data/blog`, so `/posts/<id>` is the post URL. Today's `getPath` slugified only sub-directory names, so ids such as `cpp11-smart-pointer` keep their URL.

## Review Focus

1. Korean IME composition in the search input. Enter or arrow keys pressed while `event.isComposing` must not open a result or move the selection. Test: Task 15, `ignores keys during IME composition`.
2. Blocked storage: `localStorage` throws in some private modes and webviews. The head script must not throw, the OS theme applies, and the toggle still works for the session. Test: Task 10, `survives blocked storage`.
3. JavaScript off or failed. The page follows the OS theme through CSS, the search control is a working link to `/search`, and copy buttons stay hidden. Tests: Task 10 `works without JavaScript` and Task 14 `copy buttons stay hidden without JavaScript`.
4. A 360 px viewport with long unbreakable content (URLs, code, tables, English words inside Korean titles). There must be no page-level horizontal scroll, and code scrolls inside its frame. Test: Task 11, `no horizontal overflow at 360px`.
5. Pagefind unavailable (404, blocked wasm, slow network). The dialog shows an error, stays closable with Esc, and focus returns to the trigger. Test: Task 15, `shows an error when the index fails`.

---

## File structure

| Path | Responsibility |
| --- | --- |
| `vitest.config.ts` | projects `unit` (`tests/unit`, `tests/content`) and `dist` (`tests/dist`) |
| `playwright.config.ts` | Projects `e2e` and `screens`, `channel: "chrome"`. The web server is `wrangler dev --port 8788`. `PLAYWRIGHT_BASE_URL` overrides the base URL and skips the web server. |
| `scripts/list-site-urls.mjs` | print every served URL of `dist/` plus the `_redirects` sources |
| `tests/fixtures/legacy-urls.txt` | URL inventory captured before any change |
| `tests/unit/*.test.ts` | pure logic and the Markdown pipeline |
| `tests/content/{scan.ts,posts.test.ts}` | frontmatter and Markdown lint over `src/data/blog` (fence-aware scanner) |
| `tests/dist/{site.ts,*.test.ts}` | checks over the built `dist/` |
| `tests/e2e/{fixtures.ts,*.spec.ts}` | HTTP and browser checks, screenshots |
| `src/utils/url.ts` | slashless paths and absolute URLs |
| `src/utils/posts.ts` | ordering, updated rule, featured, adjacent, related, year and month groups |
| `src/utils/dates.ts` | `Intl` date formatting (replaces dayjs) |
| `src/utils/reading-time.ts`, `src/utils/reading.ts` | `readingMinutes`; per-post minutes via `render()` |
| `src/utils/tags.ts`, `src/data/tag-groups.ts` | tag slugs, tag lists, tag groups |
| `src/utils/feed.ts` | feed HTML with absolute URLs |
| `src/utils/og/{fonts,render,cards}.ts`, `src/assets/og-fonts/` | social cards from local fonts |
| `src/markdown/plugins.ts` | remark and rehype plugin lists and the Shiki config, shared by `astro.config.ts` and tests |
| `src/markdown/{remark-reading-time,rehype-lazy-images,rehype-figure,shiki-code-frame}.ts` | pipeline plugins |
| `src/scripts/theme-init.js` | inline head script source, hashed into the CSP |
| `src/scripts/{theme,post,giscus}.ts` | theme toggle, post page behavior and comments |
| `src/scripts/search/{dialog,controller,pagefind,normalize}.ts` | search dialog, its lazy-loaded controller, Pagefind loading and result URLs |
| `src/components/*.astro` | `Header`, `ThemeToggle`, `SearchButton`, `SearchDialog`, `Footer`, `Seo`, `PageHeader`, `PostRow`, `FeaturedPost`, `Pagination`, `TagChip`, `PostHeader`, `PostMeta`, `Toc`, `ReadingProgress`, `PostNav`, `RelatedPosts`, `Giscus`, `ShareLinks`, `EditPost`, `Socials` |
| `src/styles/{global,prose}.css` | tokens and base; prose, code, callouts (replaces `typography.css`) |

Removed by the end:
- `src/utils/`: `getPath`, `slugify`, `getSortedPosts`, `getPostsByTag`, `getUniqueTags`, `getPostsByGroupCondition`, `loadGoogleFont`, `generateOgImages`, `remark-reading-time`, `rehype-lazy-images` (all `.ts`), plus the `og-templates/` and `transformers/` folders.
- `src/components/`: `BackButton`, `BackToTopButton`, `Breadcrumb`, `Card`, `Datetime`, `LinkButton`, `Tag` (all `.astro`).
- `src/layouts/Main.astro` and `src/styles/typography.css`.
- `public/`: `astropaper-og.jpg`, `favicon.svg`, `toggle-theme.js`.
- `.dockerignore`, `remark-collapse.d.ts` and `scripts/migrate-ghost.mjs`.
- `.claude/rules/*.md`, folded into `AGENTS.md`.

---

### Task 1: Test harness and URL baseline

**Files:**
- Create: `vitest.config.ts`, `playwright.config.ts`, `scripts/list-site-urls.mjs`, `tests/unit/list-site-urls.test.ts`, `tests/fixtures/legacy-urls.txt`, `tests/e2e/fixtures.ts`, `tests/e2e/urls.spec.ts`
- Modify:
  - `package.json`
  - `.gitignore`: add `test-results/`, `playwright-report/`, `.wrangler/`
  - `.prettierignore`: add `!/tests`, `!/scripts`, `!vitest.config.ts`, `!playwright.config.ts`
  - `eslint.config.js`: ignore the three generated dirs

**Interfaces:**
- Produces these `package.json` scripts:
  - `test`: `vitest run --project unit`
  - `test:dist`: `vitest run --project dist`
  - `test:e2e`: `playwright test --project e2e`
  - `test:screens`: `playwright test --project screens`
  - `preview`: `wrangler dev --port 8788`
- Produces `servedPath(relativeFile: string): string | null`, exported from `scripts/list-site-urls.mjs`. The module has no side effects on import; the CLI runs only when the file is executed directly.
- Produces `tests/e2e/fixtures.ts`, exporting `test`, `expect` and `readLegacyUrls(): string[]`. Its `page` fixture:
  - fulfills requests to `giscus.app`, `static.cloudflareinsights.com` and `cloudflareinsights.com` with an empty 200;
  - records `console` errors, `pageerror` and `securitypolicyviolation` events (via an init script);
  - fails the test if any were recorded;
  - takes the option `allowConsoleErrors: RegExp[]` (default `[]`).

- [ ] **Step 1:** Install the dev dependencies, then add the scripts above:

  ```sh
  pnpm add -D vitest@^5.1.2 @playwright/test@^1.66.0 @axe-core/playwright@^4.14.1 wrangler@^4.173.1 \
    node-html-parser@^9.0.22 fast-xml-parser@^5.12.1 yaml@^2.9.1 image-size@^2.3.0
  ```

- [ ] **Step 2: Write the failing test** `tests/unit/list-site-urls.test.ts`:

```ts
expect(servedPath("index.html")).toBe("/");
expect(servedPath("posts/where-vim-came-from/index.html")).toBe("/posts/where-vim-came-from");
expect(servedPath("tags/development/2/index.html")).toBe("/tags/development/2");
expect(servedPath("rss.xml")).toBe("/rss.xml");
expect(servedPath("posts/foo/index.png")).toBe("/posts/foo/index.png");
for (const f of ["404.html", "_astro/a.css", "pagefind/pagefind.js", "_headers", "_redirects"])
  expect(servedPath(f)).toBeNull();
```

- [ ] **Step 3:** `pnpm test` → FAIL (module missing).
- [ ] **Step 4:** Implement `servedPath` and the CLI. The CLI walks `dist/` and maps each file through `servedPath`. It then appends the first column of every non-comment line of `dist/_redirects`, exactly as written, and prints the sorted unique lines.
- [ ] **Step 5:** `pnpm test` → PASS.
- [ ] **Step 6:** `pnpm build && node scripts/list-site-urls.mjs > tests/fixtures/legacy-urls.txt`. Check that the file holds:
  - every post `/posts/<id>` and its card `/posts/<id>/index.png`
  - every tag page and its later pages
  - `/posts/2` to `/posts/6`, `/archives`, `/about`, `/search`, `/tags`
  - `/rss.xml`, `/sitemap-index.xml`, `/og.png`, `/astropaper-og.jpg`
  - all 69 files in `public/images/blog`
  - the 45 `_redirects` sources, which all end in `/`
- [ ] **Step 7:** Write `tests/e2e/urls.spec.ts` test `every legacy URL still resolves`. For each fixture line:
  - request it with `request.get(url, { maxRedirects: 0 })`;
  - follow at most two redirects by hand;
  - collect every URL whose final status is not 200.

  Assert the list is empty, and print it on failure.
- [ ] **Step 8:** `pnpm test:e2e` → PASS (this test describes today's site).
- [ ] **Step 9:** `git add -A && git commit -m "test: add vitest, playwright and a legacy URL baseline"`

### Task 2: Astro 7 upgrade and unused packages

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml`, `astro.config.ts`, `src/content.config.ts`, and `src/utils/transformers/fileName.js` only if Shiki 4 types require it
- Delete: `scripts/migrate-ghost.mjs`, `remark-collapse.d.ts`

- [ ] **Step 1:** `pnpm remove turndown remark-toc remark-collapse`, then `git rm scripts/migrate-ghost.mjs remark-collapse.d.ts`.
- [ ] **Step 2:** Upgrade:

  ```sh
  pnpm add astro@^7.5.1 @astrojs/markdown-remark@^7.4.0 @astrojs/rss@^4.0.20 @astrojs/sitemap@^3.7.8 sharp@^0.35.6
  pnpm add -D @shikijs/transformers@^4.6.1 eslint-plugin-astro@^3.2.3 prettier-plugin-astro@^1.1.2 prettier-plugin-tailwindcss@^0.8.1
  pnpm update
  ```

  - Astro 7.5.1 needs Shiki `^4.6.1`, sharp `^0.35.4` and `@astrojs/markdown-remark` `^7.3.0`.
  - TypeScript stays on `^6`. satori waits for Task 16.
- [ ] **Step 3:** Update the config:
  - `astro.config.ts`: set `markdown: { processor: unified({ remarkPlugins, rehypePlugins }), shikiConfig }`, with `unified` imported from `@astrojs/markdown-remark`.
    - `shikiConfig` stays beside `processor`, because `UnifiedProcessorOptions` has no Shiki option.
    - Keep today's plugins except remark-toc and remark-collapse.
    - Remove `experimental.preserveScriptOrder` and the `@ts-ignore` above the Tailwind plugin.
  - `src/content.config.ts`: import `z` from `astro/zod`.
- [ ] **Step 4:** Verify:
  - `pnpm install` reports no missing required peer dependency.
  - `pnpm build && pnpm lint && pnpm test && pnpm test:e2e` all pass.
- [ ] **Step 5:** `git commit -am "chore(deps): upgrade to Astro 7 and drop unused packages"`

### Task 3: Formatting and template leftovers

**Files:**
- Modify: the 28 files listed in `AUDIT.md` section 2, `package.json`, `tsconfig.json`, `tests/fixtures/legacy-urls.txt`
- Delete: `.dockerignore`, `public/toggle-theme.js`, `public/favicon.svg` (the spec drops the unused Astro-logo icon and dead files)

- [ ] **Step 1:** Snapshot the rendered posts.
  1. `B=$(mktemp -d)`, then `pnpm build`.
  2. Copy each `dist/posts/<id>/index.html` to `$B/before/<id>.html`, passing it through `sed -E 's#/_astro/[^"'"'"' )]+#/_astro/X#g'`.
- [ ] **Step 2:** Format and compare.
  1. Run `pnpm format`, build again, and snapshot to `$B/after`.
  2. `diff -r "$B/before" "$B/after"` should print nothing.
  3. For any post that differs, run `git checkout -- <post>` and list it in `.prettierignore` under `# prettier changes how this post renders`.
- [ ] **Step 3:** `pnpm format:check` → pass. Commit `style: format the repo with prettier`.
- [ ] **Step 4:** Clean up:
  - `package.json`: set `"name": "blog-koriel-kr"`, `"version": "1.0.0"`, `"private": true`, and drop `&& cp -r dist/pagefind public/` from `build`.
  - `tsconfig.json`: drop `jsx` and `jsxImportSource`.
  - `git rm .dockerignore public/toggle-theme.js public/favicon.svg`, and delete the `/favicon.svg` and `/toggle-theme.js` lines from the fixture.
  - Locally, `find public/pagefind public/assets -delete` (both untracked).
- [ ] **Step 5:** `pnpm build && pnpm lint && pnpm format:check && pnpm test:e2e` → pass.
- [ ] **Step 6:** Commit `chore: remove template leftovers and dead files`.

### Task 4: Slashless URLs and single-hop redirects

**Files:**
- Create: `src/utils/url.ts`, `tests/unit/url.test.ts`, `tests/dist/site.ts`, `tests/dist/urls.test.ts`
- Modify:
  - `astro.config.ts`, `public/_redirects`, `tests/e2e/urls.spec.ts`
  - `src/layouts/{Layout,PostDetails}.astro`
  - `src/components/{Card,Tag,Breadcrumb,Pagination}.astro`
  - `src/pages/index.astro`, `src/pages/{rss.xml,llms.txt,ai.txt}.ts`, `src/pages/posts/[...slug]/{index.astro,index.png.ts}`
- Delete: `src/utils/getPath.ts`

**Interfaces:**
- Produces (`src/utils/url.ts`):
  - `SITE_ORIGIN = "https://blog.koriel.kr"`
  - `withoutTrailingSlash(path: string): string`
  - `absoluteUrl(path: string): string`
  - `postPath(id: string): string`
  - `tagPath(slug: string, page?: number): string`
  - `pagePath(basePath: string, page: number): string`
- Produces (`tests/dist/site.ts`):
  - `listPages(): { path: string; file: string }[]`
  - `loadPage(path: string): HTMLElement` (node-html-parser)
  - `readDist(rel: string): string`
  - `existsInDist(pathname: string): boolean`, true for a page or a file

- [ ] **Step 1: Write the failing tests.** `tests/unit/url.test.ts`:

```ts
expect(withoutTrailingSlash("/")).toBe("/");
expect(withoutTrailingSlash("")).toBe("/");
expect(withoutTrailingSlash("/posts/")).toBe("/posts");
expect(withoutTrailingSlash("/posts/foo//")).toBe("/posts/foo");
expect(absoluteUrl("/")).toBe("https://blog.koriel.kr/");
expect(absoluteUrl("/posts/foo/")).toBe("https://blog.koriel.kr/posts/foo");
expect(postPath("where-vim-came-from")).toBe("/posts/where-vim-came-from");
expect(tagPath("cpp")).toBe("/tags/cpp");
expect(tagPath("cpp", 1)).toBe("/tags/cpp");
expect(tagPath("development", 2)).toBe("/tags/development/2");
expect(pagePath("/posts", 1)).toBe("/posts");
expect(pagePath("/posts", 3)).toBe("/posts/3");
```

`tests/dist/urls.test.ts`:
- `canonical is absolute, slashless and equals og:url on every page`
- `internal links never end in a slash`: every `a[href^="/"]` pathname except `/`
- `internal links point at pages that exist`: checked with `existsInDist`
- `sitemap lists slashless URLs that exist`

In `tests/e2e/urls.spec.ts`:
- Tighten the legacy test into `every legacy URL serves directly or with one 301`. A redirect must be a 301 or 308 whose target answers 200 with no further redirect.
- Add `redirect sources also match without a trailing slash`. Each `_redirects` source ending in `/`, requested without it, gives the same 301 target.
- [ ] **Step 2:** `pnpm test && pnpm build && pnpm test:dist && pnpm test:e2e` → FAIL:
  - the module is missing
  - canonicals end in a slash
  - 9 of today's 45 targets end in `/`, which adds a 307 hop
  - slashless Ghost-era URLs return 404
- [ ] **Step 3: Implement.**
  - `astro.config.ts`: `trailingSlash: "never"`, `build: { format: "directory" }`, and sitemap `serialize: item => ({ ...item, url: absoluteUrl(new URL(item.url).pathname) })`.
  - Layout: canonical, `og:url` and JSON-LD URLs come from `absoluteUrl(Astro.url.pathname)`.
  - Every href goes through `postPath`, `tagPath` or `pagePath`. The home "All posts" link goes to `/posts`.
  - RSS: `trailingSlash: false`, item links `absoluteUrl(postPath(id))`.
  - `getStaticPaths` params use `post.id`.
  - `public/_redirects`:
    - keep the three commented sections;
    - make every target slashless;
    - give every source a second line without the trailing slash.

    That makes 90 rules, far under the 2,000 static and 100 dynamic limits.
- [ ] **Step 4:** Rebuild and rerun the three suites → PASS.
- [ ] **Step 5:** Commit `fix(seo): emit slashless URLs and single-hop redirects`.

### Task 5: Publish-date order, updated rule and reading time

**Files:**
- Create: `src/utils/{posts,dates,reading-time}.ts`, `src/markdown/remark-reading-time.ts`, `tests/unit/{posts,dates,reading-time}.test.ts`, `tests/dist/order.test.ts`
- Modify:
  - every page that lists posts: `index.astro`, `posts/[...page].astro`, `tags/[tag]/[...page].astro`, `archives/index.astro`, `404.astro`, `rss.xml.ts`, `llms.txt.ts`, `ai.txt.ts`, `posts/[...slug]/index.astro`
  - `src/components/Datetime.astro`, `astro.config.ts`, and 18 posts
- Delete: `src/utils/{getSortedPosts,getPostsByGroupCondition,remark-reading-time}.ts`; `pnpm remove dayjs reading-time`

**Interfaces:**
- Produces (`src/utils/posts.ts`):
  - `interface PostLike { id: string; data: { title: string; pubDatetime: Date; modDatetime?: Date | null; tags: string[]; featured?: boolean } }`
  - `sortByPubDate<T extends PostLike>(posts: readonly T[]): T[]`: newest first, ties broken by id ascending, returns a new array.
  - `isUpdated(pub: Date, mod?: Date | null): boolean`
  - `groupByYear<T extends PostLike>(posts: readonly T[], timeZone: string): { year: number; posts: T[] }[]`
  - `groupByMonth<T extends PostLike>(posts: readonly T[], timeZone: string): { month: number; posts: T[] }[]`
  - Both group functions keep the input order and list groups newest first.
- Produces (`src/utils/dates.ts`):
  - `formatDate(date: Date, timeZone: string): string`, e.g. `"2026-02-22"`
  - `formatMonthDay(date: Date, timeZone: string): string`, e.g. `"02-22"`
  - `monthName(month: number): string`, e.g. `2` gives `"February"`
  - `datePartsIn(date: Date, timeZone: string): { year: number; month: number; day: number }`
- Produces: `readingMinutes(text: string): number`.
- Produces: `remarkReadingTime()`, which sets `file.data.astro.frontmatter.readingMinutes` from `mdast-util-to-string` of the whole tree, code included.

- [ ] **Step 1: Write the failing tests:**

```ts
// posts (p(id, iso) builds a PostLike; d(iso) builds a Date)
expect(sortByPubDate([p("a", "2018-01-01"), p("b", "2026-01-01"), p("c", "2016-01-01")]).map(x => x.id)).toEqual(["b", "a", "c"]);
expect(sortByPubDate([p("b", "2020-01-01"), p("a", "2020-01-01")]).map(x => x.id)).toEqual(["a", "b"]);
// and the input array is unchanged
expect(isUpdated(d("2024-10-09T04:38:09Z"), d("2024-10-23T13:51:25Z"))).toBe(true);
expect(isUpdated(d("2023-03-09T16:45:41Z"), d("2023-03-09T17:48:27Z"))).toBe(false);
expect(isUpdated(d("2020-01-01T00:00:00Z"), d("2020-01-02T00:00:00Z"))).toBe(true);
expect(isUpdated(d("2020-01-01T00:00:00Z"), null)).toBe(false);
expect(groupByYear([p("x", "2018-12-31T16:00:00Z")], "Asia/Seoul")[0].year).toBe(2019);
// dates
expect(formatDate(d("2026-02-21T16:30:00Z"), "Asia/Seoul")).toBe("2026-02-22");
expect(formatMonthDay(d("2026-02-21T16:30:00Z"), "Asia/Seoul")).toBe("02-22");
expect(monthName(2)).toBe("February");
// reading time
expect(readingMinutes("")).toBe(1);
expect(readingMinutes("가".repeat(500))).toBe(1);
expect(readingMinutes("가".repeat(501))).toBe(2);
expect(readingMinutes("가".repeat(1000) + " word".repeat(230))).toBe(3);
expect(readingMinutes("Docker를 써서 k8s에 배포")).toBe(1);
```

`tests/dist/order.test.ts`, test `every list follows publish order`:
- The expected ids are the frontmatter (parsed with `yaml`) sorted by `pubDatetime`.
- Compare them with the sequence of distinct `/posts/<id>` links (known ids only) on:
  - `/posts` pages 1 to 6
  - `/tags/development` pages 1 and 2
  - the `/rss.xml` items
  - the `/llms.txt` links
- [ ] **Step 2:** `pnpm test` → FAIL.
- [ ] **Step 3: Implement.**
  - `readingMinutes` returns `Math.max(1, Math.ceil(hangul / 500 + words / 230))`. `hangul` counts `[가-힣]`. `words` counts `[\p{L}\p{N}]+` runs after the syllables are replaced by spaces.
  - The date helpers use `Intl.DateTimeFormat` (`en-CA` gives `YYYY-MM-DD`).
  - Pages and feeds use `sortByPubDate`.
  - `Datetime.astro` shows the publish date, plus "updated <date>" when `isUpdated` (Task 14 replaces it).
  - Point the config at the new remark plugin, and read `readingMinutes` instead of the old field.
- [ ] **Step 4:** Remove `modDatetime` from the 18 Ghost bulk-save posts:
  - the 12 stamped 2018-08-22: `gcc-gpp-version-management`, `how-to-install-pintos`, `gnome-dropdown-terminal-guake`, `how-to-create-desktop-launcher-in-ubuntu`, `ubuntu-network-service-discovery-fix`, `yonsei-yscec-notice-fetch-tool`, `udp-tcp-communication-example`, `fibonacci-sequence-with-fork`, `pthread-undefined-reference-error`, `prefer-const-enum-inline-over-define`, `building-an-inclusive-code-review-culture`, `where-vim-came-from`
  - the 6 stamped 2023-03-18: `mattermost-slack-alternative`, `boosting-bot-protection-with-haproxy-and-stick-tables`, `aws-lightsail-ghost-blog-1`, `aws-lightsail-ghost-blog-2`, `aws-lightsail-ghost-blog-3`, `modern-cpp-lambda-features`
- [ ] **Step 5:** `pnpm test && pnpm build && pnpm test:dist && pnpm test:e2e` → PASS.
- [ ] **Step 6:** Commit `fix(content): order posts by publish date and fix Korean reading time`.

### Task 6: Tag slugs, merges and groups

**Files:**
- Create: `src/utils/tags.ts`, `src/data/tag-groups.ts`, `tests/unit/tags.test.ts`, `tests/content/scan.ts`, `tests/content/posts.test.ts`
- Modify:
  - the frontmatter of `modern-cpp-lambda-features`, `run-code-without-any-compilers-or-interpreters-but-with-chatgpt-golang`, `synology-nas-teslamate-guide`, `tesla-dashcam-nas-backup-teslausb-guide`, `tesla-control-bot-tessie-api-telegram` and `integrating-chatgpt-with-slack-using-aws-api-gateway-lambda-and-serverless-framework-a-step-by-step-guide-with-code-examples`
  - the tag pages, `PostDetails.astro`, `Card.astro`, `Tag.astro`
  - `public/_redirects` and `tests/e2e/urls.spec.ts`
- Delete: `src/utils/{slugify,getUniqueTags,getPostsByTag}.ts`; `pnpm remove lodash.kebabcase @types/lodash.kebabcase`

**Interfaces:**
- Consumes: `PostLike`, `sortByPubDate` (Task 5).
- Produces (`src/utils/tags.ts`):
  - `tagSlug(name: string): string`
  - `interface TagInfo { slug: string; name: string; count: number }`
  - `getUniqueTags(posts: readonly PostLike[]): TagInfo[]`, by slug
  - `getPostsByTag<T extends PostLike>(posts: readonly T[], slug: string): T[]`, in publish order
  - `groupTags(tags: readonly TagInfo[]): { name: string; tags: TagInfo[] }[]`. Groups follow `TAG_GROUPS` order, unlisted slugs go to "Other", empty groups are dropped, and tags sort by count, then name.
- Produces: `TAG_GROUPS: ReadonlyArray<{ readonly name: string; readonly slugs: readonly string[] }>`.
- Produces (`tests/content/scan.ts`), aware of fenced code:
  - `loadPosts(): { id: string; frontmatter: Record<string, unknown>; body: string }[]`
  - `scanBody(body: string): { headings: { depth: number; line: number }[]; fences: { lang: string; line: number }[]; images: { alt: string; src: string; title?: string; line: number }[]; outsideFences: string[] }`

- [ ] **Step 1: Write the failing tests:**

```ts
expect(tagSlug("c++")).toBe("cpp");
expect(tagSlug("c++11")).toBe("cpp11");
expect(tagSlug("c")).toBe("c");
expect(tagSlug("remote-work")).toBe("remote-work");
expect(tagSlug("Web Development")).toBe("web-development");
expect(tagSlug("개발-방법")).toBe("개발-방법");
// groupTags: an unlisted slug lands in "Other"; group order follows TAG_GROUPS; empty groups are dropped
```

Content tests:
- `posts live directly in src/data/blog`
- `no two tag names share a slug`
- `tag groups only name tags that exist`: every slug in `TAG_GROUPS` is used by a post

E2E: `merged tag URLs redirect once to the surviving tag`.
- [ ] **Step 2:** `pnpm test` → FAIL.
- [ ] **Step 3: Implement** `tagSlug`:
  1. Lowercase.
  2. Turn each `+` into `p`.
  3. Turn runs of characters outside `\p{L}\p{N}` into `-`.
  4. Trim `-`.

  This matches today's slugs for every tag except the C++ family.
- [ ] **Step 4:** Merge tags in the frontmatter, deduplicating:
  - `modern-c++` → `c++11`
  - `golang` → `go`
  - `synology-nas` and `nas` → `synology`
  - `telegrambot` → `telegram`
  - `lambda` → `aws-lambda`
  - `api-gateway` → `aws-api-gateway`

  Then add a `# Tag merges` section to `_redirects`. Each source gets an exact rule and a splat rule, for example `/tags/golang /tags/go 301` and `/tags/golang/* /tags/go/:splat 301`. The redirects, by slug:
  - `c-11` and `modern-c` → `cpp11`
  - `golang` → `go`
  - `synology-nas` and `nas` → `synology`
  - `telegrambot` → `telegram`
  - `lambda` → `aws-lambda`
  - `api-gateway` → `aws-api-gateway`

  `/tags/c` keeps serving the C tag (now only the two C posts) and gets no redirect.
- [ ] **Step 5:** Write `TAG_GROUPS`. These are the 70 slugs left after the merges:
  - **Infra and DevOps:** `devops`, `infrastructure`, `ci-cd`, `automation`, `haproxy`, `bot-protection`, `linux`, `ubuntu`, `gnome`, `aws-lambda`, `aws-api-gateway`, `serverless`, `serverless-framework`, `synology`, `backup`, `grafana`, `visualization`, `tcp`, `udp`
  - **Languages:** `c`, `cpp`, `cpp11`, `go`, `python`, `gcc`
  - **Tools:** `vim`, `vi`, `ed`, `ex`, `em`, `text-editor`, `line-editor`, `slack`, `slack-bot`, `telegram`, `tesla`, `tessie`, `teslamate`, `teslausb`
  - **AI:** `ai`, `chatgpt`, `prompt-engineering`
  - **Life and career:** `life`, `career`, `retrospective`, `remote-work`, `english`, `finance`, `tax`, `crypto`, `travel`, `cid`, `주한미군`, `동두천`, `보산역`, `culture`, `corporate-culture`, `engineering-culture`, `code-review`
  - **Other** (not listed in the file; `groupTags` puts them there): `development`, `software-architecture`, `thinking`, `생각`, `개발-방법`, `개발-습관`, `note-taking`, `노트-정리`, `history`, `pintos`, `others`
- [ ] **Step 6:** Switch the tag pages and tag links to `tags.ts` and `tagPath`. Then `pnpm test && pnpm build && pnpm test:dist && pnpm test:e2e` → PASS. The legacy test still passes because the old tag URLs now 301.
- [ ] **Step 7:** Commit `fix(content): give C++ tags their own slugs and merge duplicate tags`.

### Task 7: Post body formatting fixes from the audit

**Files:**
- Modify: the posts named below, `tests/content/posts.test.ts`
- Create: `tests/dist/content.test.ts`

- [ ] **Step 1: Write the tests.**

  Content tests:
  - `posts have no H1 in the body`: a guard that passes today; the audit's H1 count was a false positive.
  - `every fenced code block names a language`
  - `every image has a real alt`: the alt is not empty, and it is not a single word equal to its file name once case and characters outside `\p{L}\p{N}` are ignored.
  - `no Ghost footnote links remain`: no `](#fn` or `](#fnref` outside fences.
  - `no bare URL swallows a Hangul particle`: outside fences and `<...>`, no `https?://\S+` or `www\.\S+` run is directly followed by `[가-힣]`.

  Dist tests:
  - `in-page anchors resolve on every page`
  - `no backslash escapes show in rendered text`: checked outside `pre` and `code`.
- [ ] **Step 2:** `pnpm test` → FAIL with the offenders listed:
  - 22 fences without a language: `mattermost-slack-alternative` 18, `json-resume-pdf-automation` 3, `how-i-use-claude-code` 1
  - 19 alts: 6 empty, 13 file names
  - footnotes in 2 posts
  - the autolinks in `mattermost-slack-alternative` and `synology-nas-teslamate-guide`
- [ ] **Step 3:** Convert the footnotes in `where-vim-came-from` (16) and `building-an-inclusive-code-review-culture` (2):
  - each `[\[n\]](#fnn)` becomes `[^n]`;
  - the closing numbered list becomes `[^n]: text` definitions;
  - delete the heading or rule left empty above it.

  Commit `fix(content): convert Ghost footnotes to Markdown footnotes`.
- [ ] **Step 4:** Fix the links:
  - Wrap the particle-swallowing autolinks in `<...>`. In `mattermost-slack-alternative` these are the two gist URLs and passwordsgenerator.net; in `synology-nas-teslamate-guide`, `github.com/adriankumpf/tesla_auth`.
  - In `tesla-dashcam-nas-backup-teslausb-guide`, replace the camo image with a Korean text link to the YouTube video it shows. The last segment of the camo path is the hex of the thumbnail URL, which holds the video id.
  - In `where-vim-came-from`:
    - Point the bell-labs, roguelife and qmul links at the closest snapshot from `https://archive.org/wayback/available?url=<url>`. If none exists, leave the link and note it for the changelog.
    - The Stack Overflow survey link becomes `https://survey.stackoverflow.co/2018`.
  - Change the 7 `http://` links in `where-vim-came-from` and the 1 in `think-50-minutes-code-10-minutes` to `https://` where `curl -sSIL` answers 200.
  - The freedesktop menu-spec link in `how-to-create-desktop-launcher-in-ubuntu` becomes `https://specifications.freedesktop.org/menu-spec/latest/` (verify it answers 200).

  Commit `fix(content): repair broken and insecure links`.
- [ ] **Step 5:** Add a language to every fence the test lists (`bash`, `nginx`, `yaml`, `json`, `ini`, or `text` for program output). Then look at each image and write alt text in the post's language:
  - Empty alts:
    - `run-code-without-any-compilers-or-interpreter`: lines 84, 86
    - `run-code-without-any-compilers-or-interpreters-but-with-chatgpt-golang`: lines 77, 79
    - `think-50-minutes-code-10-minutes`: lines 43, 45
  - File-name alts:
    - `aws-lightsail-ghost-blog-1`: 7
    - `aws-lightsail-ghost-blog-2`: 1
    - `aws-lightsail-ghost-blog-3`: 1
    - `building-an-inclusive-code-review-culture`: 2
    - `where-vim-came-from`: 2

  Commit `fix(content): add code block languages and alt text`.
- [ ] **Step 6:** `pnpm test && pnpm build && pnpm test:dist && pnpm test:e2e` → PASS.

### Task 8: Descriptions, social images and featured posts

**Files:**
- Modify: the frontmatter of the 27 posts with Ghost excerpts, the 15 Unsplash posts and the 3 featured posts; `tests/content/posts.test.ts`

- [ ] **Step 1: Write the failing tests:**
  - `descriptions are short plain summaries`:
    - 30 to 160 characters, on one line
    - none of: `---`, `> `, `#`, a backtick, `$ `, double spaces, an em or en dash
    - no trailing `...` or `…`
  - `ogImage is local when set`: absent, or starting with `/` or `https://blog.koriel.kr/`.
  - `exactly the three chosen posts are featured`: `how-i-use-claude-code`, `where-vim-came-from`, `synology-nas-teslamate-guide`.
- [ ] **Step 2:** `pnpm test` → FAIL.
- [ ] **Step 3:** Rewrite the 27 descriptions after reading each post, in the style of the 2026 posts:
  - one or two plain sentences, or a noun-phrase summary of what the reader gets;
  - 60 to 140 characters, in the post's language, ending with a period.

  The posts:
  - `aws-lightsail-ghost-blog-1`, `-2`, `-3`
  - `boosting-bot-protection-with-haproxy-and-stick-tables`, `building-an-inclusive-code-review-culture`, `cpp11-smart-pointer`, `fibonacci-sequence-with-fork`, `gcc-gpp-version-management`, `gnome-dropdown-terminal-guake`
  - `how-to-create-desktop-launcher-in-ubuntu`, `how-to-install-pintos`, `integrating-chatgpt-with-slack-using-aws-api-gateway-lambda-and-serverless-framework-a-step-by-step-guide-with-code-examples`, `mattermost-slack-alternative`, `modern-cpp-lambda-features`, `prefer-const-enum-inline-over-define`
  - `pthread-undefined-reference-error`, `run-code-without-any-compilers-or-interpreter`, `run-code-without-any-compilers-or-interpreters-but-with-chatgpt-golang`, `synology-nas-teslamate-guide`, `tesla-control-bot-tessie-api-telegram`, `tesla-dashcam-nas-backup-teslausb-guide`
  - `think-50-minutes-code-10-minutes`, `ubuntu-network-service-discovery-fix`, `udp-tcp-communication-example`, `visiting-us-army-cid-korea`, `where-vim-came-from`, `yonsei-yscec-notice-fetch-tool`
- [ ] **Step 4:** Delete every `ogImage` that points at `images.unsplash.com` (15 posts). Set `featured: true` on the three posts above.
- [ ] **Step 5:** `pnpm test && pnpm build && pnpm test:e2e` → PASS. The legacy `/posts/<id>/index.png` URLs remain, and 15 more cards are generated.
- [ ] **Step 6:** Commit `fix(content): rewrite Ghost excerpts, drop Unsplash hotlinks, pick featured posts`.

### Task 9: Delete the 34 unreferenced originals

**Files:**
- Modify: `tests/content/posts.test.ts`, `tests/fixtures/legacy-urls.txt`
- Delete: the 34 unreferenced files in `public/images/blog` (69 on disk, 35 referenced)

- [ ] **Step 1: Write the failing tests:**
  - `every image file is referenced by a post`, inline or as `ogImage`.
  - `images are WebP and small enough`: WebP only, at most 720 px wide when used in a body, and at most 1200 px when used only as `ogImage` (width read with `image-size`).

  All 35 referenced images already pass the second test, and none carries EXIF.
- [ ] **Step 2:** `pnpm test` → FAIL listing exactly 34 files. Stop and report if the count differs.
- [ ] **Step 3:** `git rm` those 34 files and delete their 34 `/images/blog/...` lines from the fixture (retired with Jinsoo's approval on 2026-12-14). Do not rewrite history.
- [ ] **Step 4:** `pnpm test && pnpm build && pnpm test:e2e` → PASS.
- [ ] **Step 5:** Commit `chore(content): delete 34 unreferenced original images`.

### Task 10: Tokens, layout shell, theme and view transitions

**Files:**
- Create: `src/scripts/theme-init.js`, `src/scripts/theme.ts`, `src/components/{ThemeToggle,SearchButton}.astro`, `tests/e2e/{theme,pages,screens}.spec.ts`, `tests/dist/layout.test.ts`
- Modify: `src/styles/global.css` (rewrite), `src/layouts/Layout.astro`, `src/components/{Header,Footer}.astro`, and every component or page that listens to `astro:page-load` or `astro:after-swap` or uses `data-astro-rerun`
- Delete: `src/components/{BackButton,BackToTopButton}.astro` and their usages, and the home `backUrl` script

**Interfaces:**
- Produces (`src/scripts/theme.ts`):
  - `type Theme = "light" | "dark"`
  - `getTheme(): Theme`
  - `setTheme(theme: Theme, persist: boolean): void`. It sets `data-theme` and the `theme-color` meta, writes storage when `persist` is true and storage works, then dispatches `CustomEvent("themechange", { detail: { theme } })` on `document`.
  - `watchSystemTheme(): void`, which follows OS changes only while nothing is stored.
- Produces Tailwind 4 `@theme` tokens:
  - `--color-{bg,surface,line,ink,ink-2,muted,accent,green,yellow,red}` with the light values;
  - the dark values under `[data-theme="dark"]`, and under `@media (prefers-color-scheme: dark)` for `:root:not([data-theme="light"])`;
  - `--font-sans` and `--font-mono` with the stacks from Global Constraints;
  - transitional aliases `--background`, `--foreground`, `--accent`, `--muted` and `--border`, which point at the tokens until Task 18.
- Produces the header markup later tasks use:
  - `<header lang="en">` with the wordmark link `devkoriel` (Geist Mono) to `/`.
  - `<nav aria-label="Main">` with Posts `/posts`, Tags `/tags`, Archive `/archives` and About `/about`. The current section, matched by path prefix, gets `aria-current="page"`.
  - `SearchButton`: `<a href="/search" data-search-open>` with the label "Search" and `<kbd data-search-kbd>Ctrl K</kbd>`. The kbd sits in a box of fixed width, so swapping its text never moves the layout, and it is hidden below 640 px.
  - `ThemeToggle`: `<button type="button" id="theme-toggle" aria-label="Dark theme" aria-pressed="true|false">` with sun and moon icons.
  - Below 640 px the nav wraps to a second row. There is no menu script.
- Produces `tests/e2e/screens.spec.ts` (project `screens`, no assertions). It saves full-page shots of `/`, `/posts/modern-cpp-lambda-features`, `/tags`, `/archives`, `/search?q=vim`, `/about` and `/no-such-page` at 360, 768, 1024 and 1440 px in both themes, to `test-results/screens/<page>-<theme>-<width>.png`.

- [ ] **Step 1: Write the failing tests.**

  `tests/e2e/theme.spec.ts`:
  - `follows the OS theme when nothing is stored`: `emulateMedia({ colorScheme })` gives the matching `html[data-theme]`.
  - `toggle persists across navigation and reload`: after a click, `aria-pressed="true"`, and dark holds on `/posts` and after a reload.
  - `explicit choice wins over OS changes`: choose light, emulate dark, and the page stays light.
  - `survives blocked storage`: an init script makes `Storage.prototype.getItem` and `setItem` throw. There is no page error, the OS theme applies, and the toggle works until reload.
  - `works without JavaScript`: with `javaScriptEnabled: false` and a dark OS, the body background is `rgb(12, 14, 19)`, and the search control is a link to `/search`.

  `tests/e2e/pages.spec.ts`, test `page types pass axe in both themes`:
  - Pages: `/`, `/posts`, `/posts/2`, `/tags`, `/tags/development`, `/archives`, `/about`, `/search`, `/no-such-page`, `/posts/modern-cpp-lambda-features`, `/posts/where-vim-came-from`, `/posts/how-i-use-claude-code`.
  - In light and dark, AxeBuilder with tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` reports zero violations.
  - Each page has exactly one `h1`.

  `tests/e2e/pages.spec.ts`, test `focus is visible on every control`: on `/` and `/posts/modern-cpp-lambda-features`, press Tab 25 times. The skip link is the first stop, and every focused element has a computed `outline-style` other than `none`.

  `tests/dist/layout.test.ts`:
  - `no page ships ClientRouter or data-astro-rerun`
  - `the theme script is the first script in head`
  - `every page has a skip link to #main`
  - `header marks the current section`: on `/posts/where-vim-came-from`, Posts has `aria-current="page"`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.**
  - `theme-init.js`:
    - Inlined through a `?raw` import and `<script is:inline set:html={themeInit}>`, right after `<meta charset>`.
    - Reads storage inside `try`, falls back to `matchMedia`, and sets `data-theme`.
    - Sets the `theme-color` meta to `#fbfbfa` or `#0c0e13`.
  - `Layout.astro`:
    - Drop `ClientRouter` and every `astro:*` event listener; plain module scripts now run on each page load.
    - Add a skip link "Skip to content" to `<main id="main">`.
    - Keep the fontsource imports and the Geist Latin preload.
  - `global.css`: the `@view-transition` rule inside the reduced-motion query, plus the base typography from Global Constraints. `<html>` keeps `lang` from the post.
  - Footer: `<footer lang="en">` with `© <year> Jinsoo Heo` and links to RSS and to the GitHub source.
- [ ] **Step 4:** `pnpm build && pnpm test:dist && pnpm test:e2e` → PASS. Run `pnpm test:screens`, then check the header and footer at every width in both themes.
- [ ] **Step 5:** Commit `feat(ui): new tokens, layout shell, theme handling and view transitions`.

### Task 11: Home page and post lists

**Files:**
- Create: `src/components/{PostRow,FeaturedPost,PageHeader,TagChip}.astro`, `src/utils/reading.ts`, `tests/dist/pages.test.ts`
- Modify: `src/pages/index.astro`, `src/pages/posts/[...page].astro`, `src/components/Pagination.astro`, `src/config.ts` (`postPerIndex: 10`), `src/utils/posts.ts`, `tests/unit/posts.test.ts`, `tests/e2e/pages.spec.ts`

**Interfaces:**
- Consumes: `sortByPubDate`, `groupByYear`, `formatDate`, `formatMonthDay` (Task 5); `tagSlug` (Task 6); `postPath`, `tagPath`, `pagePath` (Task 4).
- Produces:
  - `getFeaturedPosts<T extends PostLike>(posts: readonly T[], limit = 3): T[]`: featured posts, newest first.
  - `postReadingMinutes(post: CollectionEntry<"blog">): Promise<number>`: read from `render()`'s `remarkPluginFrontmatter.readingMinutes`.
- Produces these components:
  - `PostRow`, props `{ post; minutes: number; dateStyle: "full" | "month-day"; showDescription?: boolean }`. The title link carries `style="view-transition-name: post-<id>"`. The mono meta line reads `date · N min · #firsttag`.
  - `FeaturedPost`, props `{ post; minutes: number }`: title, a two-line description, meta.
  - `Pagination`, props `{ current: number; last: number; basePath: string }`. It renders `<nav aria-label="Pagination">` with Previous and Next links carrying `rel`, and "Page 2 of 6".
  - `PageHeader`, props `{ title: string; description?: string; kicker?: string }`.
  - `TagChip`, props `{ name: string; slug: string; count?: number }`: a mono chip linking to `tagPath(slug)`.

- [ ] **Step 1: Write the failing tests.**

  Unit: `getFeaturedPosts` returns only featured posts, newest first, at most `limit`.

  Dist:
  - `home shows the intro, featured posts and year groups`:
    - the `h1` text is `jinsoo's dev notes`;
    - the section labelled by `#featured-title` links, in order, `how-i-use-claude-code`, `synology-nas-teslamate-guide`, `where-vim-came-from`;
    - year sections are `h2[id^="year-"]`, newest first, holding the 10 newest non-featured posts;
    - an "All posts" link goes to `/posts`;
    - no featured post repeats.
  - `posts pages show six rows in publish order`: pages 1 to 6.
  - `row titles and post titles share a view-transition-name`.

  E2E:
  - `no horizontal overflow at 360px`: on `/`, `/posts`, `/posts/where-vim-came-from`, `/posts/json-resume-pdf-automation` and `/posts/mattermost-slack-alternative`, `document.documentElement.scrollWidth <= clientWidth`.
  - `no layout shift during load`: on `/` and `/posts/modern-cpp-lambda-features` at 360 and 1440 px, a buffered `PerformanceObserver` for `layout-shift` sums entries without recent input. After `load` and `document.fonts.ready`, the sum is below 0.01.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.**
  - The home intro sits over the dot grid: `radial-gradient` dots in `line`, with a fading `mask-image`, inside a wrapper.
  - Keep the existing intro copy, social links and RSS link.
  - Then come Featured, the year groups (an `h2` per year, rows with `month-day` dates) and "All posts".
  - The posts list uses `PageHeader` with the title "Posts" and full-date rows.
- [ ] **Step 4:** Tests → PASS. Run `pnpm test:screens`, look at every home shot against the spec's sketch, and fix spacing or wrapping before moving on.
- [ ] **Step 5:** Commit `feat(ui): editorial home page and post lists`.

### Task 12: Tags, tag pages, archive, about and 404

**Files:**
- Modify: `src/pages/tags/index.astro`, `src/pages/tags/[tag]/[...page].astro`, `src/pages/archives/index.astro`, `src/layouts/AboutLayout.astro`, `src/pages/404.astro`, `tests/dist/pages.test.ts`

**Interfaces:**
- Consumes: `getUniqueTags`, `getPostsByTag`, `groupTags` (Task 6); `groupByYear`, `groupByMonth`, `monthName` (Task 5); `PostRow`, `PageHeader`, `TagChip`, `Pagination` (Task 11).

- [ ] **Step 1: Write the failing tests:**
  - `tags page groups tags in the defined order`:
    - the `h2` texts are `Infra and DevOps`, `Languages`, `Tools`, `AI`, `Life and career`, `Other`;
    - the `cpp` chip shows 3;
    - every chip links to `/tags/<slug>`.
  - `tag pages show the tag, its count and rows`: the `/tags/development` `h1` contains `development` and the page says `12 posts`; `/tags/development/2` has 6 rows.
  - `archive groups by year then month`: years newest first, months newest first within a year, rows show `MM-DD`.
  - `404 offers search and the five newest posts`: the `h1` is `Page not found`, there is a link to `/search`, and the 5 rows are the 5 newest ids.
  - `about keeps its content`: the `h2` texts on `/about` equal the `##` headings in `src/pages/about.md`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Remove the dead `<h1 slot="title">` (`AUDIT.md` section 4). The 404 copy is "The page you asked for does not exist. Search the blog or pick a recent post."
- [ ] **Step 4:** Tests → PASS. Review the screenshots.
- [ ] **Step 5:** Commit `feat(ui): tags, archive, about and 404 pages`.

### Task 13: Markdown pipeline: code frames, anchors, callouts, figures, footnotes

**Files:**
- Create: `src/markdown/{plugins,rehype-figure,shiki-code-frame}.ts`, `src/styles/prose.css`, `tests/unit/markdown.test.ts`
- Move: `src/utils/rehype-lazy-images.ts` → `src/markdown/rehype-lazy-images.ts`
- Modify: `astro.config.ts` (it imports `plugins.ts`), `src/data/blog/visiting-us-army-cid-korea.md`, `tests/dist/content.test.ts`
- Delete: `src/utils/transformers/`, and `src/styles/typography.css` once `prose.css` replaces it
- Deps: `pnpm add remark-github-blockquote-alert@^2.1.1 rehype-autolink-headings@^7.1.0 hast-util-to-string@^3.0.1`

**Interfaces:**
- Produces `remarkPlugins`, `rehypePlugins` and `shikiConfig` from `src/markdown/plugins.ts`. `astro.config.ts` sets `markdown: { processor: unified({ remarkPlugins, rehypePlugins }), shikiConfig }`.
  - remark order: `remarkReadingTime`, `remarkAlert`.
  - rehype order:
    1. `rehypeHeadingIds`
    2. `[rehypeAutolinkHeadings, options]`
    3. `rehypeFigure`
    4. `[rehypeExternalLinks, { target: "_blank", rel: ["nofollow", "noopener", "noreferrer"] }]`
    5. `[rehypeImgSize, { dir: "public" }]`
    6. `rehypeLazyImages`
  - Shiki: `{ themes: { light: "github-light-default", dark: "github-dark-default" }, defaultColor: false, transformers: [transformerCodeFrame(), transformerNotationHighlight(), transformerNotationWordHighlight(), transformerNotationDiff({ matchAlgorithm: "v3" })] }`.
- Autolink options:
  - `behavior: "after"`, `test: ["h2", "h3", "h4"]`.
  - `group`: a `div.heading-wrap` element, so the heading and its link are siblings and the heading's accessible name stays its own text. The spec's table says the link sits inside the heading. Inside, its label would be read as part of every heading name, so the link goes beside it (GitHub's pattern) and keeps the spec's goal of an accessible label.
  - `properties: el => ({ className: ["heading-anchor"], ariaLabel: \`Link to this section: ${toString(el)}\` })`.
  - `content`: `<span aria-hidden="true">#</span>`.
- Produces `rehypeFigure()`. A paragraph whose only non-whitespace child is an `img` with a `title` becomes `<figure><img …><figcaption>title</figcaption></figure>`, and the `title` attribute is removed.
- Produces `transformerCodeFrame(): ShikiTransformer`. It wraps each block as:

  ```html
  <div class="code-frame">
    <div class="code-head" lang="en" data-pagefind-ignore>
      <span class="code-file">{file}</span>   <!-- only with a file="…" meta -->
      <span class="code-lang">{lang}</span>   <!-- omitted for text -->
      <button type="button" class="code-copy" hidden>Copy</button>
    </div>
    <pre>…</pre>
  </div>
  ```

  `.code-head` has a fixed height, so unhiding the button never moves content.

- [ ] **Step 1: Write the failing tests** in `tests/unit/markdown.test.ts`. They render through the site's own pipeline:

  ```ts
  const md = await unified({ remarkPlugins, rehypePlugins }).createRenderer({ ...markdownConfigDefaults, shikiConfig });
  const { code, metadata } = await md.render(source, { frontmatter: {} });
  ```

  Both `unified` and `markdownConfigDefaults` come from `@astrojs/markdown-remark`.

  Tests:
  - `code blocks get a frame with language, file name and a hidden copy button`. Input: a fence opened with ```` ```ts file="a.ts" ````. Expect `code-file` `a.ts`, `code-lang` `ts`, the hidden button, and spans styled with `--shiki-light` and `--shiki-dark` and no inline `color:`.
  - `h2 to h4 get an accessible anchor after the heading`. `## 개요` yields `div.heading-wrap` holding `<h2 id="개요">개요</h2>` and `<a class="heading-anchor" href="#개요" aria-label="Link to this section: 개요"><span aria-hidden="true">#</span></a>`. There is no anchor for `h1` or `h5`.
  - `GitHub alerts become callouts`: `> [!WARNING]` yields `markdown-alert markdown-alert-warning`.
  - `an image with a title becomes a figure`: use a real file under `public/images/blog`. Expect a `figcaption` with the title and no `title=`. An image without a title stays in a `p`.
  - `the first image is eager and later ones lazy`
  - `footnotes render with back links`: `data-footnotes` and `data-footnote-backref`.
  - `external links open in a new tab with rel`
  - `reading minutes reach the frontmatter`: `metadata.frontmatter.readingMinutes`.

  Dist: `the CID post shows ten captioned figures`: 10 `figure > figcaption`, the first reading `방문객 게이트`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement the plugins and wire `astro.config.ts` to `plugins.ts`. In `visiting-us-army-cid-korea.md`, turn each of the 10 `![alt](src)` plus `*caption*` pairs into `![alt](src "caption")`.
- [ ] **Step 4:** Write `prose.css`:
  - Map `@tailwindcss/typography`'s `--tw-prose-*` variables to tokens.
  - Code frames: surface background, `line` border, 6 px radius, and a mono head row at 0.8125rem in `muted`.
  - Shiki colors come from `var(--shiki-light)` or `var(--shiki-dark)`, with the same theme selectors as the tokens.
  - Highlighted and diff lines use `green` and `red` tints.
  - Callouts get a 3 px left rule and a mono title:
    - note and important in `accent`
    - tip in `green`
    - warning in `yellow`
    - caution in `red`
  - `figcaption` is in `ink-2` at the small size.
  - Footnotes are small, under a hairline.
  - `.heading-wrap` lines the anchor up on the heading's baseline. The anchor is `muted` and shows on hover and focus.
  - Tables get `display: block; overflow-x: auto`.
- [ ] **Step 5:** `pnpm test && pnpm build && pnpm test:dist && pnpm test:e2e` → PASS. The axe run covers code token contrast in both themes.
- [ ] **Step 6:** Commit `feat(post): code frames, heading anchors, callouts, figures and footnotes`.

### Task 14: Post page

**Files:**
- Create: `src/components/{PostHeader,PostMeta,Toc,ReadingProgress,PostNav,RelatedPosts}.astro`, `src/scripts/{post,giscus}.ts`, `tests/e2e/post.spec.ts`, `tests/dist/post.test.ts`
- Modify: `src/layouts/PostDetails.astro` (rewrite), `src/components/{Giscus,ShareLinks,EditPost}.astro`, `src/utils/posts.ts`, `tests/unit/posts.test.ts`
- Delete: `src/components/Datetime.astro`

**Interfaces:**
- Consumes:
  - `isUpdated`, `formatDate`, `formatMonthDay` (Task 5)
  - `tagSlug`, `tagPath` (Tasks 4 and 6)
  - `PostRow` (Task 11)
  - the `.code-copy` buttons (Task 13)
  - `getTheme` and `themechange` (Task 10)
- Produces (`src/utils/posts.ts`):
  - `getAdjacentPosts<T extends PostLike>(sorted: readonly T[], id: string): { older?: T; newer?: T }`.
  - `getRelatedPosts<T extends PostLike>(post: T, all: readonly T[], limit = 3): T[]`. The score is the number of shared tag slugs. Sort by score, then `pubDatetime`, then id. Exclude the post itself, and return `min(limit, all.length - 1)` posts.
- Produces (`src/scripts/post.ts`): `initCopyButtons(root: ParentNode): void` and `initToc(): void`.
- Produces (`src/scripts/giscus.ts`): `mountGiscus(container: HTMLElement): void`.

- [ ] **Step 1: Write the failing tests.**

  Unit:
  - `adjacent posts`: the newest has only `older`; the oldest has only `newer`.
  - `related posts rank shared tags, then recency`
  - `related posts fill with recent posts when nothing shares a tag`: an `others`-only post gets the 3 newest.
  - `related posts never include the post itself`

  Dist:
  - `each post has one article with Pagefind meta`: `article[data-pagefind-body][data-pagefind-meta^="tag:"]`.
  - `table of contents only with three or more sections`: with fewer than 3 `h2` and `h3`, there is no `nav[aria-label="On this page"]`; otherwise both TOC variants exist.
  - `previous and next follow publish order`
  - `three related posts`
  - `Giscus settings are unchanged`: the data attributes equal the Global Constraints values.

  E2E:
  - `copy button copies the code`: grant clipboard permissions on `/posts/modern-cpp-lambda-features`. `readText()` equals the first block's `code` text, and `#copy-status` reads `Code copied`.
  - `copy buttons stay hidden without JavaScript`
  - `table of contents tracks the section in view`: at 1440 px, scroll to the third `h2`, and its TOC link has `aria-current="true"`.
  - `heading anchors are named and reachable by keyboard`
  - `comments load with the site theme`: choose dark and scroll to `#comments`. The injected `script[src="https://giscus.app/client.js"]` has `data-theme="dark"`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement** the layout from the spec's post sketch.
  - **Pagefind body.** `data-pagefind-body` wraps only the post header and content. The TOC, share and edit links, post nav, related posts and comments sit outside it.
  - **`PostHeader`:** a mono tag kicker (each tag links to its page), the `h1` with `view-transition-name: post-<id>`, and the description as an `ink-2` standfirst.
  - **`PostMeta`:** `YYYY-MM-DD`, then `updated MM-DD` only when `isUpdated` (the full date if the year differs), then `N min`, then the language name in its own language (`한국어` or `English`).
  - **TOC:**
    - Shown when there are at least 3 `h2` and `h3`.
    - Below 1280 px it is a `<details>` with the summary "On this page" above the article. At 1280 px and up it is a sticky `<aside>` in the right margin.
    - `h2` items are numbered `01`, `02` in mono; `h3` items are indented.
    - `initToc` sets `aria-current="true"` through an IntersectionObserver with `rootMargin: "0px 0px -70% 0px"`.
  - **`ReadingProgress`:** `<div class="reading-progress" aria-hidden="true">`, a 2 px `accent` bar using `animation-timeline: scroll(root)` inside `@supports`.
  - **`initCopyButtons`:**
    - unhides the buttons;
    - writes the `code` text with `navigator.clipboard`;
    - shows "Copied" or "Copy failed" for 2 s;
    - announces through `<p id="copy-status" class="sr-only" aria-live="polite">`.
  - **`PostNav`:** `<nav aria-label="More posts">`, with "Previous" (older) on the left and "Next" (newer) on the right.
  - **`RelatedPosts`:** `<section aria-labelledby="related-title">` with the heading "Related posts" and 3 rows without descriptions.
  - **Comments:**
    - Share, edit and comments come after the related posts.
    - `#comments` reserves `min-height: 20rem`.
    - `mountGiscus` loads `client.js` once the container is within 200 px of the viewport, with theme `light` or `dark`.
    - On `themechange` it posts `{ giscus: { setConfig: { theme } } }` to the iframe at origin `https://giscus.app`.
  - Keep the LCP preload and the eager first image.
- [ ] **Step 4:** Tests → PASS. Review the post screenshots at all widths in both themes.
- [ ] **Step 5:** Commit `feat(post): new post layout with TOC, progress, related posts and comments`.

### Task 15: Search dialog

**Files:**
- Create: `src/components/SearchDialog.astro`, `src/scripts/search/{dialog,controller,pagefind,normalize}.ts`, `tests/unit/search.test.ts`, `tests/e2e/search.spec.ts`
- Modify: `src/pages/search.astro` (rewrite), `src/layouts/Layout.astro`, `src/components/SearchButton.astro`; `pnpm remove @pagefind/default-ui`

**Interfaces:**
- Produces `normalizeResultUrl(url: string): string`.
- Produces `loadPagefind(): Promise<Pagefind>`. It memoizes `import(/* @vite-ignore */ url)` of `/pagefind/pagefind.js`, then calls `options({ excerptLength: 24 })` and `init()`. On failure it rejects with `SearchUnavailableError`.
- Produces `mountSearch(root: HTMLElement, options: { syncQuery: boolean }): { focus(): void; setQuery(q: string): void }`.
- Produces `dialog.ts`, loaded on every page and under 1 KB gzip. It:
  - intercepts clicks on `[data-search-open]`;
  - opens on ⌘K or Ctrl+K anywhere, and on `/` when focus is not in an input, textarea, select or contenteditable;
  - calls `showModal()` on `<dialog id="search-dialog" aria-label="Search">`;
  - imports the controller on first open;
  - returns focus to the opener on close;
  - sets `[data-search-kbd]` to `⌘K` on Apple platforms.

- [ ] **Step 1: Write the failing tests.** Unit:

```ts
expect(normalizeResultUrl("/posts/foo/")).toBe("/posts/foo");
expect(normalizeResultUrl("/posts/foo/#intro")).toBe("/posts/foo#intro");
expect(normalizeResultUrl("/posts/foo/index.html")).toBe("/posts/foo");
expect(normalizeResultUrl("/posts/foo.html")).toBe("/posts/foo");
expect(normalizeResultUrl("/")).toBe("/");
```

E2E:
- `Ctrl+K and slash open the dialog, Esc closes and restores focus`
- `typing vim lists where-vim-came-from with a slashless link`
- `arrow keys and Enter open a result`
- `ignores keys during IME composition`: dispatch `keydown` Enter and ArrowDown with `isComposing: true` on the input. The URL and the active option stay put.
- `shows an error when the index fails`: route `**/pagefind/pagefind.js` to a 404, with `allowConsoleErrors: [/pagefind/]`. The status reads `Search is unavailable right now.`, Esc closes the dialog, and focus is back on the trigger.
- `search page reads and updates ?q=`
- `works without JavaScript`: the header control navigates to `/search`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.**
  - **Input:** `type="search"`, `aria-label="Search posts"`, and `role="combobox"` with `aria-controls` and `aria-activedescendant`.
  - **Results:** `<ul role="listbox">` with up to 8 `role="option"` items. Each shows the title link, the Pagefind excerpt (`<mark>` underlined in `accent`) and the first tag in mono (from `data-pagefind-meta`).
  - **Status:** `<p role="status">` reads `Type to search.`, `Searching.`, `No posts match.` or `Search is unavailable right now.` In dev, when the import fails, it reads `Search index is missing. Run pnpm build first.`
  - **Keys:**
    - The arrows wrap around.
    - Enter opens the active result, or the first one.
    - Esc uses the native cancel.
    - Every key is ignored while `event.isComposing` is true or `keyCode === 229`.
  - **Search:** `debouncedSearch(q, {}, 200)`, ignoring `null` results.
  - **`/search`:** mounts the same controller inline with `syncQuery: true` and uses `history.replaceState`.
- [ ] **Step 4:** Tests → PASS.
- [ ] **Step 5:** Commit `feat(search): Pagefind search dialog with keyboard shortcuts`.

### Task 16: Social cards and icons

**Files:**
- Create: `src/assets/og-fonts/{Geist-SemiBold.woff,GeistMono-Regular.woff,Pretendard-SemiBold.subset.woff,OFL-Geist.txt,OFL-Pretendard.txt}`, `src/utils/og/{fonts,render,cards}.ts`, `tests/unit/og.test.ts`
- Modify:
  - `src/pages/og.png.ts`, `src/pages/posts/[...slug]/index.png.ts`
  - `src/config.ts` (`ogImage: "og.png"`), `src/layouts/Layout.astro`
  - `public/site.webmanifest`
  - `public/_redirects`: add `/astropaper-og.jpg /og.png 301`
- Delete: `public/astropaper-og.jpg`, `src/utils/{generateOgImages,loadGoogleFont}.ts`, `src/utils/og-templates/`
- Deps: `pnpm add satori@^0.65.0`

**Interfaces:**
- Produces `type SatoriNode = Parameters<typeof satori>[0]`.
- Produces `loadOgFonts()`, memoized. It reads `path.resolve("src/assets/og-fonts")` in this order: Geist 600, Pretendard 600, Geist Mono 400 (font names `Geist`, `Pretendard`, `Geist Mono`).
- Produces `class OgGlyphError extends Error { segment: string }`.
- Produces `renderOgPng(node: SatoriNode): Promise<Uint8Array>`. It renders at 1200 x 630 and passes a `loadAdditionalAsset` that throws `OgGlyphError`, so the build fails on any glyph no font covers.
- Produces `postCard(input: { title: string; tags: string[]; date: string }): SatoriNode` and `siteCard(): SatoriNode`.

- [ ] **Step 1:** Download the fonts and licenses (sizes checked on 2026-12-14):
  - `https://cdn.jsdelivr.net/npm/@fontsource/geist@5.3.1/files/geist-latin-600-normal.woff` (17,148 B)
  - `https://cdn.jsdelivr.net/npm/@fontsource/geist-mono@5.3.1/files/geist-mono-latin-400-normal.woff` (13,044 B)
  - `https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/woff-subset/Pretendard-SemiBold.subset.woff` (347,944 B). It covers KS X 1001 Hangul, which includes every current title and tag.
  - `https://cdn.jsdelivr.net/npm/@fontsource/geist@5.3.1/LICENSE`
  - `https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/LICENSE.txt`
- [ ] **Step 2: Write the failing tests:**
  - Unit `renders a Korean title to a 1200x630 PNG`: the PNG signature, then the IHDR width and height read at bytes 16 to 23.
  - Unit `fails on glyphs no font covers`: the title `😀` rejects with `OgGlyphError`.
  - Dist `non-post pages use /og.png`: `og:image` is `https://blog.koriel.kr/og.png` on `/`, `/tags` and `/about`.
  - Dist `posts without ogImage point at a generated card that exists`
  - Dist `no AstroPaper or old site name ships`: no `astropaper` and no `Koriel's Blog` anywhere in `dist`.
- [ ] **Step 3:** Run → FAIL.
- [ ] **Step 4: Implement** the cards in the dark palette:
  - Background `#0c0e13`, with a dot grid `radial-gradient(#262b35 1px, transparent 1px)` at 24 px.
  - An 8 px `#79c0ff` edge on the left.
  - The title in `#e6edf3`, 64 px, weight 600, `lineClamp: 3`, `wordBreak: "keep-all"`.
  - Tags and date in Geist Mono, 28 px, `#9ba5b1`.
  - The footer has a 56 px round headshot (a data URI of `public/favicon-192x192.png`) and `blog.koriel.kr` in mono.
  - The site card shows `devkoriel`, `jinsoo's dev notes` and `SITE.desc`.
  - `site.webmanifest`: `name` and `short_name` `devkoriel`, `theme_color` `#0c0e13`, `background_color` `#fbfbfa`.
- [ ] **Step 5:** Tests → PASS. Open `/og.png`, `/posts/10-years-as-a-developer-part-1/index.png` and the long English title card of `integrating-chatgpt-...`, and check wrapping and clamping.
- [ ] **Step 6:** Commit `feat(og): branded social cards from local fonts`.

### Task 17: SEO metadata and full-content RSS

**Files:**
- Create: `src/components/Seo.astro`, `src/utils/feed.ts`, `tests/unit/feed.test.ts`, `tests/dist/{seo,feed}.test.ts`
- Modify:
  - `src/layouts/Layout.astro`, `src/layouts/PostDetails.astro`
  - `src/pages/index.astro`, the paginated pages, `src/pages/{rss.xml,llms.txt,ai.txt}.ts`
  - `astro.config.ts`: drop the `PUBLIC_CF_ANALYTICS_TOKEN` env entry
- Deps: `pnpm add unified@^11.0.5 rehype-parse@^9.0.1 rehype-stringify@^10.0.1`

**Interfaces:**
- Produces the Layout props `{ title: string; description?: string; ogImage?: string; lang?: "ko" | "en"; article?: { published: Date; modified?: Date | null; tags: string[] }; lcpImage?: string; pageNumber?: number }`.
- Produces `feedHtml(html: string, origin: string): Promise<string>`. It makes root-relative `src`, `href`, `srcset` and `poster` absolute, and removes `a.heading-anchor` and `button.code-copy`.

- [ ] **Step 1: Write the failing tests.**

  Unit:
  - `makes root-relative URLs absolute`: `img src`, `a href`, and every `srcset` candidate.
  - `leaves anchors and absolute URLs alone`
  - `drops heading anchors and copy buttons`

  Dist SEO:
  - `post JSON-LD is a BlogPosting with breadcrumbs`: on `/posts/where-vim-came-from`, `headline` equals the frontmatter title, `dateModified` equals `datePublished`, and `author.jobTitle` is `DevOps Engineer`.
  - `home JSON-LD has WebSite and Person`
  - `the old job title is gone`: no `Senior Site Reliability Engineer` in `dist`.
  - `paginated pages have distinct titles`
  - `viewport includes initial-scale=1`
  - `no prefetch of llms.txt or ai.txt`

  Dist feed:
  - `rss lists every post newest first with slashless links`
  - `channel has language ko and an atom self link`
  - `items carry full content with absolute URLs and dc:creator`: no `src="/` or `href="/` inside `content:encoded`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.**
  - **Titles:** `<title>` is `${title} | devkoriel` (the home page is just `devkoriel`). From page 2 on it is `${title}, page ${n} | devkoriel`.
  - **Meta tags:**
    - `description`; `viewport` `width=device-width, initial-scale=1`; the canonical link
    - `og:type`, `og:title`, `og:description`, `og:url`
    - `og:image`: absolute, with 1200 x 630 sizes for generated cards
    - `og:locale`: `ko_KR` or `en_US`
    - `twitter:card`: `summary_large_image`
    - `article:published_time`, `article:modified_time` (only when set), `article:tag`
    - Google verification, when its env var is set
  - **Removed:** `<meta name="title">`, both prefetch links, and the `PUBLIC_CF_ANALYTICS_TOKEN` beacon block (the edge already injects the beacon).
  - **Post JSON-LD:** an `@graph` of `BlogPosting` and `BreadcrumbList`.
    - `BlogPosting`: `headline`, `description`, `datePublished`, `dateModified` (`modDatetime ?? pubDatetime`), `inLanguage`, `keywords`, `image`, `url`, `mainEntityOfPage`.
    - `author` and `publisher`: `{ "@type": "Person", "name": "Jinsoo Heo", "url": "https://koriel.kr/", "jobTitle": "DevOps Engineer" }`.
    - `isPartOf`: `{ "@type": "Blog", "name": "devkoriel", "url": "https://blog.koriel.kr/" }`.
    - Breadcrumbs: Home, Posts (`https://blog.koriel.kr/posts`), the post.
  - **Home JSON-LD:** `WebSite` (with a `SearchAction` to `https://blog.koriel.kr/search?q={search_term_string}`) and `Person`. Other pages get none.
  - **RSS:**
    - Items newest first; `pubDate` is `pubDatetime`.
    - `content` is `feedHtml(post.rendered.html)`; `customData` is `<dc:creator>Jinsoo Heo</dc:creator>`.
    - `xmlns` declares `dc` and `atom`.
    - Channel `customData`: `<language>ko</language><atom:link href="https://blog.koriel.kr/rss.xml" rel="self" type="application/rss+xml"/>`.
    - `trailingSlash: false`.
  - **`llms.txt` and `ai.txt`** list posts in publish order, with absolute slashless links.
- [ ] **Step 4:** Tests → PASS.
- [ ] **Step 5:** Commit `feat(seo): BlogPosting JSON-LD, clean meta and full-content RSS`.

### Task 18: Remove replaced code and enforce budgets

**Files:**
- Create: `tests/dist/budget.test.ts`
- Delete: `src/components/{Card,Breadcrumb,LinkButton,Tag}.astro`, `src/layouts/Main.astro`, unused icons in `src/assets/icons`, the transitional CSS aliases
- Modify: anything still importing them

- [ ] **Step 1: Write the test** `pages stay within the JS and CSS budgets`. It runs on `/`, `/posts`, `/tags`, `/archives`, `/search`, `/about`, `/posts/modern-cpp-lambda-features` and `/posts/where-vim-came-from`.
  - JS: the gzip sizes of same-origin `script[src]`, inline executable scripts and `link[rel=modulepreload]` add up to at most 4096.
  - CSS: the gzip sizes of stylesheets and inline styles add up to at most 12288.
- [ ] **Step 2:** Run it. If it fails, find what is over budget; Steps 3 and 4 run either way.
- [ ] **Step 3:** Delete the replaced files and aliases. Then `git grep -nE "astro:page-load|data-astro-rerun|transition:|--foreground|lodash|dayjs|getPath|slugifyStr" src` should find nothing.
- [ ] **Step 4:** `pnpm lint && pnpm format:check && pnpm build && pnpm test && pnpm test:dist && pnpm test:e2e` → PASS.
- [ ] **Step 5:** Commit `refactor: remove components and styles replaced by the redesign`.

### Task 19: CSP, security and cache headers, toolchain pins

**Files:**
- Create: `.node-version` (`24`), `tests/dist/csp.test.ts`, `tests/e2e/headers.spec.ts`
- Modify: `astro.config.ts`, `public/_headers`, `wrangler.toml`, `package.json` (`"packageManager": "pnpm@10.30.1"`, `"engines": { "node": ">=24" }`)

- [ ] **Step 1: Write the failing tests.**

  Dist:
  - `every page carries the CSP meta`: it includes `'wasm-unsafe-eval'` and `frame-src https://giscus.app`.
  - `every inline script is allowed by hash`: the sha256 (base64) of each inline executable script's text appears in that page's `script-src`.
  - `no inline event handler attributes`

  E2E headers:
  - `HTML carries the security headers`: on `/` and one post, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and a header CSP with `frame-ancestors 'none'`.
  - `hashed assets are immutable`: checked on a `/_astro/*.css` response.
  - `the feed has short caching`: `/rss.xml` has `max-age=3600`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.**

  In `astro.config.ts`, compute `themeInitHash` as `"sha256-" + base64(sha256(readFileSync("src/scripts/theme-init.js")))` and set:

  ```ts
  security: {
    csp: {
      directives: [
        "default-src 'self'", "img-src 'self' data: https:", "font-src 'self'",
        "connect-src 'self' https://cloudflareinsights.com", "frame-src https://giscus.app",
        "base-uri 'self'", "form-action 'self'", "object-src 'none'", "manifest-src 'self'",
        "upgrade-insecure-requests",
      ],
      scriptDirective: {
        resources: ["'self'", "'wasm-unsafe-eval'", "https://giscus.app", "https://static.cloudflareinsights.com"],
        hashes: [themeInitHash],
      },
      // Shiki and Astro emit style attributes; with 'unsafe-inline' Astro emits no style hashes.
      styleDirective: { resources: ["'self'", "'unsafe-inline'"] },
    },
  },
  ```

  In `public/_headers`:
  - `/*`:
    - `Content-Security-Policy: frame-ancestors 'none'`
    - `X-Frame-Options: DENY`
    - `Referrer-Policy: strict-origin-when-cross-origin`
    - `Permissions-Policy: accelerometer=(), camera=(), geolocation=(), gyroscope=(), microphone=(), payment=(), usb=(), browsing-topics=()`
  - `/_astro/*`: `Cache-Control: public, max-age=31536000, immutable`.
  - `/images/*`: `Cache-Control: public, max-age=86400`.
  - `/rss.xml`, `/sitemap-index.xml`, `/sitemap-0.xml`, `/llms.txt`, `/ai.txt`, `/robots.txt`: `Cache-Control: public, max-age=3600`.
  - Keep the existing `text/plain; charset=utf-8` rules.

  In `wrangler.toml`:
  - `compatibility_date = "2026-12-01"`, within what the bundled workerd 1.20261208 supports.
  - `workers_dev = false` and `preview_urls = true`, with a comment. Cloudflare's docs say turning off workers.dev does not turn off Preview URLs, and that `preview_urls` should be set explicitly.
- [ ] **Step 4:** `pnpm build && pnpm test:dist && pnpm test:e2e` → PASS. The E2E fixture fails any test on a CSP violation, so search, comments, theme and copy all run under the enforced policy.
- [ ] **Step 5:** Commit `security: enforce a CSP, add security and cache headers, pin Node and pnpm`.

### Task 20: CI and Renovate

**Files:**
- Create: `.github/workflows/ci.yml`
- Modify: `.github/workflows/lighthouse.yml`, `renovate.json`

- [ ] **Step 1:** Write `ci.yml`.
  - Triggers: `pull_request`, and `push` to `main`.
  - `permissions: {}` at workflow level.
  - `concurrency: ci-${{ github.ref }}` with `cancel-in-progress`.
  - Job `check` (`contents: read`, `timeout-minutes: 15`): install, `pnpm lint`, `pnpm format:check`, `pnpm astro check`, `pnpm test`.
  - Job `site` (`contents: read`, `timeout-minutes: 25`): install, `pnpm build`, `pnpm test:dist`, then `pnpm test:e2e` with `WRANGLER_SEND_METRICS: "false"`. On failure, upload `test-results/` for 7 days.
  - Setup steps:
    - Reuse the digest-pinned `uses:` lines from `lighthouse.yml`.
    - Check out with `persist-credentials: false`.
    - `pnpm/action-setup` gets no `version`. It reads `packageManager`, and setting both is an error.
    - `setup-node` with `node-version-file: .node-version` and `cache: pnpm`.
    - Playwright uses the runner's preinstalled Chrome (`channel: "chrome"`).
- [ ] **Step 2:** In `lighthouse.yml`:
  - Job-scoped permissions:
    - build and lighthouse: `contents: read`
    - badges: `contents: write`
    - comment: `pull-requests: write`
  - `timeout-minutes`: build 15, lighthouse 100, badges 10, comment 10.
  - `npm install -g @lhci/cli@0.17.0 serve@14.2.8`.
  - `marocchino/sticky-pull-request-comment@5770ad5eb8f42dd2c4f34da00c94c5381e49af88 # v3.0.5`.
  - `node-version-file: .node-version`, and drop the pnpm `version` input.
- [ ] **Step 3:** In `renovate.json`:
  - Drop the shiki rule.
  - Add these holds. They keep the spec's toolchain (TypeScript 6, pnpm 10, Node 24) and retire the open Renovate PRs #79 (TypeScript 7), #77 (pnpm 12) and #76 (Node 26). pnpm 11 is out too, so `<11` is the range that keeps pnpm 10.
    - `typescript` `<7`: "@astrojs/check 0.9 supports TypeScript ^5 || ^6 only"
    - `pnpm` `<11`: "pnpm 11 and later change how dependency build scripts are approved; move deliberately"
    - `node` `<25`: "stay on the Node 24 LTS line used by CI and Workers Builds"
  - Add a regex custom manager for `.github/workflows/*.yml`, with matchString `(?<depName>@lhci/cli|serve)@(?<currentValue>\d+\.\d+\.\d+)` and datasource `npm`.
- [ ] **Step 4:** Check:
  - Parse each workflow with `yaml`; there must be no errors.
  - `npx --yes --package renovate renovate-config-validator` → valid.
- [ ] **Step 5:** Commit `ci: add check and site jobs, harden the Lighthouse workflow, update Renovate holds`.

### Task 21: Docs

**Files:**
- Create: `AGENTS.md`
- Modify:
  - `README.md` (rewrite)
  - `CLAUDE.md`: reduce it to `# blog.koriel.kr` plus `@AGENTS.md`
  - `.prettierignore`: add `!AGENTS.md`
- Delete: `.claude/rules/{astro,content,performance,ci}.md`. Their still-true content moves into `AGENTS.md`, so the repo has one guide.

- [ ] **Step 1:** Write `README.md`. It covers:
  - what the site is
  - the stack
  - a command table
  - writing a post:
    - frontmatter
    - the real-time `pubDatetime` rule
    - WebP images at most 720 px wide
    - captions through image titles
    - callout syntax
    - `file="..."` code labels
    - tags and `src/data/tag-groups.ts`
    - `featured`
  - URLs and redirects, including how to retire a URL (a redirect plus its fixture line)
  - deploys through Workers Builds with PR previews, and no Actions deploy
  - the CSP, and how to allow a new third-party script
  - Lighthouse CI
  - the license: theme code is MIT from AstroPaper, posts are all rights reserved
- [ ] **Step 2:** Write `AGENTS.md`, the repo guide for any agent:
  - the map and the commands, including the asdf note for this Mac
  - the rules:
    - Lighthouse 100
    - images, and the eager first image
    - a real `pubDatetime`
    - URLs never break
    - tokens only
    - the `post-` transition prefix
    - the UI copy voice
    - CSP updates
  - which test suite covers what
  - the gotchas:
    - the Astro 7 unified processor (Shiki config sits outside it)
    - `wrangler dev` for headers and redirects
    - `packageManager` versus the action-setup `version` input
    - LHCI `manifest.json` needs an upload
    - upload-artifact `include-hidden-files`
    - the 70-minute `main` scan
- [ ] **Step 3:** `pnpm format:check` → pass. Commit `docs: rewrite README and add AGENTS.md as the single repo guide`.

### Task 22: Final verification and hand-off

- [ ] **Step 1:** `pnpm install --frozen-lockfile && pnpm lint && pnpm format:check && pnpm build && pnpm test && pnpm test:dist && pnpm test:e2e` → all green. Record the counts.
- [ ] **Step 2: Lighthouse matrix.** Start `pnpm preview` in the background. Run each combination of preset and theme:
  - desktop uses `--settings.preset=desktop`; mobile takes no flag;
  - dark adds `--force-dark-mode`, which is verified to flip `prefers-color-scheme` in headless Chrome.

  ```sh
  pnpm dlx @lhci/cli@0.17.0 collect --config=lighthouserc.cjs \
    --url=http://localhost:8788/ --url=http://localhost:8788/posts/modern-cpp-lambda-features \
    [preset flag] --settings.chromeFlags="--headless=new --no-sandbox --disable-gpu [--force-dark-mode]"
  pnpm dlx @lhci/cli@0.17.0 upload --config=lighthouserc.cjs
  LIGHTHOUSE_PRESET=<preset>-<theme> node scripts/lighthouse-report.mjs
  find .lighthouseci -delete
  ```

  Expected: 100 in all four categories on all 8 rows, and CLS 0. Fix and rerun anything lower.
- [ ] **Step 3:** `pnpm test:screens`. Review all 56 shots for:
  - overlap and clipping
  - Korean words broken mid-word
  - missing focus rings
  - theme mismatches

  Fix and rerun.
- [ ] **Step 4:** One fresh reviewer on the most capable model reads `git diff main...redesign-2026` against the spec. Fix the CRITICAL and HIGH findings, one commit each.
- [ ] **Step 5:** Write the changelog for Jinsoo in four parts:
  - visual changes
  - fixes
  - left alone on purpose:
    - the 4 untagged posts
    - the other near-duplicate tags: the `culture` trio, `serverless` / `serverless-framework`, `slack` / `slack-bot`, and the Korean tags
    - the raw HTML in `json-resume-pdf-automation`
    - the deleted originals, which stay in git history (removing them means a history rewrite and a force push)
    - HSTS, which the zone already sets
    - the TypeScript 7, pnpm 11 and Node 25+ holds
  - manual steps:
    - none for secrets
    - after merge, confirm the Workers Builds deploy
    - confirm the workers.dev route is off
    - confirm Renovate closed the PRs this branch supersedes (#58, #72, #74, #75, #78, #80) and the held ones (#76, #77, #79)
    - confirm the live site shows no CSP violations with the edge-injected analytics beacon: `PLAYWRIGHT_BASE_URL=https://blog.koriel.kr pnpm test:e2e --grep "axe|legacy"`
- [ ] **Step 6:** Ask Jinsoo before anything leaves the machine. Show each command with its undo:
  - `ASDF_NODEJS_VERSION=25.6.1 git push -u origin redesign-2026`, undone by `git push origin --delete redesign-2026`
  - `gh pr create --base main --head redesign-2026 --fill`, undone by `gh pr close`

  Once the PR preview is up, run `PLAYWRIGHT_BASE_URL=<preview URL> pnpm test:e2e` to verify the CSP and redirects there. Merging waits for its own yes.
