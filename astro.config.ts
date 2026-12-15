import { defineConfig, envField } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import sitemap from "@astrojs/sitemap";
import { unified } from "@astrojs/markdown-remark";
import { remarkReadingTime } from "./src/markdown/remark-reading-time";
import rehypeExternalLinks from "rehype-external-links";
import rehypeImgSize from "rehype-img-size";
import { rehypeLazyImages } from "./src/utils/rehype-lazy-images";
import {
  transformerNotationDiff,
  transformerNotationHighlight,
  transformerNotationWordHighlight,
} from "@shikijs/transformers";
import { transformerFileName } from "./src/utils/transformers/fileName";
import { SITE } from "./src/config";
import { absoluteUrl } from "./src/utils/url";

// https://astro.build/config
export default defineConfig({
  site: SITE.website,
  // Cloudflare serves /posts/foo and answers /posts/foo/ with a redirect to it
  // (html_handling in wrangler.toml), so every URL the site emits is slashless.
  trailingSlash: "never",
  build: { format: "directory" },
  integrations: [
    sitemap({
      filter: page => SITE.showArchives || !page.endsWith("/archives"),
      // Only the root URL keeps its slash.
      serialize: item => ({
        ...item,
        url: absoluteUrl(new URL(item.url).pathname),
      }),
    }),
  ],
  markdown: {
    // Astro 7 runs remark and rehype plugins only through this processor.
    // Shiki is configured beside it, not inside it.
    processor: unified({
      remarkPlugins: [remarkReadingTime],
      rehypePlugins: [
        [
          rehypeExternalLinks,
          { target: "_blank", rel: ["nofollow", "noopener", "noreferrer"] },
        ],
        [rehypeImgSize, { dir: "public" }],
        rehypeLazyImages,
      ],
    }),
    shikiConfig: {
      // Single dark theme — eliminates unused light-theme CSS custom properties
      theme: "github-dark-dimmed",
      wrap: false,
      transformers: [
        transformerFileName({ style: "v2", hideDot: false }),
        transformerNotationHighlight(),
        transformerNotationWordHighlight(),
        transformerNotationDiff({ matchAlgorithm: "v3" }),
      ],
    },
  },
  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: {
      exclude: ["@resvg/resvg-js"],
    },
  },
  image: {
    responsiveStyles: true,
    layout: "constrained",
  },
  env: {
    schema: {
      PUBLIC_GOOGLE_SITE_VERIFICATION: envField.string({
        access: "public",
        context: "client",
        optional: true,
      }),
      PUBLIC_CF_ANALYTICS_TOKEN: envField.string({
        access: "public",
        context: "client",
        optional: true,
      }),
    },
  },
});
