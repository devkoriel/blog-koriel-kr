const HANGUL = /\p{Script=Hangul}/u;

/**
 * The language to mark a short label with, such as a tag, on a page that may
 * be in another language: Korean for a label with Hangul in it. Any other
 * label is left to the language of its page.
 */
export function labelLang(label: string): "ko" | undefined {
  return HANGUL.test(label) ? "ko" : undefined;
}
