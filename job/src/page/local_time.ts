// Local times of the page: an instant in a time zone, as the java.time classes give them to the page text, and the
// localized short formats of the English (US) locale (DateTimeFormatter.ofLocalizedTime/ofLocalizedDateTime with
// FormatStyle.SHORT on JDK 21: `4:05 PM`, `3/1/26, 4:05 PM`, with a narrow no-break space before AM and PM).
import type { Clock } from "../core/dates.ts";

/** A clock with the time zone of the page (an IANA zone id): Java's Clock, which has both. */
export interface ZonedClock {
  readonly now: Clock;
  readonly zone: string;
}

/** A local date and time, as `LocalDateTime.toString` without the seconds fraction: `2026-03-01T13:00:00`. */
export type LocalDateTime = string;

/** The local date and time of an instant (ISO text) in a zone. */
export function localDateTimeOf(instant: string, zone: string): LocalDateTime {
  const parts = new Intl.DateTimeFormat("en-CA", {
    // parity: ZoneOffset.UTC prints as "Z", which Intl does not know
    timeZone: zone === "Z" ? "UTC" : zone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}:${part("second")}`;
}

/** The local date (`YYYY-MM-DD`) of an instant in a zone. */
export const localDateOf = (instant: string, zone: string) => localDateTimeOf(instant, zone).substring(0, 10);

const NARROW_SPACE = " ";

function clockText(local: LocalDateTime): string {
  const hour = Number(local.substring(11, 13));
  return `${hour % 12 === 0 ? 12 : hour % 12}:${local.substring(14, 16)}${NARROW_SPACE}${hour < 12 ? "AM" : "PM"}`;
}

/** `DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT)` of a local date and time. */
export const shortTime = (local: LocalDateTime) => clockText(local);

/** `DateTimeFormatter.ofLocalizedDateTime(FormatStyle.SHORT)` of a local date and time. */
export function shortDateTime(local: LocalDateTime): string {
  return `${Number(local.substring(5, 7))}/${Number(local.substring(8, 10))}/${local.substring(2, 4)}, ${
    clockText(local)
  }`;
}
