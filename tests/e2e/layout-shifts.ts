import type { Page } from "@playwright/test";

/** A sum of layout shifts below this counts as none. */
export const SHIFT_BUDGET = 0.01;

export interface ShiftRecord {
  value: number;
  moved: string[];
}

interface ShiftWindow {
  __takeLayoutShifts: () => ShiftRecord[];
}

/** Starts recording layout shifts before the page draws its first frame. */
export async function recordLayoutShifts(page: Page): Promise<void> {
  await page.addInitScript(() => {
    interface ShiftSource {
      node: Node | null;
      previousRect: DOMRectReadOnly;
      currentRect: DOMRectReadOnly;
    }
    interface ShiftEntry extends PerformanceEntry {
      value: number;
      hadRecentInput: boolean;
      sources: ShiftSource[];
    }

    const shifts: { value: number; moved: string[] }[] = [];
    const describe = ({ node, previousRect, currentRect }: ShiftSource) => {
      const element = node instanceof Element ? node : node?.parentElement;
      const name = element
        ? `${element.tagName.toLowerCase()}.${(element.getAttribute("class") ?? "").split(" ")[0]}`
        : "?";
      const from = `${Math.round(previousRect.x)},${Math.round(previousRect.y)} ${Math.round(previousRect.width)}x${Math.round(previousRect.height)}`;
      const to = `${Math.round(currentRect.x)},${Math.round(currentRect.y)} ${Math.round(currentRect.width)}x${Math.round(currentRect.height)}`;
      return `${name} [${from}] to [${to}]`;
    };
    const keep = (entries: PerformanceEntryList): void => {
      for (const entry of entries as ShiftEntry[]) {
        // A shift right after the reader acted is one they asked for.
        if (entry.hadRecentInput) continue;
        shifts.push({
          value: entry.value,
          moved: entry.sources.map(describe),
        });
      }
    };
    const observer = new PerformanceObserver(list => keep(list.getEntries()));
    observer.observe({ type: "layout-shift", buffered: true });

    (
      window as unknown as { __takeLayoutShifts: () => typeof shifts }
    ).__takeLayoutShifts = () => {
      keep(observer.takeRecords());
      return shifts;
    };
  });
}

/** The shifts so far, once the fonts are in and two more frames are drawn. */
export async function layoutShifts(page: Page): Promise<ShiftRecord[]> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );
  });
  return page.evaluate(() =>
    (window as unknown as ShiftWindow).__takeLayoutShifts()
  );
}

export const shiftTotal = (shifts: readonly ShiftRecord[]): number =>
  shifts.reduce((sum, shift) => sum + shift.value, 0);

export const shiftReport = (shifts: readonly ShiftRecord[]): string =>
  shifts
    .map(shift => `${shift.value.toFixed(4)}: ${shift.moved.join("; ")}`)
    .join("\n");
