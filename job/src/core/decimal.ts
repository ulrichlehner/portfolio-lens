// The decimal type that stands in for java.math.BigDecimal (design D5), and JSON parsing that keeps every number
// exact, as Gson does when the Java code asks for a BigDecimal.
import { Decimal } from "decimal.js";

/**
 * The scale of a `java.math.BigDecimal`, which a decimal.js value does not keep (`1.50` and `1.5` are one value to it), by
 * instance. The classic page writes some values with their scale (`BigDecimal.toPlainString`), so the scale is carried
 * beside the value where Java's arithmetic gives it a meaning: see `scaleOf` in big_scale.ts and the rules below.
 */
export const SCALES = new WeakMap<Decimal, number>();

/** The scale `new BigDecimal(text)` gives: the digits after the point, less the exponent. */
export function scaleOfText(text: string): number {
  const match = /^[+-]?\d*\.?(\d*)(?:[eE]([+-]?\d+))?$/.exec(text);
  return match == null ? 0 : match[1].length - Number(match[2] ?? 0);
}

/** The scale of a value: the one it was given, else the number of decimal places that its digits need. */
function scaleOfValue(value: Decimal): number {
  return SCALES.get(value) ?? Math.max(0, value.decimalPlaces());
}

/** Wide enough that the product of a rounded quotient and its divisor is exact. */
const WIDE = Decimal.clone({ precision: 1000 });

/**
 * The scale that `BigDecimal.divide(divisor, MathContext)` gives. An exact quotient has the preferred scale (the
 * dividend's less the divisor's) or the scale it needs where that is larger. A quotient that was rounded to the precision
 * keeps all its digits, trailing zeros included: its scale is the precision less the digits before the point.
 */
function quotientScale(dividend: Decimal, divisor: Decimal, quotient: Decimal): number {
  const preferred = scaleOfValue(dividend) - scaleOfValue(divisor);
  if (quotient.isZero()) return preferred;
  if (!new WIDE(quotient).mul(new WIDE(divisor)).eq(new WIDE(dividend))) {
    return (quotient.constructor as Decimal.Constructor).precision - 1 - quotient.e;
  }
  const places = quotient.decimalPlaces();
  if (places > 0 || preferred >= 0) return Math.max(preferred, places);
  // a whole quotient keeps its trailing zeros down to a negative preferred scale
  const digits = quotient.abs().toFixed();
  return Math.max(preferred, digits.replace(/0+$/, "").length - digits.length);
}

/**
 * The scale that `BigDecimal.multiply(multiplicand, MathContext)` gives: the sum of the scales, unless the exact product
 * has more digits than the precision; then it is rounded to the precision and keeps all its digits, trailing zeros
 * included (`1.000 × 1.0500000000000000000` in DECIMAL64 is `1.050000000000000`). Without a MathContext (the precision of
 * `Dec` is never reached) it is the sum of the scales.
 */
function productScale(a: Decimal, b: Decimal, product: Decimal): number {
  const scale = scaleOfValue(a) + scaleOfValue(b);
  const precision = (product.constructor as Decimal.Constructor).precision;
  if (product.isZero() || precision >= WIDE.precision) return scale;
  const exact = new WIDE(a).mul(new WIDE(b));
  // the digits of the unscaled value of the exact product
  if (exact.e + 1 + scale <= precision) return scale;
  return precision - 1 - product.e;
}

type Operation = (this: Decimal, ...args: never[]) => Decimal;

/**
 * Gives the results of the arithmetic of a decimal the scale that BigDecimal's has: a sum or difference the larger scale
 * of its operands, a product the sum of the scales, a quotient `quotientScale`, `toDecimalPlaces(n)` the scale n (as
 * `setScale(n)` and `divide(x, n, mode)`), a negation or absolute value the same scale. The prototype is shared by every
 * clone of Decimal, so this covers all decimals of the job.
 */
function keepScales(): void {
  const proto = Decimal.prototype as unknown as Record<string, Operation>;
  const wrap = (names: readonly string[], scale: (self: Decimal, other: Decimal, result: Decimal) => number) => {
    for (const name of names) {
      const original = proto[name];
      proto[name] = function (this: Decimal, ...args: never[]): Decimal {
        const result = original.apply(this, args);
        const other = args[0] as unknown;
        if (Decimal.isDecimal(other)) SCALES.set(result, scale(this, other, result));
        else if (typeof other === "number" || typeof other === "string") {
          SCALES.set(result, scale(this, decOfText(String(other)), result));
        }
        return result;
      };
    }
  };
  wrap(["plus", "add", "minus", "sub"], (a, b) => Math.max(scaleOfValue(a), scaleOfValue(b)));
  wrap(["times", "mul"], (a, b, r) => productScale(a, b, r));
  wrap(["dividedBy", "div"], (a, b, r) => quotientScale(a, b, r));
  for (const name of ["negated", "neg", "absoluteValue", "abs"]) {
    const original = proto[name];
    proto[name] = function (this: Decimal): Decimal {
      const result = original.call(this);
      SCALES.set(result, scaleOfValue(this));
      return result;
    };
  }
  for (const name of ["toDecimalPlaces", "toDP"]) {
    const original = proto[name];
    proto[name] = function (this: Decimal, ...args: never[]): Decimal {
      const result = original.apply(this, args);
      const places = args[0] as unknown;
      SCALES.set(result, typeof places === "number" ? places : scaleOfValue(this));
      return result;
    };
  }
}

const Base = Decimal.clone({ precision: 100, rounding: Decimal.ROUND_HALF_EVEN });

/** A decimal made from a decimal has its scale. */
class ScaledDecimal extends Base {
  constructor(value: Decimal.Value) {
    super(value);
    // the results of arithmetic are made with `this.constructor`: keep them instances of this class, so that equal values
    // are equal by structure whichever way they were made
    (this as { constructor: unknown }).constructor = ScaledDecimal;
    if (Decimal.isDecimal(value)) {
      const scale = SCALES.get(value as Decimal);
      if (scale !== undefined) SCALES.set(this, scale);
    }
  }
}

/**
 * Decimals for sums and differences of amounts: 100 significant digits, enough that adding and subtracting stay
 * exact like BigDecimal's. Rounding follows the Java code where it rounds. A decimal carries the scale of a BigDecimal
 * (`SCALES`) through its arithmetic.
 */
export const Dec = ScaledDecimal as unknown as Decimal.Constructor;
export type Dec = Decimal;

/** The decimal of a text with the scale of the text. */
export function decOfText(text: string): Decimal {
  const value = new Dec(text);
  SCALES.set(value, scaleOfText(text));
  return value;
}

keepScales();

/** A parsed JSON value whose numbers are exact decimals, read from the number's own text. */
export type Json = null | boolean | string | Decimal | Json[] | { [key: string]: Json };

/** Parses JSON text; every number becomes a decimal of its exact text. Throws SyntaxError like JSON.parse. */
export function parseJson(text: string): Json {
  const reviver = (_key: string, value: unknown, context?: { source?: string }) =>
    typeof value === "number" ? decOfText(context?.source ?? String(value)) : value;
  return JSON.parse(text, reviver as (key: string, value: unknown) => unknown) as Json;
}

export function isDecimal(value: unknown): value is Decimal {
  return Decimal.isDecimal(value);
}

/** BigDecimal's grammar: an optional sign, digits with at most one point, an optional exponent; no spaces. */
const BIG_DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/** The decimal of a text as `new BigDecimal(text)` reads it; null where that throws NumberFormatException. */
export function parseBigDecimal(text: string): Decimal | null {
  return BIG_DECIMAL.test(text) ? decOfText(text) : null;
}

/** MathContext.DECIMAL128: 34 significant digits, half-even. */
export const DECIMAL128 = Decimal.clone({ precision: 34, rounding: Decimal.ROUND_HALF_EVEN });

/**
 * BigDecimal.toString() of a decimal: plain digits, or scientific notation (`1.5E-7`) where the exponent is below -6.
 * A decimal does not remember trailing zeros, so the scale is the number of decimal places that the value needs.
 */
export function bigDecimalString(value: Decimal): string {
  const plain = value.toFixed();
  const negative = plain.startsWith("-");
  const [integer, fraction = ""] = (negative ? plain.substring(1) : plain).split(".");
  const unscaled = (integer + fraction).replace(/^0+(?=.)/, "");
  const adjusted = unscaled.length - 1 - fraction.length;
  if (adjusted >= -6) return plain;
  const mantissa = unscaled.length > 1 ? `${unscaled[0]}.${unscaled.substring(1)}` : unscaled;
  return `${negative ? "-" : ""}${mantissa}E${adjusted}`;
}
