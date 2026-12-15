import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** The stylesheet that defines the tokens: the light values, then the dark. */
const TOKEN_SHEET = fileURLToPath(
  new URL("../src/styles/global.css", import.meta.url)
);

export interface ThemedColor {
  light: string;
  dark: string;
}

/** The value of a color token in each theme, such as "surface" or "ink-2". */
export function readColorToken(
  name: string,
  sheet: string = readFileSync(TOKEN_SHEET, "utf8")
): ThemedColor {
  const declaration = new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6});`, "gi");
  const values = [...sheet.matchAll(declaration)].map(match => match[1]);
  if (values.length !== 2) {
    throw new Error(
      `Expected a light and a dark value of --color-${name}, found ${values.length}`
    );
  }
  return { light: values[0], dark: values[1] };
}
