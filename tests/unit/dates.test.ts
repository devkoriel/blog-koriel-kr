import { describe, expect, it } from "vitest";
import {
  datePartsIn,
  formatDate,
  formatDateAfter,
  formatMonthDay,
  monthName,
} from "@/utils/dates";

const SEOUL = "Asia/Seoul";

// 01:30 on 22 February in Seoul, still the 21st in UTC.
const LATE_ON_THE_21ST_UTC = new Date("2026-02-21T16:30:00Z");

describe("formatDate", () => {
  it("gives the calendar date in the time zone", () => {
    expect(formatDate(LATE_ON_THE_21ST_UTC, SEOUL)).toBe("2026-02-22");
    expect(formatDate(LATE_ON_THE_21ST_UTC, "UTC")).toBe("2026-02-21");
  });

  it("pads the month and the day", () => {
    expect(formatDate(new Date("2016-09-05T03:00:00Z"), SEOUL)).toBe(
      "2016-09-05"
    );
  });

  it("rejects an invalid date", () => {
    expect(() => formatDate(new Date("not a date"), SEOUL)).toThrow(RangeError);
  });
});

describe("formatMonthDay", () => {
  it("gives the month and the day in the time zone", () => {
    expect(formatMonthDay(LATE_ON_THE_21ST_UTC, SEOUL)).toBe("02-22");
    expect(formatMonthDay(LATE_ON_THE_21ST_UTC, "UTC")).toBe("02-21");
  });
});

describe("formatDateAfter", () => {
  const published = new Date("2024-10-09T04:38:09Z");

  it("leaves out the year that the earlier date already names", () => {
    const sameYear = new Date("2024-10-23T13:51:25Z");

    expect(formatDateAfter(sameYear, published, SEOUL)).toBe("10-23");
  });

  it("writes the full date in another year", () => {
    const yearsLater = new Date("2026-01-05T00:00:00Z");

    expect(formatDateAfter(yearsLater, published, SEOUL)).toBe("2026-01-05");
  });

  // 16:00 UTC on 31 December is already 1 January in Seoul.
  it("compares the years in the time zone", () => {
    const newYearInSeoul = new Date("2024-12-31T16:00:00Z");
    const march = new Date("2025-03-01T03:00:00Z");
    const december = new Date("2024-12-30T03:00:00Z");

    expect(formatDateAfter(march, newYearInSeoul, SEOUL)).toBe("03-01");
    expect(formatDateAfter(march, newYearInSeoul, "UTC")).toBe("2025-03-01");
    expect(formatDateAfter(newYearInSeoul, december, SEOUL)).toBe("2025-01-01");
    expect(formatDateAfter(newYearInSeoul, december, "UTC")).toBe("12-31");
  });
});

describe("datePartsIn", () => {
  it("follows the time zone into the next year", () => {
    const newYearInSeoul = new Date("2018-12-31T16:00:00Z");

    expect(datePartsIn(newYearInSeoul, SEOUL)).toEqual({
      year: 2019,
      month: 1,
      day: 1,
    });
  });
});

describe("monthName", () => {
  it.each([
    [1, "January"],
    [2, "February"],
    [12, "December"],
  ])("names month %i %s", (month, name) => {
    expect(monthName(month)).toBe(name);
  });

  it.each([0, 13, 1.5, Number.NaN])("rejects %s", month => {
    expect(() => monthName(month)).toThrow(RangeError);
  });
});
