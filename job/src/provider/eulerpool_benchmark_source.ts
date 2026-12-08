// Port of io.portfoliolens.provider.EulerpoolBenchmarkSource: benchmark prices and exchange rates from the Eulerpool
// API: the profile of the ISIN (for the currency of its price series), its quotes, and the daily rate between two
// currencies. It shares the transport, the key handling and the request budget of the fund composition provider.
// Requests carry only an ISIN or currency codes and dates, never amounts. Nothing is requested without a key and the
// local storage confirmation, and each request is one unit of the budget. No response body, key or error text escapes.
import { BenchmarkFailure, type BenchmarkSource, type FxRange, type Profile } from "../core/benchmark_source.ts";
import { compositionResult, type CompositionStatus, type ProviderAccount } from "../core/composition.ts";
import { type Clock, instantText, plusDays } from "../core/dates.ts";
import { Dec } from "../core/decimal.ts";
import type { CompositionRequestBudget } from "../core/composition_request_budget.ts";
import { isValid } from "./composition_credentials.ts";
import { type CredentialAccess, retryAfter, type Transport } from "./eulerpool_fund_composition_provider.ts";
import { field, isObject, Num, parseStrict } from "./provider_json.ts";

const BASE = "https://api.eulerpool.com/api/1/";
const ISIN_FORMAT = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;
const CURRENCY = /^[A-Z]{3}$/;

function checkIsin(isin: string | null) {
  if (isin == null || !ISIN_FORMAT.test(isin)) throw new RangeError("not an ISIN");
}

export class EulerpoolBenchmarkSource implements BenchmarkSource {
  readonly #account: ProviderAccount;
  readonly #credentials: CredentialAccess;
  readonly #transport: Transport;
  readonly #clock: Clock;
  readonly #localStorageConfirmed: () => boolean;
  readonly #budget: CompositionRequestBudget;

  constructor(
    account: ProviderAccount,
    credentials: CredentialAccess,
    transport: Transport,
    clock: Clock,
    localStorageConfirmed: () => boolean,
    budget: CompositionRequestBudget,
  ) {
    this.#account = account;
    this.#credentials = credentials;
    this.#transport = transport;
    this.#clock = clock;
    this.#localStorageConfirmed = localStorageConfirmed;
    this.#budget = budget;
  }

  async priceCurrency(isin: string): Promise<string> {
    return (await this.profile(isin)).currency;
  }

  async profile(isin: string): Promise<Profile> {
    checkIsin(isin);
    const body = await this.#get(`${BASE}etf/profile/${isin}`);
    try {
      const json = parseStrict(body);
      if (!isObject(json)) throw new BenchmarkFailure("MALFORMED");
      const currency = field(json, "currency");
      if (typeof currency !== "string" || !CURRENCY.test(currency.trim())) {
        throw new BenchmarkFailure("UNKNOWN_CURRENCY");
      }
      const name = field(json, "name");
      const stripped = typeof name === "string" ? name.trim() : "";
      // the provider states the running cost in percent: 0.14 is 0.14 % (change strategy-check, design D2)
      const expense = field(json, "expenseRatio");
      const percent = expense instanceof Num ? new Dec(expense.text) : null;
      return {
        currency: currency.trim(),
        name: stripped === "" ? null : stripped.length > 120 ? stripped.substring(0, 120) : stripped,
        ter: percent != null && !percent.isNegative() && percent.lte(10) ? percent.div(100) : null,
      };
    } catch (e) {
      if (e instanceof BenchmarkFailure) throw e;
      throw new BenchmarkFailure("MALFORMED");
    }
  }

  async quotes(isin: string, from: string, to: string): Promise<Map<string, Dec>> {
    checkIsin(isin);
    const start = Date.parse(`${from}T00:00:00Z`);
    const end = Date.parse(`${plusDays(to, 1)}T00:00:00Z`) - 1;
    return series(await this.#get(`${BASE}etf/quotes/${isin}?startdate=${start}&enddate=${end}`), false);
  }

  async fx(from: string, to: string, range: FxRange): Promise<Map<string, Dec>> {
    if (!CURRENCY.test(from) || !CURRENCY.test(to)) throw new RangeError("not a currency");
    return series(await this.#get(`${BASE}market/fx/${from}/${to}?range=${range.code}`), true);
  }

  /** Gates, charges and sends one request; returns the body of a 200 answer. */
  async #get(url: string): Promise<string> {
    let token: string | null;
    try {
      token = await this.#credentials(this.#account);
    } catch {
      token = null;
    }
    if (token == null || !isValid(token)) throw new BenchmarkFailure("NO_KEY");
    if (!this.#localStorageConfirmed()) throw new BenchmarkFailure("NOT_CONFIRMED");
    if (!this.#budget.acquirePermit(this.#account, 1)) throw new BenchmarkFailure("BUDGET");
    let response;
    try {
      response = await this.#transport(new URL(url), `Bearer ${token}`);
    } catch {
      this.#record("FAILED", null);
      throw new BenchmarkFailure("NETWORK");
    }
    switch (response.status) {
      case 200:
        // a status the budget counts as an answer, not as a failure
        this.#record("UNAVAILABLE", null);
        if (response.body == null || response.body.trim() === "") throw new BenchmarkFailure("MALFORMED");
        return response.body;
      case 401:
        this.#record("AUTHENTICATION_FAILED", null);
        throw new BenchmarkFailure("AUTHENTICATION");
      case 402:
      case 403:
        this.#record("ENTITLEMENT_FAILED", null);
        throw new BenchmarkFailure("AUTHENTICATION");
      case 429:
        this.#record("RATE_LIMITED", retryAfter(response.retryAfter, this.#clock));
        throw new BenchmarkFailure("RATE_LIMITED");
      case 204:
      case 404:
        this.#record("UNAVAILABLE", null);
        throw new BenchmarkFailure("HTTP");
      default:
        this.#record("FAILED", null);
        throw new BenchmarkFailure("HTTP");
    }
  }

  #record(status: CompositionStatus, retry: string | null) {
    this.#budget.record(this.#account, compositionResult(status, null, retry));
  }
}

/** An array of `[timestamp_ms, value]`, or an object whose `rates` holds such an array. */
function series(body: string, fx: boolean): Map<string, Dec> {
  try {
    const json = parseStrict(body);
    const rows = fx ? (isObject(json) ? field(json, "rates") : undefined) : json;
    if (!Array.isArray(rows)) throw new BenchmarkFailure("MALFORMED");
    const prices = new Map<string, Dec>();
    for (const row of rows) {
      if (!Array.isArray(row) || row.length < 2) throw new BenchmarkFailure("MALFORMED");
      const [millis, value] = row;
      if (!(millis instanceof Num) || !(value instanceof Num)) throw new BenchmarkFailure("MALFORMED");
      const price = new Dec(value.text);
      if (!price.gt(0)) throw new BenchmarkFailure("MALFORMED");
      const at = new Dec(millis.text);
      // the price date is the UTC date of the timestamp (a whole number of milliseconds); a later row of the same day wins
      if (!at.isInteger()) throw new BenchmarkFailure("MALFORMED");
      prices.set(instantText(new Date(at.toNumber())).substring(0, 10), price);
    }
    return new Map([...prices].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  } catch (e) {
    if (e instanceof BenchmarkFailure) throw e;
    throw new BenchmarkFailure("MALFORMED");
  }
}
