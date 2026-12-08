// The two parts of java.time.Duration that the job needs, on seconds as a number: `Duration.parse` for LENS_RUN_TIMEOUT
// and `Duration.toString` for the window of the budget in status.json.

const LONG_MAX = (1n << 63n) - 1n;
const LONG_MIN = -(1n << 63n);
const PATTERN =
  /^([-+]?)P(?:([-+]?[0-9]+)D)?(T(?:([-+]?[0-9]+)H)?(?:([-+]?[0-9]+)M)?(?:([-+]?[0-9]+)(?:[.,]([0-9]{0,9}))?S)?)?$/i;

const inLong = (value: bigint) => value >= LONG_MIN && value <= LONG_MAX;

/**
 * `Duration.parse` (ISO-8601 `PnDTnHnMn.nS`, any letter case, a sign on the whole and on each part) as seconds; null
 * where the text is no duration or a part is beyond the range of a long (DateTimeParseException).
 */
export function parseDuration(text: string): number | null {
  const match = PATTERN.exec(text);
  if (match == null || match[3]?.toUpperCase() === "T") return null;
  const [, sign, days, , hours, minutes, seconds, fraction] = match;
  if (days == null && hours == null && minutes == null && seconds == null) return null;
  const parts = [[days, 86400n], [hours, 3600n], [minutes, 60n], [seconds, 1n]] as const;
  let total = 0n;
  for (const [digits, factor] of parts) {
    if (digits == null) continue;
    const value = BigInt(digits);
    if (!inLong(value) || !inLong(value * factor)) return null;
    total += value * factor;
    if (!inLong(total)) return null;
  }
  // the fraction takes the sign of the seconds
  const nanos = fraction == null || fraction === "" ? 0n : BigInt(fraction.padEnd(9, "0"));
  let nanosTotal = total * 1_000_000_000n + (seconds?.startsWith("-") ? -nanos : nanos);
  if (sign === "-") nanosTotal = -nanosTotal;
  if (!inLong(nanosTotal / 1_000_000_000n)) return null;
  return Number(nanosTotal) / 1e9;
}

/** `Duration.toString` of a duration of zero or more seconds: `PT24H`, `PT15M`, `PT1H30M`, `PT0.5S`, `PT0S`. */
export function durationText(seconds: number): string {
  if (!(seconds >= 0)) throw new RangeError("a duration of zero or more");
  if (seconds === 0) return "PT0S";
  const whole = Math.floor(seconds);
  const nanos = Math.round((seconds - whole) * 1e9);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = whole % 60;
  let out = "PT";
  if (hours !== 0) out += `${hours}H`;
  if (minutes !== 0) out += `${minutes}M`;
  if (rest === 0 && nanos === 0 && out.length > 2) return out;
  out += String(rest);
  if (nanos > 0) out += "." + String(nanos).padStart(9, "0").replace(/0+$/, "");
  return out + "S";
}
