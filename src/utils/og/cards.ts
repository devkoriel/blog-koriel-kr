import { readFileSync } from "node:fs";
import path from "node:path";
import { SITE } from "@/config";
import type { OgStyle, SatoriChild, SatoriNode } from "./render";

/** The colors of the dark theme, as the tokens in src/styles/global.css. */
const BG = "#0c0e13";
const LINE = "#262b35";
const INK = "#e6edf3";
const INK_2 = "#c3ccd6";
const MUTED = "#9ba5b1";
const ACCENT = "#79c0ff";

/**
 * The dot grid of the home page: a dot in the middle of every 24 px square.
 * Satori draws a radial gradient only when its size is given, so the dot is
 * a circle of 1.5 px radius, solid for its first pixel.
 */
const DOT_GRID = `radial-gradient(circle 1.5px, ${LINE} 0%, ${LINE} 66%, transparent 100%)`;
const GRID_STEP = "24px 24px";
/** The width of the accent edge on the left of every card. */
const EDGE_WIDTH = 8;

/** The headshot of the favicons, from the root of the repo. */
const HEADSHOT_FILE = "public/favicon-192x192.png";
const HEADSHOT_SIZE = 56;
/** The site's host name, which the footer of every card shows. */
const SITE_HOST = new URL(SITE.website).host;
/** What the home page calls the site. */
const SITE_HEADING = "jinsoo's dev notes";
/** How many of a post's tags its card shows above the title. */
const MAX_TAGS = 3;

/** The mono lines: the tags, the wordmark, the host and the date. */
const MONO: OgStyle = {
  fontFamily: "Geist Mono",
  fontWeight: 400,
  fontSize: 28,
  color: MUTED,
};

export interface PostCardInput {
  title: string;
  tags: string[];
  /** The publish date as the post page shows it. */
  date: string;
}

/** An element of a card: its style, what it holds and any other attributes. */
function el(
  type: string,
  style: OgStyle,
  children?: SatoriChild | SatoriChild[],
  attributes: Record<string, unknown> = {}
): SatoriNode {
  return { type, props: { ...attributes, style, children } };
}

let headshot: string | undefined;

/** The headshot as a data URI, read once. */
function headshotUri(): string {
  headshot ??= `data:image/png;base64,${readFileSync(
    path.resolve(HEADSHOT_FILE)
  ).toString("base64")}`;
  return headshot;
}

/**
 * A card: the dark page with its dot grid and an accent edge on the left,
 * the content at the top, and the headshot and the host at the bottom,
 * with `footnote` at the far end of that line if there is one.
 */
function card(content: SatoriNode, footnote?: string): SatoriNode {
  const byline = el("div", { display: "flex", alignItems: "center", gap: 20 }, [
    el("img", { borderRadius: HEADSHOT_SIZE / 2 }, undefined, {
      src: headshotUri(),
      width: HEADSHOT_SIZE,
      height: HEADSHOT_SIZE,
    }),
    el("div", MONO, SITE_HOST),
  ]);
  const footer = el(
    "div",
    {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
    },
    footnote === undefined ? [byline] : [byline, el("div", MONO, footnote)]
  );
  return el(
    "div",
    {
      display: "flex",
      width: "100%",
      height: "100%",
      backgroundColor: BG,
      backgroundImage: DOT_GRID,
      backgroundSize: GRID_STEP,
      color: INK,
      fontFamily: "Geist",
      fontWeight: 600,
    },
    [
      // A long title would otherwise take width from the edge.
      el("div", {
        flexShrink: 0,
        width: EDGE_WIDTH,
        height: "100%",
        backgroundColor: ACCENT,
      }),
      el(
        "div",
        {
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          flexGrow: 1,
          padding: "64px 80px 56px 72px",
        },
        [content, footer]
      ),
    ]
  );
}

/**
 * The card of a post: its first tags above the title, as the post page shows
 * its tags above its heading, and the date at the end of the footer. The
 * title takes three lines at most, and Korean breaks only between words.
 */
export function postCard({ title, tags, date }: PostCardInput): SatoriNode {
  const kicker = el(
    "div",
    {
      ...MONO,
      display: "flex",
      flexWrap: "wrap",
      columnGap: 32,
      rowGap: 8,
      letterSpacing: "0.08em",
      textTransform: "uppercase",
    },
    tags.slice(0, MAX_TAGS).map(tag => el("div", {}, tag))
  );
  const heading = el(
    "div",
    {
      display: "block",
      fontSize: 64,
      lineHeight: 1.2,
      letterSpacing: "-0.02em",
      lineClamp: 3,
      wordBreak: "keep-all",
    },
    title
  );
  return card(
    el("div", { display: "flex", flexDirection: "column", gap: 28 }, [
      kicker,
      heading,
    ]),
    date
  );
}

/** The card of every page that is not a post. */
export function siteCard(): SatoriNode {
  return card(
    el("div", { display: "flex", flexDirection: "column", gap: 28 }, [
      el("div", MONO, SITE.title),
      el(
        "div",
        { fontSize: 88, lineHeight: 1.1, letterSpacing: "-0.03em" },
        SITE_HEADING
      ),
      el(
        "div",
        {
          display: "block",
          maxWidth: 960,
          fontSize: 34,
          lineHeight: 1.4,
          color: INK_2,
          lineClamp: 2,
        },
        SITE.desc
      ),
    ])
  );
}
