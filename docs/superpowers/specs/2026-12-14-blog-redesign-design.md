# blog.koriel.kr redesign 2026: design

Status: direction and all open decisions settled with Jinsoo on 2026-12-14 (see "Decided by Jinsoo"). Findings that motivate this work are in `AUDIT.md`.

## Why

The site is stock AstroPaper with a GitHub-like palette. It reads as a template: the social image of every non-post page is AstroPaper's own screenshot, and Korean typography was never tuned (words break mid-word, Hangul renders in whatever font the OS has, reading time is inflated).

Most readers arrive from search on a single post and read long Korean prose with code. A second audience (peers, recruiters) checks the author through the home page, about page and career posts.

Success means the site looks like it belongs to its author and sits naturally next to koriel.kr, reads better in Korean and English, keeps Lighthouse at 100, and stays cheap to maintain.

## Goals

1. One visual system, with light and dark themes designed together.
2. Better long-form reading: measure, Korean line breaking, code blocks that match the theme, a table of contents, real footnotes.
3. Lighter than today: less JS per page and no client-side router.
4. Every existing URL keeps working.
5. Fix the `AUDIT.md` findings that belong to this round (maintenance scope below).

## Non-goals

- New posts, or rewriting post bodies beyond the formatting problems listed in `AUDIT.md`.
- Changing the comment system (Giscus stays), analytics or hosting.
- A CMS, i18n routing or a new URL structure.

## Anti-goals (a failure even if everything works)

- The home page or the long code post below Lighthouse 100 in any category, in either theme or preset.
- Any URL that serves today returning 404 after the change.
- A generic template look, or decoration that slows reading (glass, blobs, gradients behind text).
- A JS framework or client router for navigation.

## Constraints

- Static Astro output on Cloudflare Workers static assets, deployed by Workers Builds (`main` and PR previews). No GitHub Actions deploy.
- `html_handling = "drop-trailing-slash"`: served URLs have no trailing slash, and slashed ones get a 307.
- Pagination stays at 6 posts per page so `/posts/2` to `/posts/6` and every tag page 2 keep existing. The home page list is not paginated and can show more.
- Giscus discussions are keyed by the slashless pathname (`posts/<slug>`).
- Pagefind stays, with one index and `--force-language en`.
- WCAG 2.2 AA, keyboard access, reduced motion respected.
- Copy that the build emits follows the author's voice: plain words, no em dashes.
- Toolchain after the upgrade: Astro 7, Tailwind CSS 4, pnpm 10, Node 24, TypeScript 6.

## Approaches considered

Visual direction:

| Option                                    | Trade-off                                                                                                         | Verdict  |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------- |
| Terminal look (mono body, prompts)        | Strong identity and close to koriel.kr's terminal window, but monospace body text slows long Korean reading       | rejected |
| koriel.kr's glass and color blobs         | Brand continuity, but it fights long reading, costs paint time and risks contrast                                 | rejected |
| Magazine with image cards or a bento grid | Lively home page, but most posts have no images of their own and 15 depend on Unsplash hotlinks                   | rejected |
| Quiet technical editorial                 | Reading first; identity comes from a monospace metadata layer and koriel.kr's ink colors, blue accent and dot grid | chosen   |

Navigation and motion:

| Option                                 | Trade-off                                                                                        | Verdict  |
| -------------------------------------- | ------------------------------------------------------------------------------------------------ | -------- |
| Astro `ClientRouter` (today)           | SPA-like transitions, but 15 KB of JS per page, inline CSS per transition name, re-run scripts   | replaced |
| Native cross-document View Transitions | No JS; Chromium and Safari 18.2+ animate, other browsers navigate normally                       | chosen   |

Search:

| Option                             | Trade-off                                                            | Verdict  |
| ---------------------------------- | -------------------------------------------------------------------- | -------- |
| Pagefind default UI (today)        | Ready-made, but about 97 KB of JS and styling that fights the theme  | replaced |
| Pagefind JS API behind a ⌘K dialog | Small custom UI loaded on demand that matches the theme              | chosen   |

Code highlighting:

| Option                              | Trade-off                                      | Verdict  |
| ----------------------------------- | ---------------------------------------------- | -------- |
| One dark Shiki theme (today)        | Simple, but dark blocks sit on light pages     | replaced |
| Shiki dual themes via CSS variables | Matches both modes, at the cost of larger HTML | chosen   |

## Design system

### Color

Tokens live in Tailwind 4 `@theme` and switch on `html[data-theme]`. The initial theme follows `prefers-color-scheme` until the reader picks one; an explicit pick is stored and wins over later OS changes.

| Token     | Light     | Dark      | Use                                      |
| --------- | --------- | --------- | ---------------------------------------- |
| `bg`      | `#fbfbfa` | `#0c0e13` | page                                     |
| `surface` | `#f3f3f1` | `#13161d` | code blocks, cards, dialog               |
| `line`    | `#e1e1dc` | `#262b35` | hairlines and borders                    |
| `ink`     | `#1f2328` | `#e6edf3` | body text and headings                   |
| `ink-2`   | `#424a53` | `#c3ccd6` | secondary text (descriptions, captions)  |
| `muted`   | `#59636e` | `#9ba5b1` | metadata                                 |
| `accent`  | `#0550ae` | `#79c0ff` | links, focus ring, progress, active item |
| `green`   | `#116329` | `#56d364` | tip callout, diff added                  |
| `yellow`  | `#7d4e00` | `#e3b341` | warning callout                          |
| `red`     | `#a40e26` | `#ff7b72` | caution callout, diff removed            |

`ink`, `muted`, `accent` and the three signal colors come from koriel.kr. Every text pair is at least 5.5:1 on both `bg` and `surface` (the lowest is `muted` on `surface` in light, 5.50:1). The accent is reserved for links, the focus ring, the progress bar, the active TOC item and the current nav item.

### Typography

- Latin text and UI: Geist Variable (kept). Code and all metadata: Geist Mono Variable (kept). Both are already self-hosted through fontsource.
- Hangul: the system stack (Apple SD Gothic Neo, Malgun Gothic, Noto Sans KR, then sans-serif) placed after Geist. Pretendard was measured and dropped: its dynamic subset would add 330 to 480 KB of font files to a Korean post (13 to 18 chunks of about 31 KB for `synology-nas-teslamate-guide`, `json-resume-pdf-automation`, `how-i-use-claude-code` and `where-vim-came-from`), several times the rest of the page.
- Korean line breaking: `word-break: keep-all` plus `overflow-wrap: anywhere` on prose, titles and descriptions.
- Line height: 1.75 for `:lang(ko)`, 1.65 for `:lang(en)`.
- `text-wrap: balance` on headings, `text-wrap: pretty` on paragraphs.
- Scale: display `clamp(2.25rem, 1.6rem + 2.6vw, 3.5rem)`, post title `clamp(2rem, 1.5rem + 2vw, 3rem)`, h2 1.5rem, h3 1.2rem, body 1.0625rem, small 0.875rem, mono metadata 0.8125rem, code 0.875rem. Titles weight 650 with tight tracking.
- Measure: a 68ch article column, about 37 Hangul syllables per line.

### Space, lines and surfaces

- 4 px base unit. Sections are separated by whitespace and 1 px hairlines in `line`, not boxes.
- Radius 6 px for code blocks, cards and the dialog. No shadows except the search dialog.
- Dot grid motif from koriel.kr (CSS radial-gradient dots with a fading mask), used only behind the home intro and on social cards.

### Motion

- `@view-transition { navigation: auto; }` inside `@media (prefers-reduced-motion: no-preference)`. A 150 to 200 ms root cross-fade, and the post title morphs from the list row into the post header through a per-post `view-transition-name`.
- Reading progress: a 2 px bar driven by a CSS scroll-driven animation. Browsers without support show no bar.
- No smooth scrolling under reduced motion. No other animation.

## Pages

Header (all pages): the `devkoriel` wordmark in Geist Mono, nav (Posts, Tags, Archive, About), a search button showing the ⌘K or Ctrl K hint, and the theme toggle. On narrow screens the nav moves to a second row or a simple menu; the search and theme buttons stay visible.

```
devkoriel                    Posts  Tags  Archive  About   ⌘K  ◐
```

Home: the existing H1 and intro copy ("jinsoo's dev notes", the intro sentence, social links and RSS) over the dot grid, then up to three featured posts, then the latest posts grouped by year, then a link to all posts.

```
jinsoo's dev notes
DevOps, Kubernetes, Web3, and infrastructure engineering notes by
Jinsoo Heo. Currently building oracle infrastructure at Chronicle.
GitHub  X  LinkedIn  Telegram  Mail  RSS

FEATURED
[ title / two-line description / date · N min · #tag ]  x 2 to 3

2026 ─────────────────────────────────────────────────────────
02-22  LinkedIn 프로필을 PDF 이력서로 자동화하기          automation
02-21  나는 Claude Code를 어떻게 쓰고 있을까?             ai
                                                   All posts →
```

Posts (`/posts`, `/posts/2` to `/posts/6`): rows with title, description and a mono meta line; pagination restyled, same URLs.

Post (`/posts/<slug>`):

```
━━━ reading progress
        AUTOMATION  GITHUB-ACTIONS            (mono tag kicker)
        Post title, balanced
        description as a muted standfirst
        2026-02-22 · updated 03-01 · 12 min · 한국어

  68ch article column                          ON THIS PAGE
  ...                                          01  First section
  ┌ resume.json ─────────────── json  copy ┐   02  Second  ◂ active
  │ follows the page theme                  │
  └─────────────────────────────────────────┘
  callouts, figures with captions, footnotes

  ← previous                                        next →
  Related: 3 posts by shared tags
  Share · Edit on GitHub
  Comments (Giscus)
```

The TOC sits sticky in the right margin when the viewport leaves room (about 1280 px and up) and becomes a collapsed "On this page" block above the article otherwise. The article column stays centered.

Tags (`/tags`): tags grouped into Infra and DevOps, Languages, Tools, AI, Life and career, and Other, each tag a mono chip with its post count. The group map lives in one data file; tags missing from it fall into Other.

Tag page (`/tags/<tag>` and page 2s): heading with the tag and count, the same rows as Posts.

Archive (`/archives`): year, then month, then compact rows (date and title).

Search (`/search`): the same search component as the dialog, inline, reading `?q=`.

About (`/about`): restyled; the content stays as written.

404: a short message, the search trigger, and the five latest posts.

## Post features

| Feature         | Build time                                                                                  | Runtime                                    |
| --------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------ |
| TOC             | headings (h2, h3) from `render()`                                                           | active item via IntersectionObserver       |
| Heading anchors | anchor link inside each h2 to h4 with an accessible label                                   | none                                       |
| Reading time    | own function: Hangul syllables at 500 per minute, other words at 230 per minute             | none                                       |
| Code blocks     | Shiki dual themes, file name tab (existing transformer), language label, diff and highlight | copy button, present but hidden without JS |
| Callouts        | `> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]` become styled asides       | none                                       |
| Figures         | an image with a Markdown title becomes `figure` and `figcaption`                            | none                                       |
| Footnotes       | GFM footnotes with styled back links                                                        | none                                       |
| Prev and next   | by publish date                                                                             | none                                       |
| Related posts   | three posts ranked by shared tags, then recency                                             | none                                       |
| Comments        | Giscus, lazy as today                                                                        | theme follows the site theme               |

The first content image keeps `loading="eager"` and `fetchpriority="high"`, and the LCP preload logic stays.

No click-to-zoom: 35 of 36 content images are 720 px wide, about the column width, and phones already pinch-zoom. The ten Ghost-era italic captions in `visiting-us-army-cid-korea` become Markdown image titles with the same text, so they render as real captions.

## Dates and order

- Everything that lists posts sorts by `pubDatetime`: home, `/posts`, tag pages, archive, prev and next, the related-posts tie-break, the 404 list, RSS, `llms.txt` and `ai.txt`.
- The post header shows "updated" only when `modDatetime` is at least one day after `pubDatetime`. JSON-LD `dateModified` and `article:modified_time` use `modDatetime` whenever it is set.
- The 18 Ghost bulk-save dates (12 posts at 2018-08-22 08:32, 6 posts on 2023-03-18 between 18:36 and 18:39) are removed from frontmatter.

## Search

⌘K, Ctrl K or `/` opens a modal `dialog` from any page. The first open loads `/pagefind/pagefind.js`; queries are debounced; up to 8 results show title, excerpt with matches marked, and the post's first tag. Arrow keys move, Enter opens, Esc closes, and focus returns to the trigger. Result URLs are emitted without a trailing slash. Loading, empty and error states (including "index not built" in dev) are handled. `/search` keeps working with the same component.

## Social cards and icons

- Social cards (1200 x 630, satori and resvg) for posts and the site, in the dark palette: title up to three lines, mono tags and date, a small headshot with `blog.koriel.kr`, the dot grid, an accent edge.
- Fonts are read from local files at build time, not fetched from Google.
- The site card replaces `astropaper-og.jpg` on every non-post page, and `/astropaper-og.jpg` redirects to `/og.png` so cached cards keep resolving.
- The 15 posts that hotlink Unsplash drop their `ogImage` and get generated cards.
- Favicons stay the headshot set (koriel.kr uses the same). The unused Astro-logo `favicon.svg` goes. `site.webmanifest` takes the name `devkoriel` and the new theme colors.

## Budgets and quality bar

- JS per page at most about 4 KB gzip, not counting the search chunk loaded on demand and Giscus.
- CSS at most about 12 KB gzip.
- Lighthouse 100 in all four categories on `/` and `/posts/modern-cpp-lambda-features` (long, code-heavy), mobile and desktop, light and dark. CI keeps its existing thresholds for every page.
- No layout shift on those pages, no console errors, AA contrast, every control reachable by keyboard with a visible focus ring.
- Screenshots at 360, 768, 1024 and 1440 px of home, a post, tags, archive, search, about and 404, in both themes.

## Maintenance scope

From `AUDIT.md`, done in the same branch as separate commits:

- Astro 7 upgrade (`AUDIT.md` section 1), dependency cleanup, `format:check` passing.
- Slashless URLs everywhere (canonical, `og:url`, JSON-LD, sitemap, RSS, internal links, Pagefind results). `_redirects` targets become slashless and the Ghost-era sources also match without a slash.
- JSON-LD `BlogPosting` with `BreadcrumbList` on posts; RSS with full content and absolute image URLs, `dc:creator`, `atom:link rel="self"` and `<language>`.
- `public/_headers`: long immutable caching for hashed assets, short for HTML and feeds; Referrer-Policy, Permissions-Policy, frame protection, and an enforced CSP. There is no report endpoint (a Worker would change hosting), so the policy is verified with zero console violations on every page type locally and on the PR preview before merge.
- `wrangler.toml` `compatibility_date`, `.node-version`, `packageManager`.
- CI: a check job (lint, format, `astro check`), job-scoped permissions, pinned tool versions and action digests, timeouts. Renovate: drop the shiki hold, hold TypeScript 7, pnpm 12 and Node 26 with reasons.
- Content formatting fixes from `AUDIT.md` section 3, without rewriting post bodies.
- Repo hygiene: dead files, README rewrite, package name and version, docs drift, an `AGENTS.md`.

## Decided by Jinsoo (2026-12-14)

- The direction in this document.
- Defaults: slashless canonical URLs; JSON-LD job title "DevOps Engineer" (from the résumé data); remove `scripts/migrate-ghost.mjs`, turndown, dayjs, lodash.kebabcase, remark-toc and remark-collapse; pin Node 24 and pnpm 10; hold Node 26, pnpm 12 and TypeScript 7; add a CI lint and format job and narrow its permissions.
- Build on the `redesign-2026` branch and review with screenshots (no Stitch round).
- Delete the 34 unreferenced originals from the tree (no history rewrite).
- Tags: give the C++ tags `cpp` slugs and merge near duplicates, with a 301 from every old tag URL (`/tags/<old>` and `/tags/<old>/*`).
- Rewrite the 27 Ghost-excerpt descriptions as one or two sentence summaries in each post's language.
- Generated social cards for the 15 Unsplash posts.
- Featured: `how-i-use-claude-code`, `where-vim-came-from`, `synology-nas-teslamate-guide`.
- Remove the 18 Ghost bulk-save `modDatetime` values.
- Enforce the CSP after testing locally and on the PR preview.
- `workers_dev = false` with `preview_urls = true`.

Calls made by the builder during review: publish-date ordering, the one-day rule for "updated", no zoom, the CID captions, system fonts for Hangul.

## Left to the builder

- Component boundaries and file layout.
- Library or small local plugin for anchors, callouts and figures (prefer a maintained library when it fits).
- How slashless URLs are produced (Astro `trailingSlash`, a URL helper, or both), as long as every emitted URL is slashless and the `dist` layout still serves under `drop-trailing-slash`.
- Fallback font metric tuning for Hangul and Latin within the budgets.
- Which group each existing tag belongs to, and which tag survives each merge.
