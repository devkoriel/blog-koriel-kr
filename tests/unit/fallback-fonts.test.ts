import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const readStyle = (name: string): string =>
  readFileSync(
    fileURLToPath(new URL(`../../src/styles/${name}`, import.meta.url)),
    "utf8"
  );

/** What Geist and Geist Mono rise above and fall below the baseline, in % of the font size. */
const GEIST = { ascent: 100.5, descent: 29.5 };
/** Rounding a size and an override to a tenth of a percent moves their product this far at most. */
const ROUNDING = 0.1;
/** The weights a family has to answer to: text, and titles with bold text. */
const WEIGHT_RANGES = ["1 549", "550 1000"];
/**
 * What a stand-in for Geist draws: Latin, its punctuation, and the two
 * arrows that the Latin file of Geist has. Any other character is drawn by
 * the same font before and after the web font comes in.
 */
const SANS_RANGE = "U+20-7E, U+A0-FF, U+2010-205E, U+2191, U+2193";

interface Face {
  family: string;
  weight: string;
  /** The characters the face is for. A face without a range is for all of them. */
  codes?: Set<number>;
  sizeAdjust: number;
  ascentOverride: number;
  descentOverride: number;
  lineGapOverride: string;
}

const unquoted = (name: string): string => name.trim().replace(/^"|"$/g, "");

function codesOf(range: string): Set<number> {
  const codes = new Set<number>();
  for (const part of range.split(",")) {
    const [from, to = from] = part
      .trim()
      .replace(/^U\+/i, "")
      .split("-")
      .map(code => Number.parseInt(code, 16));
    for (let code = from; code <= to; code++) codes.add(code);
  }
  return codes;
}

/** Characters as a unicode-range, with runs of them folded. */
function rangeOf(codes: Iterable<number>): string {
  const runs: [number, number][] = [];
  for (const code of [...codes].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && last[1] === code - 1) last[1] = code;
    else runs.push([code, code]);
  }
  const hex = (code: number): string => code.toString(16).toUpperCase();
  return runs
    .map(([from, to]) =>
      from === to ? `U+${hex(from)}` : `U+${hex(from)}-${hex(to)}`
    )
    .join(", ");
}

function facesOf(sheet: string): Face[] {
  const rules = sheet
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .matchAll(/@font-face\s*\{([^}]*)\}/g);
  return [...rules].map(([, body]) => {
    const declared = new Map(
      body
        .split(";")
        .map(line => line.trim())
        .filter(Boolean)
        .map((line): [string, string] => {
          const colon = line.indexOf(":");
          return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
        })
    );
    const valueOf = (name: string): string => {
      const value = declared.get(name);
      if (value === undefined) {
        throw new Error(`A face has no ${name}: ${body.trim().slice(0, 80)}`);
      }
      return value;
    };
    const range = declared.get("unicode-range");
    return {
      family: unquoted(valueOf("font-family")),
      weight: valueOf("font-weight"),
      codes: range ? codesOf(range) : undefined,
      sizeAdjust: Number.parseFloat(valueOf("size-adjust")),
      ascentOverride: Number.parseFloat(valueOf("ascent-override")),
      descentOverride: Number.parseFloat(valueOf("descent-override")),
      lineGapOverride: valueOf("line-gap-override"),
    };
  });
}

/** The families a font stack names, in its order. */
function stackOf(sheet: string, property: string): string[] {
  const value = new RegExp(`${property}:([^;]+);`).exec(sheet)?.[1];
  if (!value) throw new Error(`No ${property} in the sheet.`);
  return value.split(",").map(unquoted);
}

const faces = facesOf(readStyle("fallback-fonts.css"));
const families = [...new Set(faces.map(face => face.family))];
/** The faces of each family at each weight, in the order they are written. */
const cuts = families.flatMap(family =>
  WEIGHT_RANGES.map(weight => ({
    name: `${family} at ${weight}`,
    faces: faces.filter(
      face => face.family === family && face.weight === weight
    ),
  }))
);
/** The families that are several faces a weight, each for its own characters. */
const cutByCharacter = cuts.filter(({ faces }) =>
  faces.some(face => face.codes)
);

describe("the stand-in fonts", () => {
  it("every face keeps the ascent and the descent of Geist, whatever its size", () => {
    const off = faces.flatMap(face => {
      const ascent = (face.ascentOverride * face.sizeAdjust) / 100;
      const descent = (face.descentOverride * face.sizeAdjust) / 100;
      const keeps =
        Math.abs(ascent - GEIST.ascent) <= ROUNDING &&
        Math.abs(descent - GEIST.descent) <= ROUNDING &&
        face.lineGapOverride === "0%";
      return keeps
        ? []
        : [
            `${face.family} at ${face.weight}, size ${face.sizeAdjust}%: ascent ${ascent.toFixed(2)}%, descent ${descent.toFixed(2)}%, line gap ${face.lineGapOverride}`,
          ];
    });

    expect(faces.length).toBeGreaterThan(0);
    expect(off).toEqual([]);
  });

  it("every family has faces for text and for bold text, and for no other weight", () => {
    const weights = Object.fromEntries(
      families.map(family => [
        family,
        [
          ...new Set(
            faces
              .filter(face => face.family === family)
              .map(face => face.weight)
          ),
        ].sort(),
      ])
    );

    expect(families.length).toBeGreaterThan(0);
    expect(weights).toEqual(
      Object.fromEntries(families.map(family => [family, WEIGHT_RANGES]))
    );
  });

  it("a family cut by character starts each weight with a face for every character it draws", () => {
    // Where the ranges of two faces overlap, the browser takes the later
    // face. So the face for every character comes first, and the faces
    // after it name the characters that need another size.
    const firstRanges = Object.fromEntries(
      cutByCharacter.map(({ name, faces: [first] }) => [
        name,
        rangeOf(first.codes ?? []),
      ])
    );

    expect(cutByCharacter.length).toBeGreaterThan(0);
    expect(firstRanges).toEqual(
      Object.fromEntries(cutByCharacter.map(({ name }) => [name, SANS_RANGE]))
    );
  });

  it("the faces after the first name characters of its range, each one once", () => {
    const wrong = cutByCharacter.flatMap(
      ({ name, faces: [first, ...named] }) => {
        const seen = new Set<number>();
        const twice = new Set<number>();
        const outside = new Set<number>();
        for (const face of named) {
          for (const code of face.codes ?? []) {
            if (!first.codes?.has(code)) outside.add(code);
            (seen.has(code) ? twice : seen).add(code);
          }
        }
        return [
          ...(named.every(face => face.codes)
            ? []
            : [`${name}: a later face has no range`]),
          ...(outside.size > 0
            ? [`${name}: outside the first face: ${rangeOf(outside)}`]
            : []),
          ...(twice.size > 0
            ? [`${name}: named twice: ${rangeOf(twice)}`]
            : []),
        ];
      }
    );

    expect(wrong).toEqual([]);
  });

  it("the font stacks name every family, right after the web font", () => {
    const sheet = readStyle("global.css");
    const isMono = (family: string): boolean => family.includes("Mono");
    const sans = families.filter(family => !isMono(family));
    const mono = families.filter(isMono);

    expect(stackOf(sheet, "--font-sans").slice(0, 1 + sans.length)).toEqual([
      "Geist Variable",
      ...sans,
    ]);
    expect(stackOf(sheet, "--font-mono").slice(0, 1 + mono.length)).toEqual([
      "Geist Mono Variable",
      ...mono,
    ]);
  });
});
