import { describe, expect, it } from "vitest";
import { luminance } from "../color";
import { readColorToken } from "../tokens";

const SHEET = `
  :root { --color-ink: #111111; --color-ink-2: #222222; }
  .dark { --color-ink: #eeeeee; --color-ink-2: #dddddd; }
`;

describe("readColorToken", () => {
  it("reads the light and the dark value of a token", () => {
    expect(readColorToken("ink-2", SHEET)).toEqual({
      light: "#222222",
      dark: "#dddddd",
    });
  });

  it("does not take a longer name for the token", () => {
    expect(readColorToken("ink", SHEET)).toEqual({
      light: "#111111",
      dark: "#eeeeee",
    });
  });

  it("says so when a token does not have its two values", () => {
    expect(() => readColorToken("accent", SHEET)).toThrow(
      "Expected a light and a dark value of --color-accent, found 0"
    );
    expect(() =>
      readColorToken("ink", ":root { --color-ink: #111111; }")
    ).toThrow("Expected a light and a dark value of --color-ink, found 1");
  });

  it("reads the tokens of the site, the light theme first", () => {
    const page = readColorToken("bg");
    const text = readColorToken("ink");

    expect(luminance(page.light)).toBeGreaterThan(0.9);
    expect(luminance(page.dark)).toBeLessThan(0.1);
    expect(luminance(text.light)).toBeLessThan(0.1);
    expect(luminance(text.dark)).toBeGreaterThan(0.7);
  });
});
