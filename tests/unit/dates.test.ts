import { describe, expect, it } from "vitest";
import {
  datePartsIn,
  formatDate,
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
