/** A calendar date. `month` runs from 1 to 12. */
export interface DateParts {
  year: number;
  month: number;
  day: number;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const twoDigits = (value: number): string => String(value).padStart(2, "0");

/** The calendar date that `date` falls on in `timeZone`, an IANA zone name. */
export function datePartsIn(date: Date, timeZone: string): DateParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const read = (type: "year" | "month" | "day"): number =>
    Number(parts.find(part => part.type === type)?.value);

  return { year: read("year"), month: read("month"), day: read("day") };
}

/** `YYYY-MM-DD` in the given time zone. */
export function formatDate(date: Date, timeZone: string): string {
  const { year, month, day } = datePartsIn(date, timeZone);
  return `${year}-${twoDigits(month)}-${twoDigits(day)}`;
}

/** `MM-DD` in the given time zone. */
export function formatMonthDay(date: Date, timeZone: string): string {
  const { month, day } = datePartsIn(date, timeZone);
  return `${twoDigits(month)}-${twoDigits(day)}`;
}

/**
 * A date written next to an earlier one: `MM-DD` when both fall in the same
 * year in the time zone, since the earlier date already names it, and
 * `YYYY-MM-DD` otherwise.
 */
export function formatDateAfter(
  date: Date,
  earlier: Date,
  timeZone: string
): string {
  const sameYear =
    datePartsIn(date, timeZone).year === datePartsIn(earlier, timeZone).year;
  return sameYear ? formatMonthDay(date, timeZone) : formatDate(date, timeZone);
}

/** The English name of a month from 1 to 12. */
export function monthName(month: number): string {
  const name = MONTH_NAMES[month - 1];
  if (name === undefined) {
    throw new RangeError(`Expected a month from 1 to 12, got ${month}.`);
  }
  return name;
}
