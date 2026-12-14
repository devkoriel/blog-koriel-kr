# blog.koriel.kr audit

Date: 2026-12-14. Baseline: `main` at `edda330` (2026-11-30), audited on branch `redesign-2026`. Nothing in the site was changed for this audit.

What was run: `pnpm install --frozen-lockfile`, `pnpm build` (includes `astro check`), `pnpm lint`, `pnpm format:check`, `pnpm outdated`, a content script over all 36 posts and the 126 built pages, an external link check over 277 unique URLs, live `curl` checks against https://blog.koriel.kr, the Lighthouse CI artifacts of the latest `main` run (46368821921), and screenshots of a local preview. Local toolchain: Node 25.6.1, pnpm 10.30.1.

Severity: **P0** wrong or harmful on the live site today, **P1** a clear defect or debt worth fixing in this round, **P2** polish.

## Top findings

| #   | Finding                                                                                                                                                                                                                                                           | Area             | Sev |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | --- |
| 1   | Every canonical URL, `og:url`, sitemap `<loc>`, RSS link and most internal links end in `/`, but Cloudflare serves the slashless URL and answers `/` URLs with a **307**. Every canonical and 124 of the 125 sitemap URLs point at a redirect.                    | SEO              | P0  |
| 2   | The social image of every non-post page (home, tags, archives, about, search) is `astropaper-og.jpg`, the AstroPaper template's own marketing screenshot.                                                                                                       | SEO, hygiene     | P0  |
| 3   | 34 unreferenced originals (38 MB) in `public/images/blog` are deployed and public, and all of them are in the public repo's history.                                                                                                                              | Privacy, perf    | P0  |
| 4   | Hashed `/_astro/*` assets, fonts and images are served `cache-control: public, max-age=0, must-revalidate`. No CSP, Referrer-Policy, Permissions-Policy or frame protection.                                                                                      | Headers          | P1  |
| 5   | Korean text breaks in the middle of words (`word-break: normal`), e.g. "규 / 칙" on the home page. Geist has no Hangul, so Korean body text renders in whatever font each OS has.                                                                                 | Typography, a11y | P1  |
| 6   | 27 of 36 post descriptions are Ghost auto-excerpts: cut at 160 characters, with `-----` rules, `> ` quotes, shell prompts and runs of spaces. They feed `<meta description>`, OG, JSON-LD, RSS and the post lists.                                                | Content, SEO     | P1  |
| 7   | Tag slugs collide: `c++` and `c` both become `/tags/c`, `c++11` becomes `/tags/c-11`, `modern-c++` becomes `/tags/modern-c`. 76 tags for 36 posts, 55 of them used once.                                                                                         | Content          | P1  |
| 8   | Astro is on 5.18.2 and 7.5.1 is current. The Astro 7 Renovate PR (#80) fails because Astro 7 no longer brings `@astrojs/markdown-remark`, which the remark/rehype plugins need.                                                                                   | Deps             | P1  |
| 9   | Broken content links: 4 autolinks swallowed a Korean particle (`...%EC%97%90`), Ghost footnotes in 2 posts link to 36 anchors that do not exist, 1 hotlinked image returns 403, 5 references are dead.                                                            | Content          | P1  |
| 10  | `pnpm format:check` fails on 28 files and CI never runs lint or format checks.                                                                                                                                                                                    | Build            | P1  |

## 1. Dependencies

`pnpm outdated` on 2026-12-14:

| Package                                                                                    | Current               | Latest | Plan                                                                                                                                                  |
| ------------------------------------------------------------------------------------------ | --------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| astro                                                                                      | 5.18.2                | 7.5.1  | Upgrade straight to 7. Path below.                                                                                                                    |
| @astrojs/check                                                                             | 0.9.12                | 0.9.12 | Keep. Its peer range is `typescript ^5 \|\| ^6`, so it blocks TypeScript 7.                                                                          |
| typescript                                                                                 | 6.0.3                 | 7.0.2  | Hold on 6 until `@astrojs/check` supports 7. Renovate #79 fails for that reason.                                                                     |
| @shikijs/transformers                                                                      | 3.23.0                | 4.6.1  | Move to 4 together with Astro 7 (which bundles shiki 4) and drop the Renovate hold.                                                                  |
| eslint-plugin-astro                                                                        | 1.7.0                 | 3.2.3  | Upgrade (Renovate #75, green).                                                                                                                        |
| prettier-plugin-astro                                                                      | 0.14.1                | 1.1.2  | Upgrade (Renovate #78, green).                                                                                                                        |
| prettier-plugin-tailwindcss                                                                | 0.7.4                 | 0.8.1  | Upgrade (Renovate #58).                                                                                                                               |
| satori                                                                                     | 0.26.0                | 0.65.0 | Upgrade with the new OG template (Renovate #72).                                                                                                     |
| sharp                                                                                      | 0.34.5                | 0.35.6 | Upgrade (Renovate #74).                                                                                                                               |
| @astrojs/rss, @astrojs/sitemap, fontsource, eslint, globals, prettier, typescript-eslint   | patch or minor behind |        | Take with the upgrade.                                                                                                                                |
| pnpm                                                                                       | 10.30.1               | 12     | Decision needed. pnpm 11 and later changed how dependency build scripts are approved, which is why Renovate #77 fails with `ERR_PNPM_IGNORED_BUILDS`. |
| Node                                                                                       | 24 in CI              | 26     | CI uses 24, Workers Builds defaults to 24.18.0, local is 25.6.1. Renovate #76 proposes 26.                                                            |

There is no `packageManager` field and no `.node-version`, so Workers Builds uses its own default pnpm (10.11.1) and Node. Pinning both keeps CI, Workers Builds and local builds on the same versions.

Astro 7 path, checked against the v6 and v7 upgrade guides:

1. Install `@astrojs/markdown-remark` so the remark and rehype plugins keep running. Astro 7 renders Markdown with Sätteri by default and runs unified plugins only through that package's processor.
2. `import { z } from "astro/zod"` instead of `astro:content` (`src/content.config.ts:1`). Zod 4; this schema uses nothing that changed.
3. Remove `experimental.preserveScriptOrder` (`astro.config.ts:81`). It is the default since 6.
4. Remove the `@ts-ignore` on the Tailwind Vite plugin (`astro.config.ts:54`). Astro 7 ships Vite 8 and `@tailwindcss/vite` 4.3.5 accepts `vite ^8`.
5. Node 22.23.4 or later is required. CI and Workers Builds qualify.

Unused or replaceable:

- `remark-toc` and `remark-collapse` (and `remark-collapse.d.ts`): no post has a "Table of contents" heading, so both do nothing.
- `turndown`: only used by `scripts/migrate-ghost.mjs`, a one-off migration script.
- `lodash.kebabcase`: the source of the `c++` collision. A small slugify with explicit cases is simpler.
- `dayjs` and its utc and timezone plugins: `Intl.DateTimeFormat` with `timeZone: "Asia/Seoul"` does the same with no dependency.
- `@pagefind/default-ui` (about 97 KB of JS on `/search`): replaceable by the Pagefind JS API.
- `@typescript-eslint/parser` looks unused but `eslint-plugin-astro` picks it up for TypeScript inside `.astro` files. Keep.

## 2. Build and correctness

| Command                             | Result                                                                                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`    | pass                                                                                                                                                    |
| `astro check` (part of `pnpm build`) | 58 files, 0 errors, 0 warnings, 0 hints                                                                                                                |
| `pnpm build`                        | pass, 126 pages, Pagefind indexes 36                                                                                                                    |
| `pnpm lint`                         | pass                                                                                                                                                    |
| `pnpm format:check`                 | **fail** on 28 files: 21 posts plus `Breadcrumb.astro`, `Giscus.astro`, `Layout.astro`, `PostDetails.astro`, `llms.txt.ts`, `robots.txt.ts`, `global.css` |

Other build findings:

- `build` ends with `cp -r dist/pagefind public/`. `cp -r` merges and never deletes, so the local `public/pagefind` has grown to 327 files (5.3 MB) while a fresh index is 54 files (1.1 MB), and every local build copies the stale files back into `dist`. `public/pagefind` is ignored and not tracked, so nothing is committed. The copy step should go.
- Generated OG images download fonts from `fonts.googleapis.com` during the build (`src/utils/loadGoogleFont.ts`), so the build depends on the network and on the shape of Google's CSS response.
- The Pagefind index is forced to English (`--force-language en`). That is deliberate (one index for mixed Korean and English posts) and should stay.

## 3. Content health

### Links

Internal: no missing pages or assets across the 126 built pages. Ghost-era footnotes are written as `[\[1\]](#fn1)` and `[↩︎](#fnref1)` with no matching ids, so 36 in-page links go nowhere: `where-vim-came-from` (32: `#fn1` to `#fn16` and `#fnref1` to `#fnref16`) and `building-an-inclusive-code-review-culture` (4). They should become Markdown footnotes (`[^1]`).

External: 277 unique URLs checked (GET, redirects followed, 20 s timeout). 263 answer 200.

| Status              | URL                                                                   | Post                                    | Fix                                                        |
| ------------------- | --------------------------------------------------------------------- | --------------------------------------- | ---------------------------------------------------------- |
| 404                 | `gist.github.com/devkoriel/9bf04f39...%EC%97%90%EC%84%9C`             | mattermost-slack-alternative            | the autolink ate "에서"; wrap the URL in `<...>`           |
| 404                 | `gist.github.com/devkoriel/8b789a65...%EC%97%90%EC%84%9C`             | mattermost-slack-alternative            | same                                                       |
| DNS error           | `passwordsgenerator.xn--net-hw8m`                                     | mattermost-slack-alternative            | same, a particle glued to ".net"                           |
| 404                 | `github.com/adriankumpf/tesla_auth%EC%97%90`                          | synology-nas-teslamate-guide            | same, "에"                                                 |
| 403 (image)         | `camo.githubusercontent.com/...` (a YouTube thumbnail)                | tesla-dashcam-nas-backup-teslausb-guide | broken hotlinked image with no alt; use a plain video link |
| 410                 | `bell-labs.com/usr/dmr/www/qed.html`                                  | where-vim-came-from                     | Wayback Machine link                                       |
| 404                 | `insights.stackoverflow.com/survey/2018/`                             | where-vim-came-from                     | `survey.stackoverflow.co/2018`                             |
| DNS error           | `roguelife.org/~fujita/...`                                           | where-vim-came-from                     | Wayback Machine link                                       |
| moved, page gone    | `eecs.qmul.ac.uk/~gc/history/`                                        | where-vim-came-from                     | Wayback Machine link                                       |
| 404                 | `specifications.freedesktop.org/menu-spec/menu-spec-1.0.html`         | how-to-create-desktop-launcher-in-ubuntu | current spec URL                                          |

Blocking bots but alive (leave as is): kr.godaddy.com (403), blog.plaid.com (403), gmarket (403), groklaw.net (403), chroniclelabs.org (429).

### Images

- `public/images/blog` holds 69 files. 35 are referenced (inline or as `ogImage`) and none is missing.
- 34 files are not referenced anywhere (38 MB): the full-size JPEG and PNG originals of images that are used as WebP, plus `play.png` and `play.webp`. They go up to 4032x3024 and 3.3 MB each, and several `.png` files actually hold JPEG data. They ship with every deploy and are public.
- The WebP versions in use carry no metadata.
- Every referenced inline image is WebP and at most 720 px wide.
- Alt text: 7 images have none (`run-code-without-any-compilers-or-interpreter` 2, its Golang follow-up 2, `think-50-minutes-code-10-minutes` 2, the broken camo image 1). 13 use a file name as alt, e.g. `Screen-Shot-2018-06-14-at-6.20.10-PM` and `code-review-github@2x@2x`.

### Frontmatter

- All 36 posts have `title`, `pubDatetime` and `description`. None is a draft. `lang` matches the body language on all 36, and `<html lang>` follows it.
- Descriptions: 27 are Ghost excerpts (top finding 6). The 9 written in 2026 are good.
- Tags: 4 posts have none and fall back to `others` (`aws-lightsail-ghost-blog-1`, `-2`, `-3`, `mattermost-slack-alternative`).
- `ogImage`: 15 posts hotlink Unsplash photos (2000 px JPEGs), so they get no generated card and depend on Unsplash. 3 point at local WebP files.
- `featured` is in the schema but no post sets it, so the home page "Featured" section never renders.

### Ghost leftovers in post bodies

- `# ` headings inside the body, so those pages have several H1s: `mattermost-slack-alternative` 16, `run-code-without-any-compilers-or-interpreter` 5, `udp-tcp-communication-example` 4, and 1 each in `aws-lightsail-ghost-blog-3`, `fibonacci-sequence-with-fork`, `synology-nas-teslamate-guide`.
- Backslash-escaped Markdown that shows up literally: `where-vim-came-from` 32, `aws-lightsail-ghost-blog-2` 4, `building-an-inclusive-code-review-culture` 4, `mattermost-slack-alternative` 2.
- Dash lines left from Ghost: `aws-lightsail-ghost-blog-2` 6, `gcc-gpp-version-management` 1.

Correction (2026-12-14, while planning): the three findings above came from a scan that did not skip code blocks. The `# ` lines are shell and YAML comments inside code, and each of those posts renders exactly one `<h1>`. The escapes that show are the Ghost footnote links in `where-vim-came-from` and `building-an-inclusive-code-review-culture` (see below); the rest are inside code and render correctly. The dash lines are certbot and update-alternatives output inside code. Only the footnotes need a fix.
- `http://` links: `where-vim-came-from` 7, `think-50-minutes-code-10-minutes` 1.
- 22 of 195 code blocks have no language (`mattermost-slack-alternative` 18, `json-resume-pdf-automation` 3, `how-i-use-claude-code` 1).
- `aws-lightsail-ghost-blog-2` still mentions the old `blog.koriel.kr/ghost/` admin path (as history, fine).

### Tags

- Collisions through `lodash.kebabcase`: `c++` and `c` share `/tags/c`, `c++11` gives `/tags/c-11`, `modern-c++` gives `/tags/modern-c`.
- Near duplicates: `go` and `golang`; `synology`, `synology-nas` and `nas`; `telegram` and `telegrambot`; `lambda` and `aws-lambda`; `api-gateway` and `aws-api-gateway`; `culture`, `corporate-culture` and `engineering-culture`.
- Korean tags used by two posts only: `생각`, `개발-방법`, `개발-습관`, `노트-정리`, `주한미군`, `동두천`, `보산역`.
- Every tag rename changes a `/tags/...` URL, so a cleanup needs redirects.

### Reading time

`reading-time` counts each Hangul syllable as one word at 200 words per minute (480 syllables are counted as 480 words). Korean readers get through several hundred syllables a minute, so Korean posts show roughly 2 to 3 times the real reading time.

## 4. Repo hygiene

- Not a problem: `public/pagefind` is ignored and untracked (see section 2 for the copy step).
- AstroPaper leftovers:
  - `package.json` name `astro-paper` and version `5.5.1`.
  - `README.md` is the template README (Docker commands, links to demo posts that do not exist here).
  - `public/astropaper-og.jpg` is the live social image of every non-post page.
  - `public/favicon.svg` is the stock Astro logo and is not linked from `<head>`.
  - `public/toggle-theme.js` is dead; the same logic is inlined in `Layout.astro`.
  - `tsconfig.json` sets `jsx: react-jsx` and `jsxImportSource: react` with no React installed.
  - `.dockerignore` with no Dockerfile.
  - The `/og.png` route is generated but never referenced, because `SITE.ogImage` is set.
  - 88 lines of commented-out code in `src/utils/og-templates/post.js`.
  - A dead `<h1 slot="title">` in `src/pages/tags/[tag]/[...page].astro:41`.
- The favicon PNGs are the author's headshot, the same as on koriel.kr. Keep them.
- Stale: `scripts/migrate-ghost.mjs` reads `../../blog.koriel.kr-migration/ghost-export.json`, a one-off that has done its job. Empty untracked `public/assets/` directory.
- Docs drift: `CLAUDE.md` says Astro 5.16 (it is 5.18.2) and `.claude/rules/ci.md` says `pnpm/action-setup@v4` (it is v6). There is no `AGENTS.md`, so Codex sees none of the repo rules.
- `LICENSE` is AstroPaper's MIT notice (Sat Naing, 2023). Keep it, since MIT requires it for the theme code. The posts have no stated license and the footer says "All rights reserved".
- Facts that disagree: the JSON-LD `jobTitle` is "Senior Site Reliability Engineer" (`Layout.astro:63`, `index.astro:32`), while the résumé data, `about.md`, `llms.txt` and `ai.txt` all say DevOps Engineer at Chronicle Labs.
- `site.webmanifest` names the site "Koriel's Blog" while the site title is "devkoriel".

## 5. SEO and meta

- **Trailing slashes (P0).** `wrangler.toml` uses `html_handling = "drop-trailing-slash"`, so `/posts/x` is the live URL and `/posts/x/` gets a 307. Astro builds in `directory` format, so `Astro.url.pathname` ends in `/` and everything derived from it does too: canonical, `og:url`, JSON-LD `url` and `@id`, sitemap, RSS links, breadcrumbs, tag links (`Tag.astro:15`), the "All Posts" button (`index.astro:126`). The Ghost-era redirects for unchanged slugs chain a 301 into a 307, and Ghost URLs typed without the slash return 404. Giscus maps threads by pathname and the 3 existing discussions are keyed without a slash (`posts/how-i-use-claude-code`), so the fix is to emit slashless URLs everywhere, not to change the served URL.
- **Social image (P0).** Every non-post page uses the AstroPaper screenshot. Posts without `ogImage` get a generated card in the stock AstroPaper style.
- JSON-LD: posts are `TechArticle` with a `headline` that includes " | devkoriel" and the Ghost excerpt as `description`. No `BlogPosting`, no `isPartOf` Blog, and no `BreadcrumbList` on posts (only the list pages have one). `publisher` is a Person. `jobTitle` is wrong (section 4). The `WebSite` entry with `SearchAction` on the home page is fine.
- Titles: paginated pages repeat their title ("Posts | devkoriel" six times, and page 2 of each paginated tag).
- RSS: description only, no full content or images. `<author>` holds a name where RSS 2.0 expects an email (`dc:creator` fits). No `atom:link rel="self"` although the namespace is declared. No `<language>`. `pubDate` uses `modDatetime` when present.
- Every page sends `<link rel="prefetch">` for `/llms.txt` and `/ai.txt` (`Layout.astro:107-108`): two wasted requests per visit, and crawlers do not follow prefetch hints.
- `<meta name="viewport" content="width=device-width">` lacks `initial-scale=1` (`Layout.astro:90`). `<meta name="title">` is redundant.
- `robots.txt` allows everything and points at the sitemap. `llms.txt` and `ai.txt` are fine.

## 6. Performance and accessibility

Current Lighthouse (CI on `main`, median of 3 runs, simulated throttling, local static server): 122 of 125 pages score 100 in all four categories on both desktop and mobile. `run-code-without-any-compilers-or-interpreter` and its Golang follow-up score 99 on performance (desktop and mobile), and `prefer-const-enum-inline-over-define` 99 on mobile. The redesign has to hold this.

- JS on every page: Astro's `ClientRouter` (15.4 KB, 5.4 KB gzip) plus inline theme, progress bar, heading link, copy button and back-to-top scripts. `/search` adds the Pagefind default UI (about 97 KB).
- CSS: one render-blocking stylesheet, 50.7 KB (9.5 KB gzip). Every `transition:name` adds an inline `<style>` of about 2.3 KB, so `where-vim-came-from` carries about 21.7 KB of inline CSS, mostly view transition names for its tags.
- Fonts: the Geist latin file is preloaded. Korean has no web font (top finding 5).
- Line length: the article column is 736 px at 16 px, about 90 Latin characters per line (65 to 75 is comfortable).
- No `prefers-reduced-motion` handling anywhere; `scroll-behavior: smooth` is always on.
- Code blocks use one dark theme in light mode too, with a CSS override to lift comment contrast.
- Theme toggle: its `aria-label` becomes "light" or "dark" (a state, not a name). An OS theme change overrides a choice the reader made (`Layout.astro:216`).
- Heading anchors and copy buttons are added by client-side JS, so they do not exist without JS.
- Good already: images carry width and height (no layout shift), the first post image is eager with `fetchpriority="high"`, there is a skip link, and focus outlines are visible.

## 7. Security and headers

Live response headers on 2026-12-14 (HTML, `/_astro/*`, images, Pagefind, RSS):

| Header                                                                                         | Today                                                                    | Source                               |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------ |
| Strict-Transport-Security                                                                      | `max-age=15552000; includeSubDomains; preload`                           | Cloudflare zone setting              |
| X-Content-Type-Options                                                                         | `nosniff`                                                                | Cloudflare zone setting              |
| Cache-Control                                                                                  | `public, max-age=0, must-revalidate` on everything, hashed assets included | Workers static assets default        |
| Content-Security-Policy, Referrer-Policy, Permissions-Policy, X-Frame-Options or `frame-ancestors` | absent                                                                |                                      |

- `public/_headers` only sets `text/plain; charset=utf-8` on three text files.
- Hashed `/_astro/*` files should be `public, max-age=31536000, immutable`. Images and fonts can be long-lived. HTML, feeds and the unhashed Pagefind entry files should stay short.
- A CSP has to allow Giscus (`giscus.app` script and frame), the Cloudflare Web Analytics beacon that the edge injects (`static.cloudflareinsights.com` script, `cloudflareinsights.com` connect), Pagefind's WebAssembly (`'wasm-unsafe-eval'`) and the inline theme script (by hash). Ship it as `Content-Security-Policy-Report-Only` first.
- `wrangler.toml`: `compatibility_date = "2025-01-01"`. `workers_dev = true` asks for a second public copy at `blog-koriel-kr.dev-koriel.workers.dev`. That hostname did not resolve from here, so the file and the dashboard disagree. `workers_dev = false` with `preview_urls = true` turns that copy off and keeps PR previews (without an explicit `preview_urls`, it follows `workers_dev`). The custom domain lives in the dashboard, not in `wrangler.toml`.
- Analytics: the Web Analytics beacon is injected at the edge (its token shows in the live HTML for browser requests). The `PUBLIC_CF_ANALYTICS_TOKEN` path in `Layout.astro` is unused and would count every visit twice if someone set it.
- Privacy: the unreferenced originals (section 3). Deleting them from the tree stops serving them. Removing them from git history needs a history rewrite and a force push on a public repo.

## 8. CI/CD

- **Deploys and previews already exist.** Cloudflare Workers Builds (the Git integration set up in the dashboard) deploys `main` and uploads a preview version for every PR branch. It posts the preview URL and a branch alias in a PR comment and reports a "Workers Builds: blog-koriel-kr" check. A GitHub Actions deploy workflow would deploy twice, so keep Workers Builds and document it.
- `lighthouse.yml`:
  - `permissions: contents: write, pull-requests: write` at workflow level (lines 13 to 15), so the build and Lighthouse jobs get write tokens they do not need.
  - `marocchino/sticky-pull-request-comment@v3` is the only third-party action not pinned to a digest (line 259), and it runs with `pull-requests: write`.
  - `npm install -g @lhci/cli serve` installs whatever is latest on each run (line 63).
  - No `timeout-minutes` on any job.
  - No lint or format job. `astro check` only runs inside `build`.
  - The `main` scan takes about 70 minutes (125 pages, 3 runs, 2 presets), and the next merge cancels it.
- Renovate: the config is reasonable (non-major automerge, digest pinning, lockfile maintenance, `platformAutomerge: false`). The `@shikijs/transformers < 4` hold goes away with Astro 7. Nine PRs are open: #58, #72, #74, #75 and #78 are covered by the upgrade, #80 (Astro 7) is replaced by doing the migration properly, and #76 (Node 26), #77 (pnpm 12) and #79 (TypeScript 7) need decisions.

## Needs a decision

1. **Slashless URLs.** Emit `/posts/x` everywhere (canonical, sitemap, links) to match what Cloudflare already serves. No served URL changes. Recommended.
2. **Unreferenced originals.** Delete the 34 files (38 MB). Their URLs stop working; nothing links to them. Purging them from git history is a separate, explicit step on a public repo.
3. **Tag cleanup.** Merge near duplicates and give `c++` its own slug (e.g. `/tags/cpp`), with redirects for every old tag URL. Or fix only the collision.
4. **OG images.** Generate a branded card for every post and stop hotlinking Unsplash (15 posts), or keep the per-post images.
5. **Descriptions.** Rewrite the 27 Ghost excerpts as one or two sentence summaries in each post's language. Frontmatter only, no post bodies.
6. **Toolchain.** Hold TypeScript 7 (blocked by `@astrojs/check`). pnpm 12 and Node 26: now or in a later round.
7. **Cloudflare.** `workers_dev = false` plus `preview_urls = true`. It takes effect on the first `main` deploy after the merge.
