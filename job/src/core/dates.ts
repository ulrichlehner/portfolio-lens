// Calendar dates as ISO text (YYYY-MM-DD), with the java.time.LocalDate operations the job uses. ISO text sorts
// and compares like the dates themselves.

const DAY_MS = 86_400_000;

function parts(date: string): [number, number, number] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new RangeError(`not a date: ${date}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function epochDay(date: string): number {
  const [y, m, d] = parts(date);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

function fromEpochDay(day: number): string {
  return new Date(day * DAY_MS).toISOString().substring(0, 10);
}

/** The date of year, month (1-12) and day. */
export function dateOf(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export const yearOf = (date: string) => parts(date)[0];
export const monthOf = (date: string) => parts(date)[1];
export const dayOf = (date: string) => parts(date)[2];

export function lengthOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function plusDays(date: string, days: number): string {
  return fromEpochDay(epochDay(date) + days);
}

/** Like LocalDate.plusMonths: the day is cut to the last day of the target month. */
export function plusMonths(date: string, months: number): string {
  const [y, m, d] = parts(date);
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = total - year * 12 + 1;
  return dateOf(year, month, Math.min(d, lengthOfMonth(year, month)));
}

export const plusYears = (date: string, years: number) => plusMonths(date, years * 12);
export const minusYears = (date: string, years: number) => plusMonths(date, -years * 12);

/** Whole days from a to b, like ChronoUnit.DAYS.between(a, b). */
export function daysBetween(a: string, b: string): number {
  return epochDay(b) - epochDay(a);
}

/** The last day of the date's month. */
export function endOfMonth(date: string): string {
  const [y, m] = parts(date);
  return dateOf(y, m, lengthOfMonth(y, m));
}

export const isBefore = (a: string, b: string) => a < b;
export const isAfter = (a: string, b: string) => a > b;
export const minDate = (a: string, b: string) => (a < b ? a : b);
export const maxDate = (a: string, b: string) => (a > b ? a : b);

/** Whole years from a to b, like ChronoUnit.YEARS.between for a on or before b. */
export function yearsBetween(a: string, b: string): number {
  const years = yearOf(b) - yearOf(a);
  return b.substring(5) < a.substring(5) ? years - 1 : years;
}

/** The clock of a component: the current time. Tests pass a fixed one. */
export type Clock = () => Date;

/** An instant as Instant.toString writes it: ISO text in UTC, fraction digits only where they are not zero. */
export function instantText(date: Date): string {
  return date.toISOString().replace(".000Z", "Z");
}

const INSTANT = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d):([0-5]\d)(?:\.(\d{1,9}))?Z$/;

/** The calendar date of ISO text (YYYY-MM-DD) when it is a real date, else null (LocalDate.parse). */
export function parseDate(text: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return month >= 1 && month <= 12 && day >= 1 && day <= lengthOfMonth(year, month) ? text : null;
}

/** Instant.parse: the instant as Instant.toString writes it, or null where the text is no ISO instant. */
export function parseInstant(text: string): string | null {
  const match = INSTANT.exec(text);
  if (!match || parseDate(text.substring(0, 10)) == null) return null;
  const fraction = (match[7] ?? "").padEnd(9, "0").replace(/(000)+$/, "");
  return `${text.substring(0, 19)}${fraction === "" ? "" : "." + fraction}Z`;
}

/** The instant of the date plus a number of seconds, null where it is beyond the range of dates. */
export function plusSeconds(date: Date, seconds: number): Date | null {
  const result = new Date(date.getTime() + seconds * 1000);
  return Number.isNaN(result.getTime()) ? null : result;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const RFC_1123 =
  /^(?:(Mon|Tue|Wed|Thu|Fri|Sat|Sun), )?(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}) ([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))? (GMT|[+-]\d{4})$/;

/** The instant of an HTTP date such as `Sat, 3 Jan 2026 12:02:00 GMT` (DateTimeFormatter.RFC_1123_DATE_TIME), or null. */
export function parseHttpDate(text: string): Date | null {
  const match = RFC_1123.exec(text);
  if (!match) return null;
  const [year, month, day] = [Number(match[4]), MONTHS.indexOf(match[3]) + 1, Number(match[2])];
  if (day < 1 || day > lengthOfMonth(year, month)) return null;
  const local = Date.UTC(year, month - 1, day, Number(match[5]), Number(match[6]), Number(match[7] ?? 0));
  if (match[1] != null && WEEKDAYS[new Date(local).getUTCDay()] !== match[1]) return null;
  const zone = match[8];
  const offsetMinutes = zone === "GMT"
    ? 0
    : (zone[0] === "-" ? -1 : 1) * (Number(zone.substring(1, 3)) * 60 + Number(zone.substring(3)));
  return new Date(local - offsetMinutes * 60_000);
}

/** Instant.MIN as Instant.toString writes it: the "never" of a deadline that has not been set. */
export const INSTANT_MIN = "-1000000000-01-01T00:00:00Z";

/** Milliseconds since the epoch of ISO instant text; -Infinity for Instant.MIN. Finer digits are cut. */
export function instantMillis(text: string): number {
  return text === INSTANT_MIN ? -Infinity : Date.parse(text);
}

/** The instant as Instant.toString writes it, for milliseconds since the epoch; Instant.MIN for -Infinity. */
export function instantOfMillis(millis: number): string {
  return millis === -Infinity ? INSTANT_MIN : instantText(new Date(millis));
}
