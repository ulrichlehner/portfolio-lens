// Port of io.portfoliolens.core.Isin.

const FORMAT = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;

/** Whether the value is a well-formed ISIN with a correct check digit. */
export function isValid(isin: string | null | undefined): boolean {
  if (isin == null || !FORMAT.test(isin)) return false;
  let digits = "";
  for (const c of isin) {
    digits += c >= "A" && c <= "Z" ? String(c.charCodeAt(0) - 65 + 10) : c;
  }
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}
