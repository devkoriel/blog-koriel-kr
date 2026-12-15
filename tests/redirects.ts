/** One line of a Cloudflare `_redirects` file. */
export interface RedirectRule {
  /** The path to match. A splat rule ends in `/*`. */
  source: string;
  target: string;
  status: number;
}

/** The rules in the text of a `_redirects` file, in file order. */
export function parseRedirectRules(text: string): RedirectRule[] {
  return text
    .split("\n")
    .map(line => line.trim())
    .filter(line => line !== "" && !line.startsWith("#"))
    .map(line => {
      const [source, target, status] = line.split(/\s+/);
      if (!source || !target || !status) {
        throw new Error(`Malformed line in _redirects: "${line}"`);
      }
      return { source, target, status: Number(status) };
    });
}
