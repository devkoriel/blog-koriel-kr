import { describe, expect, it } from "vitest";
import { labelLang } from "@/utils/lang";

describe("labelLang", () => {
  it("marks a label with Hangul in it as Korean", () => {
    expect(labelLang("생각")).toBe("ko");
    expect(labelLang("개발-방법")).toBe("ko");
    expect(labelLang("c++ 입문")).toBe("ko");
  });

  it("marks Hangul that arrives as separate jamo too", () => {
    expect(labelLang("생각".normalize("NFD"))).toBe("ko");
  });

  it("leaves a label without Hangul to the language of its page", () => {
    expect(labelLang("devops")).toBeUndefined();
    expect(labelLang("c++11")).toBeUndefined();
    expect(labelLang("2024")).toBeUndefined();
    expect(labelLang("")).toBeUndefined();
  });
});
