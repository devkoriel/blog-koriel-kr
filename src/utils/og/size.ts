import { SITE_ORIGIN } from "@/utils/url";

/** The size of a card, as Open Graph and X ask for it. */
export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

/** The paths of the cards the site draws: its own, and the one of a post. */
const DRAWN_CARD_PATH = /^\/(?:og\.png|posts\/[^/]+\/index\.png)$/;

/** Whether an image is a card the site draws, and so of the size above. */
export function isDrawnCard(image: URL): boolean {
  return image.origin === SITE_ORIGIN && DRAWN_CARD_PATH.test(image.pathname);
}
