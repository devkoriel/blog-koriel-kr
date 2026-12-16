import { describe, expect, it } from "vitest";
import { leadImage } from "@/utils/lead-image";

/** More text than a post may have before an image that opens it. */
const LONG_OPENING = "가".repeat(120);

describe("leadImage", () => {
  it("names the image that a post opens with", () => {
    const body = "\n![A dashboard](/images/blog/dashboard.webp)\n\nText.\n";

    expect(leadImage(body)).toBe("/images/blog/dashboard.webp");
  });

  it("names it when a title follows the address", () => {
    const body = '![A dashboard](/images/blog/dashboard.webp "The caption")\n';

    expect(leadImage(body)).toBe("/images/blog/dashboard.webp");
  });

  it("names it however long its alt text is", () => {
    const body = `![${LONG_OPENING}](/images/blog/dashboard.webp)\n`;

    expect(leadImage(body)).toBe("/images/blog/dashboard.webp");
  });

  it("names it after a short line of text", () => {
    const body = "In short.\n\n![A dashboard](/images/blog/dashboard.webp)\n";

    expect(leadImage(body)).toBe("/images/blog/dashboard.webp");
  });

  it("keeps the address as it is written", () => {
    const body = "![A review](/images/blog/review%402x.webp)\n";

    expect(leadImage(body)).toBe("/images/blog/review%402x.webp");
  });

  // The text is what a reader sees first then, and an image far down the
  // page is not worth an early request.
  it("names no image when the first one comes after the opening lines", () => {
    const body = `${LONG_OPENING}\n\n![A dashboard](/images/blog/dashboard.webp)\n`;

    expect(leadImage(body)).toBeUndefined();
  });

  it.each([
    ["from another site", "https://example.com/dashboard.webp"],
    ["from another site, without a scheme", "//example.com/dashboard.webp"],
    ["beside the post", "./dashboard.webp"],
  ])("names no image %s", (_case, address) => {
    expect(leadImage(`![A dashboard](${address})\n`)).toBeUndefined();
  });

  // The page loads its first image early, so that is the only one to name.
  it("looks at the first image only", () => {
    const body =
      "![One](https://example.com/one.webp)\n\n![Two](/images/blog/two.webp)\n";

    expect(leadImage(body)).toBeUndefined();
  });

  it("names no image in a post without one", () => {
    expect(
      leadImage("Text with a [link](/posts/other) only.\n")
    ).toBeUndefined();
    expect(leadImage("")).toBeUndefined();
  });
});
