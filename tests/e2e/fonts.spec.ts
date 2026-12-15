import { expect, test } from "./fixtures";

/** The weight of body text. */
const TEXT_WEIGHT = 400;
/** The weight of titles and of bold text. */
const TITLE_WEIGHT = 650;
/** The weights the stand-ins are fitted to. */
const WEIGHTS = [TEXT_WEIGHT, TITLE_WEIGHT];

interface FontStack {
  /** The custom property that holds the stack. */
  property: string;
  webFont: string;
  /** What the names of its stand-in families start with. */
  standIn: string;
  /**
   * How far the width of a line set in a stand-in font may be from its width
   * in the web font, as a share of that width.
   */
  tolerance: number;
  /** Lines from the site, measured at both weights. */
  samples: string[];
  /** Lines the site never sets bold, measured as text only. */
  textSamples?: string[];
}

const STACKS: FontStack[] = [
  {
    property: "--font-sans",
    webFont: "Geist Variable",
    standIn: "Geist Fallback",
    // A hundredth of a line is 3 px on a phone. More than that, and the
    // lines of a post break at other words when the web font comes in.
    tolerance: 0.01,
    // English, and Korean with Latin words in it. Next to a system font,
    // Geist differs most in its digits, its punctuation, and in t, f and
    // the slash, so the lines have plenty of those.
    samples: [
      "jinsoo's dev notes",
      "DevOps, Kubernetes, Web3, and infrastructure engineering notes by Jinsoo Heo. Currently building oracle infrastructure at Chronicle.",
      "Boosting Bot Protection with HAProxy and Stick Tables",
      "Run code without any compilers or interpreters, but with ChatGPT (Golang)",
      "Rate limiting: You can use a stick table to count the number of requests made by each client IP address, and apply a rate limit to prevent excessive requests from the same IP.",
      "Butler Lampson, “Systems,” Butler Lampson, accessed August 5, 2018, https://bwlampson.site/Systems.htm.",
      "현업 DevOps 엔지니어가 Claude Code로 일하는 실제 방법. 설정 구조, MCP 서버 16개, 커스텀 에이전트 30개, 규칙 2,000줄.",
      "Synology NAS로 TeslaMate 운영하고 전기차 라이프 만렙 찍기: 궁극의 TeslaMate 가이드 (feat. 원화 입력, 외부 접속, 토큰 설정)",
      "테슬라 대시 캠, 센트리 캠 영상, NAS로 실시간 백업하기: TeslaUSB 완벽 가이드",
      "지난 1월 11일부터 12일까지 CID에 다녀왔습니다. CID는 미군내 중범죄를 다루는 기관으로 MP와는 조금 다릅니다.",
      "1. TeslaMate, 왜 써야 할까요?",
      "Ken Thompson, 행 편집기를 만들다",
    ],
    // An address in a footnote. Nothing sets one bold, and the bold faces
    // are not fitted to a line that is mostly slashes and digits.
    textSamples: [
      "https://web.archive.org/web/20080520075925/http://www.vmunix.com/vim/wish.html",
    ],
  },
  {
    property: "--font-mono",
    webFont: "Geist Mono Variable",
    standIn: "Geist Mono Fallback",
    // Every character of a mono font is as wide as the next, so one size
    // fits all of them. A third of a percent was enough to move a word of
    // inline code to the next line.
    tolerance: 0.001,
    samples: [
      "decltype",
      "std::for_each(numbers.begin(), numbers.end(), [&sum](int& number) { sum += number; });",
      "$ sudo update-alternatives --install /usr/bin/gcc gcc /usr/bin/gcc-4.8 20",
    ],
  },
];

interface StandInReport {
  /** The stand-in families that the font stack names, in its order. */
  families: string[];
  /** Those whose system font this machine does not have. */
  missing: string[];
  /** One line for each sample that is too wide or too narrow. */
  problems: string[];
}

for (const stack of STACKS) {
  test(`a stand-in font takes the room of ${stack.webFont}`, async ({
    page,
  }, testInfo) => {
    await page.goto("/");

    const report = await page.evaluate(
      async ({
        property,
        webFont,
        standIn,
        tolerance,
        samples,
        textSamples,
        weights,
        textWeight,
      }): Promise<StandInReport> => {
        const SIZE = 32;
        const cases = [
          ...samples.map(text => ({ text, weights })),
          ...textSamples.map(text => ({ text, weights: [textWeight] })),
        ];
        const everyText = cases.map(({ text }) => text).join("");

        const names = getComputedStyle(document.documentElement)
          .getPropertyValue(property)
          .split(",")
          .map(name => name.trim());
        const families = names
          .filter(name => name.startsWith(`"${standIn}`))
          .map(name => name.slice(1, -1));
        // What draws the characters that neither font has, Hangul above all.
        const others = names.filter(name => !name.includes("Geist")).join(", ");

        const box = document.createElement("div");
        box.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font-size:${SIZE}px`;
        document.body.append(box);
        const widthOf = (
          family: string,
          weight: number,
          text: string
        ): number => {
          const span = document.createElement("span");
          span.style.fontFamily = `"${family}", ${others}`;
          span.style.fontWeight = String(weight);
          span.textContent = text;
          box.append(span);
          const { width } = span.getBoundingClientRect();
          span.remove();
          return width;
        };
        const isLoaded = async (family: string): Promise<boolean> => {
          try {
            const loads = weights.map(weight =>
              document.fonts.load(`${weight} ${SIZE}px "${family}"`, everyText)
            );
            const faces = (await Promise.all(loads)).flat();
            return (
              faces.length > 0 && faces.every(face => face.status === "loaded")
            );
          } catch {
            return false;
          }
        };

        if (!(await isLoaded(webFont))) {
          return { families, missing: [], problems: [`${webFont} is not in`] };
        }

        const missing: string[] = [];
        const problems: string[] = [];
        for (const family of families) {
          if (!(await isLoaded(family))) {
            missing.push(family);
            continue;
          }
          for (const { text, weights: textWeights } of cases) {
            for (const weight of textWeights) {
              const off =
                widthOf(family, weight, text) / widthOf(webFont, weight, text) -
                1;
              if (Math.abs(off) > tolerance) {
                const percent = `${off > 0 ? "+" : ""}${(off * 100).toFixed(2)}%`;
                problems.push(
                  `${family} at ${weight}: ${percent} on "${text.slice(0, 32)}"`
                );
              }
            }
          }
        }
        box.remove();
        return { families, missing, problems };
      },
      {
        ...stack,
        textSamples: stack.textSamples ?? [],
        weights: WEIGHTS,
        textWeight: TEXT_WEIGHT,
      }
    );

    for (const family of report.missing) {
      testInfo.annotations.push({
        type: "not checked",
        description: `${family}: this machine does not have its system font`,
      });
    }

    expect(
      report.families,
      `the stand-ins named in ${stack.property}`
    ).not.toEqual([]);
    expect(report.missing, "a stand-in that this machine can draw").not.toEqual(
      report.families
    );
    expect(report.problems).toEqual([]);
  });
}

interface WeightCase {
  path: string;
  /** The part of the page to read. */
  scope: string;
}

/**
 * A stand-in is fitted at two weights, and Geist is a little narrower or
 * wider at any other, so text in another weight moves when the web font
 * comes in. A post is read inside its text only: the old layout around it
 * still sets the title and the row above it in other weights.
 */
const WEIGHT_CASES: WeightCase[] = [
  { path: "/", scope: "body" },
  { path: "/posts", scope: "body" },
  { path: "/tags", scope: "body" },
  { path: "/archives", scope: "body" },
  { path: "/about", scope: "body" },
  // Bold text and a table.
  { path: "/posts/how-i-use-claude-code", scope: ".app-prose" },
  // A table with a head.
  { path: "/posts/udp-tcp-communication-example", scope: ".app-prose" },
  // Footnotes, quotes and italics.
  { path: "/posts/where-vim-came-from", scope: ".app-prose" },
  // Bold text in lists.
  { path: "/posts/synology-nas-teslamate-guide", scope: ".app-prose" },
];

for (const { path, scope } of WEIGHT_CASES) {
  test(`${path} sets Geist only in the weights its stand-ins are fitted to`, async ({
    page,
  }) => {
    await page.goto(path);

    const report = await page.evaluate(
      ({ scope, webFont, weights }) => {
        const root = document.querySelector(scope);
        if (!root) return { read: 0, others: [`no ${scope} on the page`] };

        let read = 0;
        const others = new Map<string, number>();
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const parent = node.parentElement;
          const length = node.textContent?.trim().length ?? 0;
          if (!parent || length === 0) continue;
          if (parent.closest("script, style, template")) continue;
          const style = getComputedStyle(parent);
          if (!style.fontFamily.startsWith(`"${webFont}"`)) continue;
          read += length;
          const weight = Number(style.fontWeight);
          if (weights.includes(weight)) continue;
          const name = `${parent.tagName.toLowerCase()} at ${weight}`;
          others.set(name, (others.get(name) ?? 0) + length);
        }
        return {
          read,
          others: [...others].map(
            ([name, length]) => `${name}: ${length} characters`
          ),
        };
      },
      { scope, webFont: "Geist Variable", weights: WEIGHTS }
    );

    expect(report.read, "characters read").toBeGreaterThan(0);
    expect(report.others).toEqual([]);
  });
}
