import { percentDecoded } from "./scan";

// Search engines cut a description near 160 characters. Under 30 it says
// too little to stand under a title.
const MIN_DESCRIPTION_LENGTH = 30;
const MAX_DESCRIPTION_LENGTH = 160;

// Syntax that an excerpt cut from a post body drags along.
const EXCERPT_MARKS: readonly (readonly [problem: string, mark: RegExp])[] = [
  ["a horizontal rule", /---/],
  ["a quote marker", /> /],
  // "# Title" or a comment in code, but not "#define", "C#" or "#1".
  ["a heading or comment marker", /(?:^|\s)#+\s/],
  ["a backtick", /`/],
  ["a shell prompt", /\$ /],
  ["double spaces", / {2}/],
  ["an em or en dash", /[\u2013\u2014]/],
];
const TRAILS_OFF = /(?:\.{3}|\u2026)\s*$/;

/**
 * Why a description reads as a pasted excerpt and not as a summary. A
 * description with nothing wrong gives an empty list.
 */
export function descriptionProblems(description: string): string[] {
  const length = [...description].length;
  const problems: string[] = [];

  if (length < MIN_DESCRIPTION_LENGTH) {
    problems.push(`${length} characters, under ${MIN_DESCRIPTION_LENGTH}`);
  }
  if (length > MAX_DESCRIPTION_LENGTH) {
    problems.push(`${length} characters, over ${MAX_DESCRIPTION_LENGTH}`);
  }
  if (/[\r\n]/.test(description)) problems.push("more than one line");
  for (const [problem, mark] of EXCERPT_MARKS) {
    if (mark.test(description)) problems.push(problem);
  }
  if (TRAILS_OFF.test(description)) problems.push("trails off");

  return problems;
}

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * Whether an image comes from another site. A path on this site is not
 * remote, with or without the site's origin in front, and neither is a path
 * relative to the post, which names an asset that the build processes.
 */
export function isRemoteImage(value: string, origin: string): boolean {
  if (value.startsWith("//")) return true;
  return HAS_SCHEME.test(value) && !value.startsWith(`${origin}/`);
}

/**
 * Where under `public/` an image of this site lives: its path from the root,
 * decoded, without query or fragment. Remote images and assets relative to
 * the post have no such path.
 */
export function publicPathOf(
  value: string,
  origin: string
): string | undefined {
  if (isRemoteImage(value, origin)) return undefined;
  const path = value.startsWith(`${origin}/`)
    ? value.slice(origin.length)
    : value;
  if (!path.startsWith("/")) return undefined;
  return percentDecoded(path.split(/[?#]/)[0]);
}
