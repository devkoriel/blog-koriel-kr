import { describe, expect, it } from "vitest";
import { contrastRatio, luminance } from "../color";

describe("luminance", () => {
  it("runs from black at 0 to white at 1", () => {
    expect(luminance("#000000")).toBe(0);
    expect(luminance("#ffffff")).toBeCloseTo(1, 10);
  });

  it("weighs green above red, and red above blue", () => {
    expect(luminance("#00ff00")).toBeGreaterThan(luminance("#ff0000"));
    expect(luminance("#ff0000")).toBeGreaterThan(luminance("#0000ff"));
  });

  it("reads capital letters too", () => {
    expect(luminance("#ABCDEF")).toBe(luminance("#abcdef"));
  });

  it("refuses a color that is not written as #rrggbb", () => {
    expect(() => luminance("#fff")).toThrow("Not a #rrggbb color: #fff");
    expect(() => luminance("red")).toThrow("Not a #rrggbb color: red");
  });
});

describe("contrastRatio", () => {
  it("is 21 for black on white", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 10);
  });

  it("is 1 for a color on itself", () => {
    expect(contrastRatio("#59636e", "#59636e")).toBe(1);
  });

  it("is the same whichever color is the text", () => {
    expect(contrastRatio("#0550ae", "#f3f3f1")).toBe(
      contrastRatio("#f3f3f1", "#0550ae")
    );
  });

  it("gives the gray that just passes AA on white its 4.54", () => {
    expect(contrastRatio("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
  });
});
