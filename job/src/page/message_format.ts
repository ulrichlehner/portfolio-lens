// The part of java.text.MessageFormat that the page texts use, in the English (US) locale: `{n}`, `{n,number}`,
// `{n,number,integer}` and `{n,choice,...}`, with single quotes that quote text (`''` is one quote). A number argument
// is written like NumberFormat.getInstance(Locale.US): grouped by thousands, at most three decimals, half-even. A
// placeholder without an argument stays as it is.

export type Argument = string | number;

/** `NumberFormat.getInstance(Locale.US).format(value)` for a whole or a decimal number. */
export function formatNumber(value: number, integer = false): string {
  const negative = value < 0 || Object.is(value, -0);
  const scale = integer ? 0 : 3;
  const [whole, fraction = ""] = Math.abs(value).toFixed(20).split(".");
  const grown = BigInt(whole + fraction.substring(0, scale).padEnd(scale, "0"));
  const rest = fraction.substring(scale).replace(/0+$/, "");
  let digits = grown;
  if (rest !== "") {
    const first = Number(rest[0]);
    const tie = first === 5 && rest.length === 1;
    if (first > 5 || (first === 5 && !tie) || (tie && grown % 2n === 1n)) digits = grown + 1n;
  }
  const text = digits.toString().padStart(scale + 1, "0");
  const integerPart = text.substring(0, text.length - scale).replace(/\B(?=(\d{3})+$)/g, ",");
  const fractionPart = text.substring(text.length - scale).replace(/0+$/, "");
  // like DecimalFormat, a negative number that rounds to zero keeps its sign
  const sign = negative ? "-" : "";
  return sign + integerPart + (fractionPart === "" ? "" : "." + fractionPart);
}

interface Choice {
  readonly limit: number;
  readonly strict: boolean;
  readonly text: string;
}

/** The choices of a choice format pattern such as `0#none|1#one|1<{0} many`. */
function choices(pattern: string): Choice[] {
  return pattern.split("|").map((part) => {
    const match = /^([^#<]*)([#<])([\s\S]*)$/.exec(part)!;
    return { limit: Number(match[1]), strict: match[2] === "<", text: match[3] };
  });
}

/** ChoiceFormat.format: the last choice whose limit the number reaches, the first one below all of them. */
function choose(options: readonly Choice[], value: number): string {
  let index = 0;
  options.forEach((option, at) => {
    if (option.strict ? value > option.limit : value >= option.limit) index = at;
  });
  return options[index].text;
}

/** A pattern with its arguments, as `MessageFormat.format(pattern, arguments)` writes it. */
export function format(pattern: string, ...args: readonly Argument[]): string {
  let out = "";
  let at = 0;
  let quoted = false;
  while (at < pattern.length) {
    const c = pattern[at];
    if (c === "'") {
      if (pattern[at + 1] === "'") {
        out += "'";
        at += 2;
      } else {
        quoted = !quoted;
        at++;
      }
    } else if (c === "{" && !quoted) {
      let depth = 1;
      let end = at + 1;
      while (depth > 0) {
        if (pattern[end] === "{") depth++;
        else if (pattern[end] === "}") depth--;
        end++;
      }
      out += element(pattern.substring(at + 1, end - 1), args);
      at = end;
    } else {
      out += c;
      at++;
    }
  }
  return out;
}

/** One `{...}` of a pattern: the argument, its type and its style. */
function element(body: string, args: readonly Argument[]): string {
  const [index, type, ...style] = body.split(",");
  const argument = args[Number(index)];
  if (argument === undefined) return `{${body}}`;
  if (type === undefined) return typeof argument === "number" ? formatNumber(argument) : argument;
  if (type.trim() === "choice") {
    const text = choose(choices(style.join(",")), Number(argument));
    return text.includes("{") ? format(text, ...args) : text;
  }
  return formatNumber(Number(argument), style.join(",").trim() === "integer");
}
