# blog.koriel.kr

<p>
  <a href="https://pagespeed.web.dev/report?url=https%3A%2F%2Fblog.koriel.kr%2F&form_factor=desktop">
    <img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdevkoriel%2Fblog-koriel-kr%2Fmain%2Flighthouse-badges.json&query=%24.performance&label=Performance&color=brightgreen&logo=lighthouse&logoColor=white&style=for-the-badge&suffix=%25" alt="Performance" />
    <img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdevkoriel%2Fblog-koriel-kr%2Fmain%2Flighthouse-badges.json&query=%24.accessibility&label=Accessibility&color=brightgreen&logo=lighthouse&logoColor=white&style=for-the-badge&suffix=%25" alt="Accessibility" />
    <img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdevkoriel%2Fblog-koriel-kr%2Fmain%2Flighthouse-badges.json&query=%24.bestPractices&label=Best%20Practices&color=brightgreen&logo=lighthouse&logoColor=white&style=for-the-badge&suffix=%25" alt="Best Practices" />
    <img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdevkoriel%2Fblog-koriel-kr%2Fmain%2Flighthouse-badges.json&query=%24.seo&label=SEO&color=brightgreen&logo=lighthouse&logoColor=white&style=for-the-badge&suffix=%25" alt="SEO" />
  </a>
</p>

The source of [blog.koriel.kr](https://blog.koriel.kr), where Jinsoo Heo writes about DevOps, Kubernetes, Web3 and infrastructure, mostly in Korean.

## Stack

- [Astro](https://astro.build) 7 builds a static site, in TypeScript with strict checks.
- [Tailwind CSS](https://tailwindcss.com) 4. Colors, type and spacing are tokens in `src/styles/global.css`.
- Geist and Geist Mono, self-hosted through Fontsource. Korean text uses the system font.
- [Pagefind](https://pagefind.app) indexes the built pages for search.
- [Giscus](https://giscus.app) keeps the comments in GitHub Discussions.
- Social cards are drawn at build time with Satori and resvg, in Geist and Pretendard.
- Cloudflare Workers serves `dist/` as static assets, and Workers Builds deploys it.
- pnpm 10 and Node 24, pinned by `packageManager` in `package.json` and by `.node-version`.

## Commands

| Command             | What it does                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------- |
| `pnpm install`      | Installs the dependencies.                                                                              |
| `pnpm dev`          | Starts the dev server at `localhost:4321`.                                                              |
| `pnpm build`        | Type-checks, builds the site into `dist/` and indexes it for search.                                    |
| `pnpm preview`      | Serves `dist/` with `wrangler dev` at `localhost:8788`, with the headers and redirects of production.   |
| `pnpm lint`         | Runs ESLint.                                                                                            |
| `pnpm format`       | Formats with Prettier. `pnpm format:check` only checks.                                                 |
| `pnpm test`         | Runs the unit tests and the checks on every post and image.                                             |
| `pnpm test:dist`    | Checks the built site. Run `pnpm build` first.                                                          |
| `pnpm test:e2e`     | Runs the browser tests in Chrome against `pnpm preview`, which Playwright starts.                       |
| `pnpm test:screens` | Saves full-page screenshots of the main pages at four widths in both themes to `test-results/screens/`. |

## Writing a post

A post is one Markdown file in `src/data/blog/`, and its file name is its URL: `where-vim-came-from.md` is served at `/posts/where-vim-came-from`. Name it in English, in lower case with hyphens. A file whose name starts with `_` is left out.

```yaml
---
title: "Post title"
pubDatetime: 2026-12-16T05:20:31Z
description: "One or two sentences for lists, search results and social cards."
tags:
  - kubernetes
  - devops
---
```

Optional fields:

| Field          | Default          | What it does                                                                                                                                              |
| -------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modDatetime`  | none             | The time of the last real update. The post shows "Updated" when it is a day or more after `pubDatetime`.                                                  |
| `lang`         | `ko`             | `en` for a post in English.                                                                                                                               |
| `featured`     | `false`          | Puts the post among the featured posts on the home page, at most three, newest first.                                                                     |
| `draft`        | `false`          | Leaves the post out of every build, the dev server's included.                                                                                            |
| `ogImage`      | a generated card | A social card of your own: a file in `public/`, at most 1200 px wide, given by its path (`/images/blog/name.webp`) or its full address on blog.koriel.kr. |
| `hideEditPost` | `false`          | Hides the link that opens the post for editing on GitHub.                                                                                                 |
| `timezone`     | `Asia/Seoul`     | The time zone the post's dates are shown in.                                                                                                              |
| `author`       | `Jinsoo Heo`     | Accepted, but nothing shows it: the pages, the feed and the structured data name `SITE.author`.                                                           |

The rules, most of which `pnpm test` checks:

- `pubDatetime` is the real time you write the post, in UTC. A build leaves out a post dated more than 15 minutes ahead (`SITE.scheduledPostMargin`), so a time in the future, or one rounded up, keeps the post off the site until a build after that time.
- `description` is a plain summary of 30 to 160 characters.
- The title is the only H1, so the body starts at `##`, and every heading has something under it.
- Every code block names its language.
- Images are WebP in `public/images/blog/`, at most 720 px wide, at quality 70 to 75. Resize them with sharp before committing: Astro does not process files in `public/`. Every image there is used by a post.
- Every image has alt text that says what it shows: `![A dashboard of charging sessions](/images/blog/teslamate-charging.webp)`. The first image of a post loads at once with high priority and the rest load lazily, so leave out `loading`.
- An image with a title, alone in its paragraph, becomes a figure with the title as its caption: `![Alt text](/images/blog/name.webp "The caption")`.
- A URL that a Korean particle follows goes in angle brackets, `<https://example.com>에서`, or the particle ends up in the link.

Callouts use GitHub's alert syntax, in five kinds: `NOTE`, `TIP`, `IMPORTANT`, `WARNING` and `CAUTION`.

```markdown
> [!TIP]
> The text of the callout.
```

A code block takes a file label with `file="..."` after its language, and Shiki's notation comments mark lines and words: `// [!code highlight]`, `// [!code word:name]`, `// [!code ++]` and `// [!code --]`.

````markdown
```ts file="src/config.ts"
export const SITE = {
  postPerPage: 6, // [!code highlight]
};
```
````

Reuse a tag that exists where one fits; `/tags` lists them. A tag's URL is its slug: lower case, with `+` spelled `p`, so `c++` is `/tags/cpp`. `src/data/tag-groups.ts` sorts the tags into the sections of the tags page. A tag that no section lists lands in a last section, so a new tag needs no entry there.

## URLs and redirects

- Page URLs have no trailing slash, as in `/posts/where-vim-came-from`. Only the home page keeps its slash. A URL written with the slash gets one redirect to the form without it (`html_handling` in `wrangler.toml`).
- `public/_redirects` sends the URLs of older versions of the site (Ghost slugs, merged tags, the old social card) to their pages with a 301. Cloudflare matches each rule exactly, so a rule is written twice, with and without the trailing slash, and its target has none.
- `tests/fixtures/legacy-urls.txt` lists the URLs the site has served. `pnpm test:e2e` checks that each one answers 200, or a single 301 to a page that does.
- The feed gives each post the guid it has always had: its URL with the old trailing slash, marked as not a permalink. Feed readers tell posts apart by the guid, so a new one would show every post as unread again. `tests/fixtures/legacy-feed-guids.txt` holds the guids readers already have.

To retire a URL, for example when a post or a tag gets a new name:

1. Add a 301 from the old URL to the new one in `public/_redirects`, with and without the trailing slash.
2. Keep the old URL's line in `tests/fixtures/legacy-urls.txt`, or add it. That line is what tests the redirect.

A URL leaves the fixture only when it is meant to stop working, and that is the author's call. `node scripts/list-site-urls.mjs` prints every URL of the current build and the sources of the redirects, which is how the fixture was made.

## Deploys

Cloudflare Workers Builds, the Git integration set up in the Cloudflare dashboard, builds `main` and deploys it to blog.koriel.kr. For every pull request it uploads a preview version and posts its URL in a comment. GitHub Actions does not deploy, and the repository holds no Cloudflare token.

`wrangler.toml` serves `dist/` as static assets. The custom domain is set in the dashboard. `workers_dev = false` turns off the copy at workers.dev, and `preview_urls = true` keeps the previews.

`.github/workflows/ci.yml` checks every pull request and every push to `main`. One job runs lint, format, `astro check` and the unit tests. The other builds the site and runs the dist and e2e tests. To run the e2e tests against a preview or production instead of a local build, set `PLAYWRIGHT_BASE_URL`: `PLAYWRIGHT_BASE_URL=https://blog.koriel.kr pnpm test:e2e`.

## Content Security Policy

Astro writes the policy into each page as a `<meta http-equiv="content-security-policy">` element (`security.csp` in `astro.config.ts`). Scripts may come from this site, from Giscus and from Cloudflare's analytics beacon, and an inline script runs only if its hash is listed. Pagefind may compile WebAssembly. The rules a meta element cannot carry, such as `frame-ancestors`, are in `public/_headers`, with the frame, referrer, permissions and cache headers.

To allow a new third-party script or service:

1. Add its origin in `astro.config.ts`: to `scriptDirective.resources` for a script, to `styleDirective.resources` for a stylesheet, or to `frame-src` or `connect-src` in `directives` for a frame or a request.
2. Add the same directive and source to `REQUIRED_SOURCES` in `tests/dist/csp.test.ts`. The e2e tests stub third parties, so this list is what notices a source going missing.
3. A script written with `is:inline` needs its hash in `scriptDirective.hashes`, the way `themeInitHash` is done. Astro hashes the scripts it bundles by itself.
4. `pnpm dev` does not apply the policy. Check with `pnpm build`, `pnpm preview` and the browser console, then `pnpm test:dist` and `pnpm test:e2e`.

## Lighthouse CI

`.github/workflows/lighthouse.yml` serves `dist/` and runs Lighthouse three times per URL, on desktop and on mobile. A pull request tests eight pages that stand for the rest and gets the scores in a comment. A push to `main` tests every page, which takes about 42 minutes, and updates `lighthouse-badges.json` for the badges above. The run fails when the median score is under 95 for performance or under 100 for accessibility, best practices or SEO (`lighthouserc.cjs`).

## Renovate

Renovate (`renovate.json`) merges stable updates within a major version, digest updates and lockfile refreshes once the checks pass, and pins the GitHub Actions by digest. It holds back three updates on purpose:

- TypeScript stays below 7, because `@astrojs/check` 0.9 accepts TypeScript 5 and 6 only.
- pnpm stays below 11, because pnpm 11 changes how dependency build scripts are approved.
- Node stays below 25, on the Node 24 LTS line that CI and Workers Builds use.

It also updates the `@lhci/cli` and `serve` versions that the Lighthouse workflow installs.

## License

The code is under the MIT License (`LICENSE`). It started as the [AstroPaper](https://github.com/satnaing/astro-paper) theme by Sat Naing. The posts in `src/data/blog/` and their images are all rights reserved. Geist, Geist Mono and Pretendard are under the SIL Open Font License 1.1, and their license texts are in `src/assets/og-fonts/`.
