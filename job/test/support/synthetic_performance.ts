// Port of io.portfoliolens.testing.SyntheticPerformance: invented Portfolio Performance answers for the performance
// section: trades, performance and instrument performance for five available periods, and a benchmark price series.
// Amounts, names and dates are invented.
import { daysBetween, minusYears, plusDays } from "../../src/core/dates.ts";
import { stretchesOf } from "../../src/core/stretches.ts";
import type { HttpGet } from "../../src/http/http_get.ts";
import type { FakePpServer } from "./fake_pp_server.ts";
import { FILE_ID } from "./fake_pp_server.ts";
import { fixed, javaDouble, padded } from "./java_format.ts";

export const VALUATION = "2026-07-20";
export const FIRST_TRADE = "2023-03-06";
const FILE = "/v1/files/" + FILE_ID;

/**
 * Opening date and the scale of the figures for each available period: year to date, 1 year, 2 years, 3 years, since
 * first trade. 5 and 10 years would start before the first trade and are not available.
 */
const OPENINGS = ["2025-12-31", "2025-07-20", "2024-07-20", "2023-07-20", "2023-03-05"];
const SCALES = [0.4, 1.0, 1.6, 2.2, 2.6];

const METRICS = "&taxesAndFees=excluded&metrics=valuation,gains,income,expenses,moneyWeighted,timeWeighted,risk";

function uuid(i: number): string {
  // the first four are the instruments of the standard synthetic file, so they have a kind
  return i <= 4 ? `00000000-0000-4000-8000-${padded(i, 12)}` : `00000000-0000-4000-8100-${padded(i, 12)}`;
}

function name(i: number): string {
  switch (i) {
    case 1:
      return "Synthetic World Equity ETF";
    case 2:
      return "Synthetic US Share";
    case 3:
      return "Synthetic German Share";
    case 4:
      return "Synthetic All-World ETF";
    default:
      return "Synthetic Holding " + i;
  }
}

const amount = (value: number) => `{"value":${fixed(value, 2)},"currency":"EUR"}`;
const round = (value: number) => Math.round(value * 100.0) / 100.0;
const sold = (i: number) => i % 6 === 0;
const recent = (i: number) => i % 10 === 5;
/** Instrument 2 has a trade warning and no trades. */
const warned = (i: number) => i === 2;

/** Registers the answers of every period for `n` instruments. */
export function serve(pp: FakePpServer, n: number, losingLots = false, closing: string = VALUATION): void {
  pp.answerPath(FILE + "/trades", 200, trades(n, losingLots));
  const openings = [OPENINGS[0], minusYears(closing, 1), minusYears(closing, 2), minusYears(closing, 3), OPENINGS[4]];
  for (let p = 0; p < OPENINGS.length; p++) {
    const query = `?openingDate=${openings[p]}&closingDate=${closing}`;
    pp.answer(
      `${FILE}/performance${query}&reportingCurrency=EUR&costMethod=fifo`,
      200,
      performance(n, openings[p], SCALES[p]),
    );
    pp.answer(
      `${FILE}/performance/instruments${query}&reportingCurrency=EUR&costMethod=fifo${METRICS}`,
      200,
      instruments(n, openings[p], SCALES[p]),
    );
  }
  serveStretches(pp, n, closing, openings);
  // a file whose first trade is on 2024-03-06 opens its since-first-trade period here
  const late = `?openingDate=2024-03-05&closingDate=${closing}`;
  pp.answer(`${FILE}/performance${late}&reportingCurrency=EUR&costMethod=fifo`, 200, performance(n, "2024-03-05", 1.8));
  pp.answer(
    `${FILE}/performance/instruments${late}&reportingCurrency=EUR&costMethod=fifo${METRICS}`,
    200,
    instruments(n, "2024-03-05", 1.8),
  );
}

/**
 * Registers the answers of every stretch of the periods opening on `openings` (change add-new-page-drove-view):
 * quarters or calendar years, with figures scaled by the stretch's length, larger in odd years, so the gap changes from
 * stretch to stretch.
 */
function serveStretches(pp: FakePpServer, n: number, closing: string, openings: readonly string[]): void {
  const served = new Set<string>();
  // a stretch that is a whole period keeps the period's answer
  for (const opening of openings) served.add(`?openingDate=${opening}&closingDate=${closing}`);
  for (const opening of openings) {
    for (const w of stretchesOf(opening, closing)) {
      const query = `?openingDate=${w.opening}&closingDate=${w.closing}`;
      if (served.has(query)) continue;
      served.add(query);
      const days = daysBetween(w.opening, w.closing);
      const scale = round(days / 365.0 * (Number(w.closing.substring(0, 4)) % 2 === 1 ? 1.4 : 0.5));
      pp.answer(
        `${FILE}/performance${query}&reportingCurrency=EUR&costMethod=fifo`,
        200,
        performance(n, w.opening, scale),
      );
      pp.answer(
        `${FILE}/performance/instruments${query}&reportingCurrency=EUR&costMethod=fifo${METRICS}`,
        200,
        instruments(n, w.opening, scale),
      );
    }
  }
}

/** Registers the answers of a compared window opening on `opening` and closing on the valuation date (change comparison-start). */
export function serveWindow(pp: FakePpServer, n: number, opening: string): void {
  const query = `?openingDate=${opening}&closingDate=${VALUATION}`;
  pp.answer(`${FILE}/performance${query}&reportingCurrency=EUR&costMethod=fifo`, 200, performance(n, opening, 2.0));
  pp.answer(
    `${FILE}/performance/instruments${query}&reportingCurrency=EUR&costMethod=fifo${METRICS}`,
    200,
    instruments(n, opening, 2.0),
  );
}

/** An open lot of instrument `i` far enough below its entry value to fire the lot-at-loss rule. */
const losing = (i: number) => i % 5 === 1 && !sold(i) && !recent(i);

export function trades(n: number, losingLots = false): string {
  let out =
    `{"reportingCurrency":"EUR","valuationDate":"${VALUATION}","grouping":"per-lot","warnings":[{"instrument":{"uuid":"${
      uuid(2)
    }","name":"${name(2)}","currencyCode":null},"code":"c","message":"x"}],"items":[`;
  let first = true;
  for (let i = 1; i <= n; i++) {
    if (warned(i)) continue;
    const start = i === 1 ? FIRST_TRADE : recent(i) ? plusDays(VALUATION, -12) : plusDays("2023-04-03", i * 3);
    const entry = 800 + 40 * (i % 13);
    const current = losingLots && losing(i) ? entry * (0.9 - (i % 7) * 0.03) : entry * (1 + ((i * 7) % 23 - 8) / 100.0);
    const end = sold(i) ? plusDays(VALUATION, -60) + "T00:00:00" : null;
    if (!first) out += ",";
    first = false;
    out +=
      `{"status":"${sold(i) ? "closed" : "open"}","direction":"long","instrument":{"uuid":"${uuid(i)}","name":"${
        name(i)
      }","currencyCode":"EUR"},"start":"${start}T00:00:00","end":${end == null ? "null" : `"${end}"`},"shares":${
        10 + i % 13
      },"entryValue":${amount(entry)},"exitValue":${amount(current)},"profitLoss":${amount(current - entry)},` +
      `"holdingPeriodDays":${daysBetween(start, VALUATION)},"irr":0.05,"return":${fixed(current / entry - 1, 4)}}`;
    if (losingLots && losing(i) && i % 10 === 1) {
      const later = plusDays(start, 200);
      const second = entry * 1.1;
      const now = second * 0.85;
      out += `,{"status":"open","direction":"long","instrument":{"uuid":"${uuid(i)}","name":"${
        name(i)
      }","currencyCode":"EUR"},"start":"${later}T00:00:00","end":null,"shares":${5 + i % 7},"entryValue":${
        amount(second)
      },"exitValue":${amount(now)},"profitLoss":${amount(now - second)},"holdingPeriodDays":${
        daysBetween(later, VALUATION)
      },"irr":-0.05,"return":${fixed(now / second - 1, 4)}}`;
    }
  }
  return out + "]}";
}

function performance(n: number, opening: string, scale: number): string {
  let open = 0, unrealized = 0, realized = 0, income = 0, fees = 0, taxes = 0;
  for (let i = 1; i <= n; i++) {
    const d = figures(i, scale);
    open += d[0];
    unrealized += d[1];
    realized += d[2];
    income += d[3];
    fees += d[4];
    taxes += d[5];
  }
  const currency = round(0.5 * scale);
  const cash = 12.34;
  const deposits = round(5000 * scale);
  const change = unrealized + realized + income + cash - fees - taxes + currency;
  return `{"openingDate":"${opening}","closingDate":"${VALUATION}","reportingCurrency":"EUR","costMethod":"fifo",` +
    `"ttwror":${fixed(0.0537 * scale, 4)},"irr":${fixed(0.061 * scale, 4)},"breakdown":{"openingValue":${
      amount(open)
    },"unrealizedCapitalGains":${amount(unrealized)},"realizedCapitalGains":${amount(realized)},"income":${
      amount(income + cash)
    },"fees":${amount(-fees)},"taxes":${amount(-taxes)},"currencyGains":${amount(currency)},"netDeposits":${
      amount(deposits)
    },"closingValue":${amount(open + change + deposits)}}}`;
}

/** Opening value, unrealized gains, realized gains, dividends, fees, taxes of instrument `i`. */
function figures(i: number, scale: number): number[] {
  const r = ((i * 7) % 23 - 8) / 100.0;
  const open = recent(i) ? 0 : 1000 + 150 * (i % 7);
  const base = recent(i) ? 900 : open;
  const unrealized = sold(i) ? 0 : round(base * r * scale);
  const realized = sold(i) ? round(base * r * scale) : i % 4 === 0 ? round(35.5 * scale) : 0;
  const dividends = i % 3 === 0 ? round(12.5 * scale * (1 + i % 3)) : 0;
  const fees = i % 2 === 0 ? 2.5 : 1.5;
  const taxes = i % 5 === 0 ? 3.2 : 0;
  return [open, unrealized, realized, dividends, fees, taxes];
}

function instruments(n: number, opening: string, scale: number): string {
  let out = `{"openingDate":"${opening}","closingDate":"${VALUATION}","reportingCurrency":"EUR","items":[`;
  for (let i = 1; i <= n; i++) {
    const d = figures(i, scale);
    const r = ((i * 7) % 23 - 8) / 100.0 * scale;
    const closing = sold(i) ? 0 : d[0] + d[1];
    const shares = sold(i) ? 0 : 10 + i % 13;
    const ttwror = i % 17 === 0 ? "null" : fixed(r, 4);
    if (i > 1) out += ",";
    out +=
      `{"uuid":"${uuid(i)}","name":"${name(i)}","currencyCode":"EUR","valuation":{"shares":${
        javaDouble(shares)
      },"openingValue":${amount(d[0])},"closingValue":${amount(closing)},"periodCostBasis":${amount(d[0])}},` +
      `"gains":{"realizedCapitalGains":${amount(d[2])},"realizedCurrencyComponent":${amount(round(d[2] * 0.1))},` +
      `"unrealizedCapitalGains":${amount(d[1])},"unrealizedCurrencyComponent":${amount(round(d[1] * 0.1))}},` +
      `"income":{"dividends":${amount(d[3])},"dividendCount":${d[3] > 0 ? 2 : 0}},"expenses":{"fees":${
        amount(d[4])
      },"taxes":${
        amount(d[5])
      }},"moneyWeighted":{"irr":null},"timeWeighted":{"ttwror":${ttwror},"ttwrorAnnualized":null},` +
      `"risk":{"volatility":${fixed(0.12 + (i % 9) / 100.0, 4)},"semiVolatility":null,"maxDrawdown":${
        fixed(0.03 + (i % 11) / 100.0, 4)
      },"longestDrawdownDays":12}}`;
  }
  return out + "]}";
}

/** Answers the benchmark profile and daily quotes of `isin`; every other request goes to `delegate`. */
export function withBenchmark(
  delegate: HttpGet,
  isin: string,
  lastDay: string = VALUATION,
  firstDay = "2020-01-01",
): HttpGet {
  return (url, headers) => {
    if (url.hostname === "api.eulerpool.com" && url.pathname.endsWith("/etf/profile/" + isin)) {
      return Promise.resolve({
        status: 200,
        body: '{"currency":"EUR","name":"Synthetic All-World Accumulating ETF"}',
        headers: {},
      });
    }
    if (url.hostname === "api.eulerpool.com" && url.pathname.endsWith("/etf/quotes/" + isin)) {
      return Promise.resolve({ status: 200, body: quotes(firstDay, lastDay), headers: {} });
    }
    return delegate(url, headers);
  };
}

function quotes(firstDay: string, lastDay: string): string {
  let out = "[";
  let first = true;
  let day = 0;
  for (let date = firstDay; date <= lastDay; date = plusDays(date, 1), day++) {
    // 1 = Monday ... 7 = Sunday
    const weekday = (new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7 + 1;
    if (weekday > 5) continue;
    const price = 100 + day * 0.02 + 6 * Math.sin(day / 90.0);
    if (!first) out += ",";
    first = false;
    out += `[${Date.parse(date + "T00:00:00Z")},${fixed(price, 2)}]`;
  }
  return out + "]";
}
