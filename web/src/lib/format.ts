// Every figure of the page goes through these functions, so signs, separators and rounding are the same everywhere.

export const MINUS = '−';

const symbols: Record<string, string> = { EUR: '€', USD: '$', GBP: '£', CHF: 'CHF ', JPY: '¥' };

/** Digits with thousands separators and a fixed number of decimals; no sign. */
export function digits(value: number, decimals = 2): string {
  return Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function sign(value: number, signed: boolean, decimals: number): string {
  const rounded = Number(Math.abs(value).toFixed(decimals));
  if (rounded === 0) return '';
  if (value < 0) return MINUS;
  return signed ? '+' : '';
}

/** An amount with its currency symbol, for example "€2,065.59", "−€12.30" or, signed, "+€4.10". */
export function money(value: number, currency: string, opts: { signed?: boolean; decimals?: number } = {}): string {
  const decimals = opts.decimals ?? 2;
  const symbol = symbols[currency] ?? currency + ' ';
  return sign(value, opts.signed ?? false, decimals) + symbol + digits(value, decimals);
}

/** A short amount for narrow axes: "€950", "+€12k", "−€1.5m" (thousands and millions, at most one decimal). */
export function moneyShort(value: number, currency: string, opts: { signed?: boolean } = {}): string {
  const symbol = symbols[currency] ?? currency + ' ';
  const abs = Math.abs(value);
  const [scaled, unit] = abs >= 1e6 ? [abs / 1e6, 'm'] : abs >= 1e3 ? [abs / 1e3, 'k'] : [abs, ''];
  const shown = unit ? Number(scaled.toFixed(scaled < 10 ? 1 : 0)).toString() : digits(scaled, 0);
  return sign(value, opts.signed ?? false, 0) + symbol + shown + unit;
}

/** A fraction as a percentage, for example 0.0182 as "1.8%" or, signed, "+1.8%". */
export function percent(fraction: number, opts: { signed?: boolean; decimals?: number } = {}): string {
  const decimals = opts.decimals ?? 1;
  const value = fraction * 100;
  return sign(value, opts.signed ?? false, decimals) + digits(value, decimals) + '%';
}

/** A difference of two fractions in percentage points, for example "−7.1 pp". */
export function points(fraction: number, opts: { signed?: boolean; decimals?: number } = {}): string {
  const decimals = opts.decimals ?? 1;
  const value = fraction * 100;
  return sign(value, opts.signed ?? true, decimals) + digits(value, decimals) + ' pp';
}

/**
 * The parts of a formatted figure: digits keep tabular figures, separators do not, so "1,978" shows no gap in fonts
 * whose tabular comma is as wide as a digit.
 */
export function parts(text: string): { text: string; sep: boolean }[] {
  const out: { text: string; sep: boolean }[] = [];
  for (const m of text.matchAll(/[,.]|[^,.]+/g)) {
    const sep = m[0] === ',' || m[0] === '.';
    const last = out[out.length - 1];
    if (last && last.sep === sep) last.text += m[0];
    else out.push({ text: m[0], sep });
  }
  return out;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "20 Jul 2026". */
export function day(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** "Jul ’26". */
export function month(iso: string): string {
  const [y, m] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ’${String(y).slice(2)}`;
}
