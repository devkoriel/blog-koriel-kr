import { fileURLToPath } from "node:url";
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

/** The search code, which the search dialog loads when it is first opened. */
const SEARCH_CODE = "/src/scripts/search/controller.ts";
/** The module through which the dialog learns where that code is served. */
const SEARCH_CODE_ADDRESS = "virtual:search-code";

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
    plugins: [
      tailwindcss(),
      {
        // Gives the search dialog the address of the built search code. A
        // plain import("./controller") would come wrapped in Vite's preload
        // helper, which is larger than the rest of the dialog's script.
        name: "search-code-address",
        resolveId: id =>
          id === SEARCH_CODE_ADDRESS ? `\0${SEARCH_CODE_ADDRESS}` : undefined,
        load(id) {
          if (id !== `\0${SEARCH_CODE_ADDRESS}`) return undefined;
          if (this.environment.mode !== "build") {
            return `export default ${JSON.stringify(SEARCH_CODE)};`;
          }
          const chunk = this.emitFile({
            type: "chunk",
            id: fileURLToPath(new URL(`.${SEARCH_CODE}`, import.meta.url)),
            // Its export keeps its name. The search page imports from the same
            // file, so the code is not split into a second one.
            preserveSignature: "allow-extension",
          });
          return `export default import.meta.ROLLUP_FILE_URL_${chunk};`;
        },
      },
    ],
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
