// Port of io.portfoliolens.page.Values: the text formats of the page, always in English notation: percentages of a
// fraction, dates, local date-times and amounts with their currency code.
import type { LocalDateTime } from "./local_time.ts";
import type { Money } from "../core/money.ts";

/** The decimal digits of the exact value of a number, as the integer `round(abs * 10^scale)` rounded half-even. */
function scaledHalfEven(value: number, scale: number): bigint {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, Math.abs(value));
  const bits = view.getBigUint64(0);
  const exponent = Number((bits >> 52n) & 0x7ffn);
  const fraction = bits & ((1n << 52n) - 1n);
  // |value| = mantissa * 2^shift
  const mantissa = exponent === 0 ? fraction : fraction | (1n << 52n);
  const shift = (exponent === 0 ? 1 : exponent) - 1075;
  const scaled = mantissa * 10n ** BigInt(scale);
  if (shift >= 0) return scaled << BigInt(shift);
  const divisor = 1n << BigInt(-shift);
  const quotient = scaled / divisor;
  const twice = (scaled % divisor) * 2n;
  return twice > divisor || (twice === divisor && quotient % 2n === 1n) ? quotient + 1n : quotient;
}

/** A percentage of a fraction (0.5 is 50.00%), as `new DecimalFormat("0.00%")` writes a double. */
export class PercentFormat {
  format(fraction: number): string {
    // DecimalFormat multiplies the double by 100, then rounds the exact value of the product half-even
    const negative = fraction < 0 || Object.is(fraction, -0);
    const hundredths = scaledHalfEven(fraction * 100, 2);
    const text = hundredths.toString().padStart(3, "0");
    return `${negative ? "-" : ""}${text.substring(0, text.length - 2)}.${text.substring(text.length - 2)}%`;
  }
}

/** The date as ISO text. */
export class DateFormat {
  format(date: string): string {
    return date;
  }
}

/** A local date-time as `yyyy-MM-dd HH:mm`. */
export class DateTimeFormat {
  format(dateTime: LocalDateTime): string {
    return `${dateTime.substring(0, 10)} ${dateTime.substring(11, 16)}`;
  }
}

/** An amount with its currency code, for example `EUR 1,234.56`. */
export class MoneyFormat {
  format(money: Money): string {
    const cents = Math.abs(money.amount);
    const units = Math.trunc(cents / 100).toString().replace(/\B(?=(\d{3})+$)/g, ",");
    return `${money.currencyCode} ${money.amount < 0 ? "-" : ""}${units}.${String(cents % 100).padStart(2, "0")}`;
  }
}

export const Values = {
  Percent: new PercentFormat(),
  Percent2: new PercentFormat(),
  Date: new DateFormat(),
  DateTime: new DateTimeFormat(),
  Money: new MoneyFormat(),
} as const;
