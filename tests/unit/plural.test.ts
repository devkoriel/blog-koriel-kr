import { describe, expect, it } from "vitest";
import { counted, nounFor } from "@/utils/plural";

describe("nounFor", () => {
  it("keeps the noun for one", () => {
    expect(nounFor(1, "post")).toBe("post");
  });

  it("adds an s for any other count, none included", () => {
    expect(nounFor(0, "post")).toBe("posts");
    expect(nounFor(2, "post")).toBe("posts");
    expect(nounFor(36, "tag")).toBe("tags");
  });
});

describe("counted", () => {
  it("puts the count before the noun in the right number", () => {
    expect(counted(1, "post")).toBe("1 post");
    expect(counted(12, "post")).toBe("12 posts");
    expect(counted(0, "tag")).toBe("0 tags");
  });
});
