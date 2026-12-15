import { describe, expect, it } from "vitest";
import { compareText } from "@/utils/compare";

describe("compareText", () => {
  // A locale-aware order puts "a" before "B" and moves Hangul around with
  // the locale of the machine. This one is the same on every machine.
  it("orders text by code unit: capitals, then small letters, then Hangul", () => {
    const sorted = ["b", "가", "B", "a", "A", "10", "9"].sort(compareText);

    expect(sorted).toEqual(["10", "9", "A", "B", "a", "b", "가"]);
  });

  it("answers zero for equal text", () => {
    expect(compareText("go", "go")).toBe(0);
  });

  it("answers with opposite signs when the arguments swap", () => {
    expect(compareText("c", "cpp")).toBeLessThan(0);
    expect(compareText("cpp", "c")).toBeGreaterThan(0);
  });
});
