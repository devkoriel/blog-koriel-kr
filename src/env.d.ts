/// <reference types="astro/client" />

/** Where the search code is served: a plugin in astro.config.ts makes it. */
declare module "virtual:search-code" {
  const address: string;
  export default address;
}

declare module "@fontsource-variable/geist" {}
declare module "@fontsource-variable/geist-mono" {}
declare module "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url" {
  const url: string;
  export default url;
}
