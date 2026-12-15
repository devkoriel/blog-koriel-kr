import { expect, test } from "./fixtures";

/**
 * How far the width of a line set in a stand-in font may be from its width
 * in the web font, as a share of that width.
 */
const WIDTH_TOLERANCE = 0.02;

/** The weights the stand-ins are fitted to: body text and titles. */
const WEIGHTS = [400, 650];

/** Lines from the site: English, and Korean with Latin words in it. */
const SAMPLES = [
  "jinsoo's dev notes",
  "DevOps, Kubernetes, Web3, and infrastructure engineering notes by Jinsoo Heo. Currently building oracle infrastructure at Chronicle.",
  "Boosting Bot Protection with HAProxy and Stick Tables",
  "Run code without any compilers or interpreters, but with ChatGPT (Golang)",
  "현업 DevOps 엔지니어가 Claude Code로 일하는 실제 방법. 설정 구조, MCP 서버 16개, 커스텀 에이전트 30개, 규칙 2,000줄.",
  "Synology NAS로 TeslaMate 운영하고 전기차 라이프 만렙 찍기: 궁극의 TeslaMate 가이드 (feat. 원화 입력, 외부 접속, 토큰 설정)",
];

interface StandInReport {
  /** The stand-in families that the font stack names, in its order. */
  families: string[];
  /** Those whose system font this machine does not have. */
  missing: string[];
  /** One line for each sample that is too wide or too narrow. */
  problems: string[];
}

test("a stand-in font takes the room the web font takes", async ({
  page,
}, testInfo) => {
  await page.goto("/");

  const report = await page.evaluate(
    async ({ samples, weights, tolerance }): Promise<StandInReport> => {
      const WEB_FONT = "Geist Variable";
      const SIZE = 32;

      const stack = getComputedStyle(document.documentElement)
        .getPropertyValue("--font-sans")
        .split(",")
        .map(name => name.trim());
      const families = stack
        .map(name => /^"(Geist Fallback[^"]*)"$/.exec(name)?.[1])
        .filter(name => name !== undefined);
      // What draws the characters that neither font has, Hangul above all.
      const others = stack.filter(name => !name.includes("Geist")).join(", ");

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
            document.fonts.load(
              `${weight} ${SIZE}px "${family}"`,
              samples.join("")
            )
          );
          const faces = (await Promise.all(loads)).flat();
          return (
            faces.length > 0 && faces.every(face => face.status === "loaded")
          );
        } catch {
          return false;
        }
      };

      if (!(await isLoaded(WEB_FONT))) {
        return { families, missing: [], problems: [`${WEB_FONT} is not in`] };
      }

      const missing: string[] = [];
      const problems: string[] = [];
      for (const family of families) {
        if (!(await isLoaded(family))) {
          missing.push(family);
          continue;
        }
        for (const weight of weights) {
          for (const text of samples) {
            const off =
              widthOf(family, weight, text) / widthOf(WEB_FONT, weight, text) -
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
    { samples: SAMPLES, weights: WEIGHTS, tolerance: WIDTH_TOLERANCE }
  );

  for (const family of report.missing) {
    testInfo.annotations.push({
      type: "not checked",
      description: `${family}: this machine does not have its system font`,
    });
  }

  expect(report.families, "the stand-ins named in --font-sans").not.toEqual([]);
  expect(report.missing, "a stand-in that this machine can draw").not.toEqual(
    report.families
  );
  expect(report.problems).toEqual([]);
});
