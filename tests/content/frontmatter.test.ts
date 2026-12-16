import { describe, expect, it } from "vitest";
import {
  descriptionProblems,
  isRemoteImage,
  publicPathOf,
} from "./frontmatter";

const ORIGIN = "https://blog.koriel.kr";

/** A plain description of exactly `length` characters. */
const plain = (length: number): string => "가".repeat(length);

describe("descriptionProblems", () => {
  it.each([
    "AWS Lightsail 인스턴스를 만들고 고정 IP와 방화벽, SSH 키를 준비하는 과정.",
    "How HAProxy stick tables track request rates per client and turn bots away.",
  ])("accepts a plain summary: %s", description => {
    expect(descriptionProblems(description)).toEqual([]);
  });

  it.each([
    ["a horizontal rule", `Introduction --- ${plain(30)}`],
    ["a quote marker", `> 이 글은 번역한 글입니다. ${plain(30)}`],
    ["a heading or comment marker", `# Program to display ${plain(30)}`],
    ["a heading or comment marker", `${plain(30)} ## 설치`],
    ["a backtick", `${plain(30)} \`ed\`를 쓴다.`],
    ["a shell prompt", `${plain(30)} $ sudo apt update`],
    ["double spaces", `${plain(30)}  다음 문장.`],
    ["an em or en dash", `${plain(30)} \u2014 코드 포함.`],
    ["an em or en dash", `${plain(30)} 2016\u20132018.`],
  ])("reports %s", (problem, description) => {
    expect(descriptionProblems(description)).toEqual([problem]);
  });

  it.each([
    `${plain(30)} #define 대신 const를 쓰자.`,
    `${plain(30)} C# 코드와 비교한다.`,
    `${plain(30)} 이야기 #1.`,
  ])("lets a # inside a word pass: %s", description => {
    expect(descriptionProblems(description)).toEqual([]);
  });

  it("accepts 30 and 160 characters", () => {
    expect(descriptionProblems(plain(30))).toEqual([]);
    expect(descriptionProblems(plain(160))).toEqual([]);
  });

  it("reports a description under 30 characters", () => {
    expect(descriptionProblems(plain(29))).toEqual(["29 characters, under 30"]);
  });

  it("reports a description over 160 characters", () => {
    expect(descriptionProblems(plain(161))).toEqual([
      "161 characters, over 160",
    ]);
  });

  it("counts a character outside the basic plane once", () => {
    expect(descriptionProblems("𝒳".repeat(160))).toEqual([]);
  });

  it.each(["\n", "\r\n"])("reports a second line after %j", lineBreak => {
    expect(descriptionProblems(`${plain(30)}${lineBreak}${plain(30)}`)).toEqual(
      ["more than one line"]
    );
  });

  it.each(["...", "\u2026", "... ", "\u2026 "])(
    "reports a description that trails off with %j",
    ending => {
      expect(descriptionProblems(`${plain(30)}${ending}`)).toEqual([
        "trails off",
      ]);
    }
  );

  it("lets an ellipsis inside the text pass", () => {
    expect(descriptionProblems(`${plain(30)}... 그래도 끝까지 썼다.`)).toEqual(
      []
    );
  });

  it("reports every problem at once", () => {
    expect(descriptionProblems("> `x`  ...")).toEqual([
      "10 characters, under 30",
      "a quote marker",
      "a backtick",
      "double spaces",
      "trails off",
    ]);
  });
});

describe("isRemoteImage", () => {
  it.each([
    "/images/blog/card.webp",
    "https://blog.koriel.kr/images/blog/card.webp",
    "../../assets/images/card.png",
    "./card.png",
    "card.png",
  ])("is false for %s", value => {
    expect(isRemoteImage(value, ORIGIN)).toBe(false);
  });

  it.each([
    "https://images.unsplash.com/photo-1?w=2000",
    "http://blog.koriel.kr/images/blog/card.webp",
    "//images.unsplash.com/photo-1",
    "https://blog.koriel.kr.example.com/card.webp",
    "HTTPS://IMAGES.UNSPLASH.COM/photo-1",
  ])("is true for %s", value => {
    expect(isRemoteImage(value, ORIGIN)).toBe(true);
  });
});

describe("publicPathOf", () => {
  it("returns a root-relative path as it is", () => {
    expect(publicPathOf("/images/blog/card.webp", ORIGIN)).toBe(
      "/images/blog/card.webp"
    );
  });

  it("drops the site's origin", () => {
    expect(
      publicPathOf("https://blog.koriel.kr/images/blog/card.webp", ORIGIN)
    ).toBe("/images/blog/card.webp");
  });

  it("decodes percent-encoded characters", () => {
    expect(publicPathOf("/images/blog/a%402x.webp", ORIGIN)).toBe(
      "/images/blog/a@2x.webp"
    );
  });

  it("keeps a path whose % encodes nothing", () => {
    expect(publicPathOf("/images/blog/100%.webp", ORIGIN)).toBe(
      "/images/blog/100%.webp"
    );
  });

  it.each([
    "/images/blog/card.webp?v=2",
    "/images/blog/card.webp#top",
    "/images/blog/card.webp?v=2#top",
  ])("drops the query and the fragment of %s", value => {
    expect(publicPathOf(value, ORIGIN)).toBe("/images/blog/card.webp");
  });

  it.each([
    "https://images.unsplash.com/photo-1",
    "//images.unsplash.com/photo-1",
    "../../assets/images/card.png",
  ])("has no public path for %s", value => {
    expect(publicPathOf(value, ORIGIN)).toBeUndefined();
  });
});
