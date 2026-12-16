#!/usr/bin/env node
// Fits the stand-in fonts of src/styles/fallback-fonts.css to the web font.
//
// A stand-in family is one local font cut into a few faces by unicode-range,
// each with its own size-adjust. This script decides which characters share
// a face and what size each face gets, and prints the faces as CSS:
//
//   1. It reads the headings, paragraphs, list items, table cells and
//      captions of the built site, and measures every character of them in
//      the web font and in the local font.
//   2. It puts the characters in the order of how much wider the web font
//      draws them than the local font, and cuts that row into groups so that
//      one size a group leaves the least error.
//   3. It sets the size of each group by least squares on pieces of that
//      text as long as a line, as the browser lays them out. Where a line
//      breaks turns on the width of the line, and kerning is part of that.
//
// Usage, with the site built and `pnpm preview` running:
//
//   node scripts/fit-stand-in-fonts.mjs arial
//   node scripts/fit-stand-in-fonts.mjs roboto <folder>
//
// It needs Chrome, and for the first the machine has to have Arial. A
// desktop has no Roboto, so the second takes the folder `files` of the npm
// package @fontsource/roboto. The faces go to stdout and a report to stderr.
// Put the faces in place of the family's old ones and run `pnpm format`.
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ORIGIN = "http://localhost:8788";
const DIST = fileURLToPath(new URL("../dist", import.meta.url));
/** The custom property that holds the font stack the stand-ins are part of. */
const STACK_PROPERTY = "--font-sans";

/** The weights the site sets text in, and the weights their faces answer to. */
const WEIGHTS = [
  { name: "regular", weight: 400, range: "1 549" },
  { name: "bold", weight: 650, range: "550 1000" },
];

const FAMILIES = {
  arial: {
    name: "Geist Fallback",
    groups: 6,
    src: {
      regular: 'local("Arial"), local("Liberation Sans"), local("Arimo")',
      bold: 'local("Arial Bold"), local("Liberation Sans Bold"), local("Arimo Bold")',
    },
  },
  roboto: {
    name: "Geist Fallback Roboto",
    groups: 3,
    src: {
      regular: 'local("Roboto")',
      bold: 'local("Roboto Bold"), local("Roboto")',
    },
    files: {
      regular: "roboto-latin-400-normal.woff2",
      bold: "roboto-latin-700-normal.woff2",
    },
  },
};

/**
 * The characters a stand-in draws: Latin, its punctuation, and the two
 * arrows that the Latin file of the web font has.
 */
const COVERED = [
  [0x20, 0x7e],
  [0xa0, 0xff],
  [0x2010, 0x205e],
  [0x2191, 0x2191],
  [0x2193, 0x2193],
];
const SPACES = [" ", "\u00a0"];
/**
 * How much the text of the other weight counts when a weight is fitted. A
 * little, so that a character only the other weight has set so far still
 * lands in a group that fits it.
 */
const OTHER_WEIGHT_SHARE = 0.02;
/** A phone holds about 22 Hangul characters a line, the full measure 45, or 90 Latin ones. */
const LINE_LENGTHS = [22, 45, 90];
/** The size text is measured at, the size of body text. */
const TEXT_SIZE = 17;

/**
 * @typedef {object} Measured a character and its widths
 * @property {string} char
 * @property {number} count how often the text has it
 * @property {number} web its width in the web font
 * @property {number} local its width in the local font
 */

/**
 * @typedef {object} Row a line of text, as the sizes of the groups make it
 * @property {number[]} parts what each group draws of the line at full size
 * @property {number} target what the groups have to add up to
 * @property {number} weight how much the line counts
 */

/**
 * @typedef {object} Face
 * @property {string} family
 * @property {string} src
 * @property {string} weightRange
 * @property {string} range the unicode-range
 * @property {number} size the size-adjust, 1 for 100%
 * @property {{ ascent: number, descent: number }} metrics of the web font, in em
 */

const hex = code => code.toString(16).toUpperCase();
const rangeText = ([from, to]) =>
  from === to ? `U+${hex(from)}` : `U+${hex(from)}-${hex(to)}`;
const isCovered = char => {
  const code = char.codePointAt(0);
  return COVERED.some(([from, to]) => code >= from && code <= to);
};
/** A share as CSS writes it, to a tenth of a percent. */
const percent = value => `${Math.round(value * 1000) / 10}%`;

/**
 * Characters as a unicode-range, with runs of code points folded.
 * @param {string[]} chars
 * @returns {string}
 */
export function unicodeRange(chars) {
  const codes = [...new Set(chars.map(char => char.codePointAt(0)))].sort(
    (a, b) => a - b
  );
  const runs = [];
  for (const code of codes) {
    const last = runs.at(-1);
    if (last && last[1] === code - 1) last[1] = code;
    else runs.push([code, code]);
  }
  return runs.map(rangeText).join(", ");
}

/**
 * A text cut at its spaces into pieces of at most so many characters. A
 * longer word is a piece of its own.
 * @param {string} text
 * @param {number} length
 * @returns {string[]}
 */
export function piecesOf(text, length) {
  const pieces = [];
  let piece = "";
  for (const word of text.split(" ")) {
    if (piece && piece.length + 1 + word.length > length) {
      pieces.push(piece);
      piece = word;
    } else {
      piece = piece ? `${piece} ${word}` : word;
    }
  }
  return [...pieces, piece].filter(Boolean);
}

/**
 * The size that fits a set of characters best, and the squared error left.
 * @param {Measured[]} items
 */
function fitOf(items) {
  let localSquared = 0;
  let localTimesWeb = 0;
  for (const { count, local, web } of items) {
    localSquared += count * local * local;
    localTimesWeb += count * local * web;
  }
  const size = localTimesWeb / localSquared;
  const error = items.reduce(
    (sum, { count, local, web }) => sum + count * (local * size - web) ** 2,
    0
  );
  return { size, error };
}

/**
 * The characters in the order of their width in the web font over their
 * width in the local font, cut into groups so that one size a group leaves
 * the least squared error. Solved exactly, by the cost of every cut.
 * @param {Measured[]} items
 * @param {number} groupCount
 * @returns {string[][]} the groups, narrowest first
 */
export function groupsOf(items, groupCount) {
  const sorted = [...items].sort((a, b) => a.web / a.local - b.web / b.local);
  const n = sorted.length;
  const wanted = Math.min(groupCount, n);
  const cost = Array.from({ length: n + 1 }, () => new Array(n + 1).fill(0));
  for (let from = 0; from < n; from++) {
    for (let to = from + 1; to <= n; to++) {
      cost[from][to] = fitOf(sorted.slice(from, to)).error;
    }
  }
  // best[g][to] is the least error of the first `to` characters in g groups.
  const best = Array.from({ length: wanted + 1 }, () =>
    new Array(n + 1).fill(Infinity)
  );
  const cutAt = Array.from({ length: wanted + 1 }, () =>
    new Array(n + 1).fill(0)
  );
  best[0][0] = 0;
  for (let groups = 1; groups <= wanted; groups++) {
    for (let to = groups; to <= n; to++) {
      for (let from = groups - 1; from < to; from++) {
        const error = best[groups - 1][from] + cost[from][to];
        if (error < best[groups][to]) {
          best[groups][to] = error;
          cutAt[groups][to] = from;
        }
      }
    }
  }
  const result = [];
  for (let groups = wanted, to = n; groups > 0; groups--) {
    const from = cutAt[groups][to];
    result.unshift(sorted.slice(from, to).map(item => item.char));
    to = from;
  }
  return result;
}

/**
 * The sizes that bring the lines closest to their targets, by the normal
 * equations of a weighted least-squares fit.
 * @param {Row[]} rows
 * @param {number} unknowns how many groups a row has
 * @returns {number[]} a size for each group
 */
export function leastSquares(rows, unknowns) {
  const matrix = Array.from({ length: unknowns }, () =>
    new Array(unknowns + 1).fill(0)
  );
  for (const { parts, target, weight } of rows) {
    for (let i = 0; i < unknowns; i++) {
      for (let j = 0; j < unknowns; j++) {
        matrix[i][j] += weight * parts[i] * parts[j];
      }
      matrix[i][unknowns] += weight * parts[i] * target;
    }
  }
  for (let i = 0; i < unknowns; i++) {
    let pivot = i;
    for (let row = i + 1; row < unknowns; row++) {
      if (Math.abs(matrix[row][i]) > Math.abs(matrix[pivot][i])) pivot = row;
    }
    [matrix[i], matrix[pivot]] = [matrix[pivot], matrix[i]];
    if (Math.abs(matrix[i][i]) < 1e-9) {
      throw new Error("A group draws nothing in the text, so it has no size.");
    }
    for (let row = 0; row < unknowns; row++) {
      if (row === i) continue;
      const factor = matrix[row][i] / matrix[i][i];
      for (let column = i; column <= unknowns; column++) {
        matrix[row][column] -= factor * matrix[i][column];
      }
    }
  }
  return matrix.map((row, i) => row[unknowns] / row[i]);
}

/**
 * One face as CSS. The ascent and the descent of the web font are divided
 * by the size as it is written, since that is the size the browser reads.
 * @param {Face} face
 * @returns {string}
 */
export function faceCss({ family, src, weightRange, range, size, metrics }) {
  const written = Math.round(size * 1000) / 1000;
  return [
    "@font-face {",
    `  font-family: "${family}";`,
    `  src: ${src};`,
    `  font-weight: ${weightRange};`,
    `  unicode-range: ${range};`,
    `  size-adjust: ${percent(written)};`,
    `  ascent-override: ${percent(metrics.ascent / written)};`,
    `  descent-override: ${percent(metrics.descent / written)};`,
    "  line-gap-override: 0%;",
    "}",
  ].join("\n");
}

/**
 * The font stack of the page: its web font, and what follows the stand-ins
 * to draw Hangul. Runs in the page.
 */
function stackOfPage(property) {
  const names = getComputedStyle(document.documentElement)
    .getPropertyValue(property)
    .split(",")
    .map(name => name.trim());
  return {
    webFont: names[0].replace(/^"|"$/g, ""),
    others: names.filter(name => !name.includes("Geist")).join(", "),
  };
}

/**
 * The text of a page that is set in the web font, by its weight. A bold
 * phrase counts twice, as bold and in its paragraph. Runs in the page.
 */
function textsOfPage(webFont) {
  const BOLD_FROM = 550;
  const texts = { regular: [], bold: [] };
  const clean = element => {
    const copy = element.cloneNode(true);
    for (const skipped of copy.querySelectorAll("code, pre, .heading-anchor")) {
      skipped.remove();
    }
    return (copy.textContent ?? "").replace(/\s+/g, " ").trim();
  };
  const blocks = document.querySelectorAll(
    "main :is(h1, h2, h3, h4, p, li, td, th, dt, dd, figcaption, blockquote)"
  );
  for (const block of blocks) {
    if (block.querySelector("p, li, pre, img, table")) continue;
    const style = getComputedStyle(block);
    if (!style.fontFamily.includes(webFont)) continue;
    const text = clean(block);
    if (!text) continue;
    const isBold = Number(style.fontWeight) >= BOLD_FROM;
    texts[isBold ? "bold" : "regular"].push(text);
  }
  for (const strong of document.querySelectorAll("main :is(strong, b)")) {
    const text = clean(strong);
    if (text) texts.bold.push(text);
  }
  return texts;
}

/**
 * The ascent and the descent of a font, in em. Runs in the page.
 */
async function metricsInPage(family) {
  const SIZE = 1000;
  const font = `400 ${SIZE}px "${family}"`;
  await document.fonts.load(font);
  const context = document.createElement("canvas").getContext("2d");
  context.font = font;
  const box = context.measureText("x");
  return {
    ascent: box.fontBoundingBoxAscent / SIZE,
    descent: box.fontBoundingBoxDescent / SIZE,
  };
}

/**
 * The width of each character in each font, in em, and nothing for a
 * character the font lacks. Runs in the page.
 */
async function advancesInPage({ chars, fonts }) {
  const SIZE = 1000;
  const context = document.createElement("canvas").getContext("2d");
  const widthOf = (font, char) => {
    context.font = font;
    return context.measureText(char).width / SIZE;
  };
  const result = {};
  for (const [name, { family, weight }] of Object.entries(fonts)) {
    const font = `${weight} ${SIZE}px "${family}"`;
    await document.fonts.load(font, chars.join(""));
    // A character the font lacks is drawn by what follows it in the stack,
    // so its width changes with what follows.
    const has = char => {
      const width = widthOf(`${font}, "Courier New"`, char);
      return (
        width === widthOf(`${font}, "Times New Roman"`, char) &&
        width === widthOf(`${font}, Menlo`, char)
      );
    };
    result[name] = Object.fromEntries(
      chars.map(char => [char, has(char) ? widthOf(font, char) : undefined])
    );
  }
  return result;
}

/**
 * The width of each line in each family, in px. Runs in the page.
 */
async function widthsInPage({ lines, families, weight, size, others }) {
  for (const family of families) {
    await document.fonts.load(
      `${weight} ${size}px "${family}"`,
      lines.join("")
    );
  }
  const box = document.createElement("div");
  box.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font-size:${size}px;font-weight:${weight}`;
  document.body.append(box);
  const widths = lines.map(line =>
    families.map(family => {
      const span = document.createElement("span");
      span.style.fontFamily = `"${family}", ${others}`;
      span.textContent = line;
      box.append(span);
      const { width } = span.getBoundingClientRect();
      span.remove();
      return width;
    })
  );
  box.remove();
  return widths;
}

/** The pages to read: the lists, and every post. */
function pagePaths() {
  const posts = readdirSync(path.join(DIST, "posts")).filter(
    name =>
      !/^\d+$/.test(name) &&
      existsSync(path.join(DIST, "posts", name, "index.html"))
  );
  return [
    "/",
    "/posts",
    "/tags",
    "/archives",
    "/about",
    ...posts.map(name => `/posts/${name}`),
  ];
}

function report(label, errors) {
  const sorted = [...errors].sort((a, b) => a - b);
  const rms = Math.sqrt(
    errors.reduce((sum, error) => sum + error * error, 0) / errors.length
  );
  const at = share => sorted[Math.floor(errors.length * share)].toFixed(2);
  const over = limit => {
    const count = errors.filter(error => Math.abs(error) > limit).length;
    return ((count / errors.length) * 100).toFixed(1);
  };
  console.error(
    `  ${label}: ${errors.length} lines, rms ${rms.toFixed(2)} px, ` +
      `5% under ${at(0.05)}, 5% over ${at(0.95)}, ` +
      `off by over 1 px ${over(1)}%, over 2 px ${over(2)}%`
  );
}

/**
 * The faces of one weight of a family, the one for every character first.
 * A later face wins where ranges overlap.
 */
async function fitWeight(page, { family, weight, texts, src, stack, metrics }) {
  const other = WEIGHTS.find(({ name }) => name !== weight.name);
  const counts = new Map();
  const count = (list, share) => {
    for (const text of list) {
      for (const char of text) {
        if (isCovered(char)) counts.set(char, (counts.get(char) ?? 0) + share);
      }
    }
  };
  count(texts[weight.name], 1);
  count(texts[other.name], OTHER_WEIGHT_SHARE);

  const chars = [...counts.keys()];
  const advances = await page.evaluate(advancesInPage, {
    chars,
    fonts: {
      web: { family: stack.webFont, weight: weight.weight },
      local: { family: "Local", weight: weight.weight },
    },
  });
  // A character that either font lacks is drawn by another font before and
  // after the web font comes in, so it needs no face.
  const items = chars
    .map(char => ({
      char,
      count: counts.get(char),
      web: advances.web[char],
      local: advances.local[char],
    }))
    .filter(({ web, local }) => web > 0 && local > 0);

  const groups = groupsOf(items, family.groups).map(group =>
    group.some(char => SPACES.includes(char))
      ? [...new Set([...group, ...SPACES])]
      : group
  );
  // The group with most of a to z takes every character that no group
  // names: what the text has not set so far is most likely a letter.
  const lettersIn = group => group.filter(char => /[a-z]/.test(char)).length;
  const widest = groups.reduce(
    (most, group, index) =>
      lettersIn(group) > lettersIn(groups[most]) ? index : most,
    0
  );
  const ranges = groups.map((group, index) =>
    index === widest ? COVERED.map(rangeText).join(", ") : unicodeRange(group)
  );
  const order = [widest, ...groups.keys()].filter(
    (index, position, all) => all.indexOf(index) === position
  );

  // Probe families: every group at 100%, then each group in turn at 200%.
  // What a probe adds to a line is what its group draws of it.
  const probes = Array.from({ length: groups.length + 1 }, (_, probe) => probe);
  await page.addStyleTag({
    content: probes
      .flatMap(probe =>
        order.map(
          index =>
            `@font-face{font-family:"Probe ${weight.name} ${probe}";src:${src};` +
            `font-weight:${weight.range};unicode-range:${ranges[index]};` +
            `size-adjust:${index + 1 === probe ? 200 : 100}%}`
        )
      )
      .join(""),
  });

  const linesOf = list =>
    LINE_LENGTHS.flatMap(length =>
      list
        .flatMap(text => piecesOf(text, length))
        .filter(piece => piece.length >= length / 2)
    );
  const own = linesOf(texts[weight.name]);
  const lent = linesOf(texts[other.name]);
  const widths = await page.evaluate(widthsInPage, {
    lines: [...own, ...lent],
    families: [
      stack.webFont,
      ...probes.map(probe => `Probe ${weight.name} ${probe}`),
    ],
    weight: weight.weight,
    size: TEXT_SIZE,
    others: stack.others,
  });
  const rows = widths.map(([web, plain, ...doubled], index) => {
    const parts = doubled.map(width => width - plain);
    // Hangul, and whatever else no size changes.
    const fixed = plain - parts.reduce((sum, part) => sum + part, 0);
    return {
      parts,
      fixed,
      web,
      target: web - fixed,
      weight: index < own.length ? 1 : OTHER_WEIGHT_SHARE,
    };
  });
  const sizes = leastSquares(rows, groups.length);

  console.error(`${family.name}, ${weight.name} (${weight.weight}):`);
  groups.forEach((group, index) => {
    const note = index === widest ? "(and every other) " : "";
    console.error(
      `  ${percent(sizes[index]).padStart(7)} ${note}${group.join("")}`
    );
  });
  report(
    "its own text",
    rows.slice(0, own.length).map(({ parts, fixed, web }) => {
      const fitted = parts.reduce((sum, part, i) => sum + sizes[i] * part, 0);
      return fixed + fitted - web;
    })
  );

  return order.map(index =>
    faceCss({
      family: family.name,
      src: family.src[weight.name],
      weightRange: weight.range,
      range: ranges[index],
      size: sizes[index],
      metrics,
    })
  );
}

async function main() {
  const [familyKey, fileFolder] = process.argv.slice(2);
  const family = FAMILIES[familyKey];
  if (!family || (family.files && !fileFolder)) {
    console.error(
      "Usage: node scripts/fit-stand-in-fonts.mjs arial\n" +
        "       node scripts/fit-stand-in-fonts.mjs roboto <folder of @fontsource/roboto/files>"
    );
    process.exitCode = 2;
    return;
  }
  if (!existsSync(path.join(DIST, "posts"))) {
    throw new Error("No built site in dist. Run pnpm build first.");
  }

  // Loaded here, so that the functions above can be imported without it.
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    // The page gets fonts and styles of this script's own.
    const context = await browser.newContext({ bypassCSP: true });
    const page = await context.newPage();

    // What the page measures with: the local fonts, or the files given.
    const src = {};
    for (const { name } of WEIGHTS) {
      const file = family.files?.[name];
      src[name] = file ? `url("/__stand-in-${name}.woff2")` : family.src[name];
      if (file) {
        await page.route(`**/__stand-in-${name}.woff2`, route =>
          route.fulfill({
            path: path.join(fileFolder, file),
            contentType: "font/woff2",
          })
        );
      }
    }

    const open = async pagePath => {
      const response = await page
        .goto(`${ORIGIN}${pagePath}`)
        .catch(() => null);
      if (!response?.ok()) {
        throw new Error(
          `${ORIGIN}${pagePath} did not load. Is pnpm preview running?`
        );
      }
    };

    await open("/");
    const stack = await page.evaluate(stackOfPage, STACK_PROPERTY);
    const texts = { regular: [], bold: [] };
    for (const pagePath of pagePaths()) {
      await open(pagePath);
      const found = await page.evaluate(textsOfPage, stack.webFont);
      texts.regular.push(...found.regular);
      texts.bold.push(...found.bold);
    }

    await open("/");
    await page.addStyleTag({
      content: WEIGHTS.map(
        ({ name, range }) =>
          `@font-face{font-family:"Local";src:${src[name]};font-weight:${range}}`
      ).join(""),
    });
    const metrics = await page.evaluate(metricsInPage, stack.webFont);
    console.error(
      `${stack.webFont}: ascent ${metrics.ascent}, descent ${metrics.descent}. ` +
        `Text: ${texts.regular.length} regular blocks, ${texts.bold.length} bold.`
    );

    const faces = [];
    for (const weight of WEIGHTS) {
      faces.push(
        ...(await fitWeight(page, {
          family,
          weight,
          texts,
          src: src[weight.name],
          stack,
          metrics,
        }))
      );
    }
    console.log(faces.join("\n\n"));
  } finally {
    await browser.close();
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch(error => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
