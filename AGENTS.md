# AGENTS.md

The guide to this repository for any agent. `README.md` has the details for people: writing a post, URLs and redirects, deploys, the CSP, Lighthouse CI and Renovate. This file adds the map, the commands, the rules, the tests and the traps.

## Map

```text
src/
  config.ts           SITE: address, author, posts per page, scheduled post margin, time zone
  content.config.ts   the frontmatter schema of a post
  data/blog/          the posts, one Markdown file each; the file name is the URL
  data/tag-groups.ts  the sections of the tags page
  pages/              home, /posts, /posts/<id> and its card index.png, /tags, /archives,
                      /about (Markdown), /search, 404, rss.xml, llms.txt, ai.txt,
                      robots.txt, og.png; @astrojs/sitemap writes sitemap-index.xml
  layouts/            Layout.astro (head, theme script), PostDetails.astro, AboutLayout.astro
  components/         Astro components, no UI framework
  markdown/           remark and rehype plugins and Shiki transformers; plugins.ts lists them in order
  scripts/            browser code: theme, post (contents, copy buttons), giscus, and search,
                      which loads when its dialog first opens; theme-init.js is inlined in the head
  styles/             global.css (the tokens in @theme, base styles), prose.css (post bodies),
                      fallback-fonts.css (stand-ins fitted to Geist)
  utils/              posts, tags, dates, the feed, related posts, structured data, URLs, og/ (cards)
  assets/             icons, images, the fonts of the social cards and their licenses
public/               served as is: _headers, _redirects, favicons, site.webmanifest, images/blog/
scripts/              fit-stand-in-fonts.mjs, list-site-urls.mjs, lighthouse-report.mjs
tests/
  unit/, content/     Vitest project "unit" (pnpm test)
  dist/               Vitest project "dist" (pnpm test:dist), which reads dist/
  e2e/                Playwright projects "e2e" and "screens"
  fixtures/           legacy-urls.txt, the URLs that must keep working, and
                      legacy-feed-guids.txt, the guids that feed readers hold
docs/superpowers/     the spec and the plan of the 2026 redesign
.github/workflows/    ci.yml (checks), lighthouse.yml (scores, badges, pull request comment)
```

## Commands

On Jinsoo's Mac mini, pnpm exists only under asdf's nodejs 25.6.1. Run `ASDF_NODEJS_VERSION=25.6.1 pnpm <command>`, and push with `ASDF_NODEJS_VERSION=25.6.1 git push`, because the pre-push hook runs pnpm. CI and Workers Builds take Node 24 from `.node-version` and pnpm 10.30.1 from `packageManager`.

| Command                                     | Use                                                                                                                  |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `pnpm build`                                | `astro check`, `astro build --force`, then Pagefind. Run it before `test:dist` and `test:e2e`.                       |
| `pnpm preview`                              | `wrangler dev` on port 8788, with `_headers`, `_redirects` and `html_handling` applied as in production.             |
| `pnpm lint`, `pnpm format:check`            | ESLint and Prettier.                                                                                                 |
| `pnpm test`                                 | Vitest project "unit": `tests/unit` and `tests/content`.                                                             |
| `pnpm test:dist`                            | Vitest project "dist": `tests/dist`, on the last build.                                                              |
| `pnpm test:e2e`                             | Playwright in Chrome against `pnpm preview`. It starts the server, or reuses a running one outside CI.               |
| `pnpm test:screens`                         | Screenshots in `test-results/screens/` for a person to look at. No assertions.                                       |
| `node scripts/fit-stand-in-fonts.mjs arial` | Refits the stand-in fonts and prints them as CSS for `fallback-fonts.css`. Needs a build and `pnpm preview` running. |
| `node scripts/list-site-urls.mjs`           | Prints every URL of the build and the sources of the redirects.                                                      |

Before calling a change done: `pnpm lint && pnpm format:check && pnpm build && pnpm test && pnpm test:dist && pnpm test:e2e`.

## Rules

- Lighthouse 100 in all four categories on every page, on desktop and mobile. CI fails a median run under 95 for performance or under 100 for the rest. Each page ships at most 4096 bytes of JS gzip, the search chunk and Giscus aside, and at most 12288 bytes of CSS (`tests/dist/budget.test.ts`).
- Images are WebP in `public/images/blog/`, at most 720 px wide (1200 for a social card), at quality 70 to 75, resized with sharp before the commit. Astro does not process `public/`. `rehypeLazyImages` gives the first image of a post `loading="eager"` and `fetchpriority="high"` and the rest `loading="lazy"`: never make the first one lazy, and never write `loading` in a post. A post that opens with an image, within its first 100 characters, also gets a preload link for it (`src/utils/lead-image.ts`).
- `pubDatetime` is the actual current time in UTC when the post is written, never a time in the future or a rounded one. A build drops a post dated more than 15 minutes ahead.
- URLs never break. Every URL in `tests/fixtures/legacy-urls.txt` answers 200, or one 301 to a 200. URLs the site emits have no trailing slash; only the root keeps it. Retiring a URL needs Jinsoo's approval, a 301 in `public/_redirects` written with and without the slash, and its line in the fixture, in the same commit (README, "URLs and redirects"). Feed guids never change: each is the post's URL with the old slash, as an id rather than a link (`tests/fixtures/legacy-feed-guids.txt`).
- Tokens only. Colors are the tokens in `@theme` in `src/styles/global.css`, and Tailwind's own palette is off. Components use token colors and no `dark:` variants, so the `prefers-color-scheme` fallback works without JS. Spacing comes in 4 px steps, hairlines are 1 px in `line`, the radius is 6 px, and only the search dialog has a shadow. The accent color is for links, the focus ring, the progress bar, the active contents item and the current nav item.
- A post title carries `view-transition-name: post-<id>` in the lists and in the post header, and the title morphs between them. Keep the `post-` prefix: ids such as `10-years-as-a-developer-part-1` start with a digit and are not valid names alone. A page may use each name once. No `ClientRouter` and no `transition:*` directives, and `@view-transition` lives only inside `prefers-reduced-motion: no-preference`.
- UI copy is plain English in the author's voice: no em or en dashes, no emojis, no exclamation marks. English UI text on a Korean page sits in an element with `lang="en"`. Posts are mostly Korean (`lang: ko`), with technical terms in English.
- No layout shift: nothing that JS fills in may change the size of an element already in the layout. The stand-ins in `fallback-fonts.css` take the room that Geist will take. When `tests/e2e/fonts.spec.ts` reports one as off, refit them with `scripts/fit-stand-in-fonts.mjs`.
- A new third party needs its origin in `astro.config.ts` and in `REQUIRED_SOURCES` in `tests/dist/csp.test.ts`, and an `is:inline` script needs its hash in `scriptDirective.hashes` (README, "Content Security Policy").
- No `console.log` in `src`, and no localhost URLs in posts.
- Small conventional commits. Never push, deploy, open or merge a pull request, or change Cloudflare settings without Jinsoo's yes, and never bypass a hook.

## Tests

| Suite                       | Command             | What it covers                                                                                                                                                                                                                                                                 |
| --------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tests/unit`                | `pnpm test`         | The helpers in `src/utils`, the Markdown plugins, search, social cards, the tokens, and the stand-in font CSS and its fitting script.                                                                                                                                          |
| `tests/content`             | `pnpm test`         | Every post and image: frontmatter (description length, dates left over from Ghost, local social cards), the bodies (no H1, code languages, alt text, empty sections, URLs that swallow a Hangul particle), tags and tag groups, and image files (WebP, width, used by a post). |
| `tests/dist`                | `pnpm test:dist`    | The build: pages and posts, their order, SEO (canonical URLs, JSON-LD), the feed, social cards, URLs (no trailing slash, every link resolves, the sitemap), the CSP element and the script hashes, and the budgets.                                                            |
| `tests/e2e`                 | `pnpm test:e2e`     | Chrome against `pnpm preview`: pages, posts, prose, search, theme, the stand-in fonts, layout shifts, headers and caching, the legacy URLs and redirects, and axe (WCAG 2.2 AA) in both themes.                                                                                |
| `tests/e2e/screens.spec.ts` | `pnpm test:screens` | Screenshots for review, with no assertions.                                                                                                                                                                                                                                    |

`tests/e2e/fixtures.ts` fails a test on any console error, page error or CSP violation, and it stubs Giscus and Cloudflare's analytics beacon. A test that expects an error says so with `test.use({ allowConsoleErrors: [...] })`.

## Gotchas

- Astro 7 runs remark and rehype plugins only through `markdown.processor: unified({ remarkPlugins, rehypePlugins })`, with the lists in `src/markdown/plugins.ts`. Shiki is configured beside the processor, as `markdown.shikiConfig`, not inside it.
- Astro caches rendered Markdown by the post and the parts of the config it can serialise. Plugin functions are not among them, so `pnpm build` passes `--force`. After editing a plugin, restart the dev server with `pnpm dev --force`.
- `package.json` has `"type": "module"`, so a CommonJS config needs the `.cjs` extension, as `lighthouserc.cjs` has.
- `pnpm preview` is `wrangler dev`, which applies `_headers`, `_redirects` and `html_handling` as production does. `astro dev` and `astro preview` apply none of them, and `astro dev` writes no CSP.
- While `pnpm preview` runs, wrangler keeps a bundle in `.wrangler/tmp`, and ESLint reads it. Stop the server before `pnpm lint`; wrangler deletes the bundle when it stops.
- `pnpm format:check` covers only the paths that `.prettierignore` lets through. Check the others, such as `tests/`, `scripts/` and this file, with `pnpm exec prettier --check --ignore-path /dev/null <paths>`.
- Every build prints Astro's warning that Shiki's inline styles do not suit a CSP. That is expected: `style-src` allows `'unsafe-inline'` for them.
- The `@view-transition` opt-in is an inline style in the head of `Layout.astro`, not a rule in `global.css`. Chrome reads it from the styles a page has when it first resolves them, and that can be before the style sheet arrives. When the opt-in was in the sheet, a slow load skipped the title morph and threw "Transition was aborted because of invalid state. ViewTransition opt-in disabled", which failed e2e on CI. The test "when the style sheet arrives late" in `tests/e2e/pages.spec.ts` holds the sheet back to catch that.
- Pagefind searches in a Web Worker, which the page's policy does not govern. When the worker cannot start, Pagefind searches on the page, and that needs `'wasm-unsafe-eval'`.
- `packageManager` in `package.json` sets the pnpm version for CI and Workers Builds. `pnpm/action-setup` reads it, and giving the action a `version` input as well is an error.
- `lhci collect` writes no `manifest.json`. `lhci upload` with the filesystem target does, and the report script and the badges read it.
- `actions/upload-artifact` skips dot directories such as `.lighthouseci` unless `include-hidden-files: true` is set.
- The Lighthouse run on `main` scans every page and takes about 42 minutes. A later push to `main` cancels it, so after several merges watch only the last run.
- A pull request's Lighthouse run tests eight URLs, listed in `lighthouse.yml`: the home page, about, search, tags, the post list, and an image-heavy, a text-heavy and a code-heavy post. The list is a heredoc whose lines `sed` trims, and `serve` takes its port with `-l`, not `-p`.
- `lighthouserc.cjs` simulates throttling, which keeps scores steady between runs, and skips `uses-http2` and `redirects-http`, which a local server cannot pass.
