import { defineConfig, envField } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import sitemap from "@astrojs/sitemap";
import { unified } from "@astrojs/markdown-remark";
import { SITE } from "./src/config";
import {
  rehypePlugins,
  remarkPlugins,
  shikiConfig,
} from "./src/markdown/plugins";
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
    processor: unified({ remarkPlugins, rehypePlugins }),
    shikiConfig,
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
