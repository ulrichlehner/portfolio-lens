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
