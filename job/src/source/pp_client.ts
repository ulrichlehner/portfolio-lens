// Port of io.portfoliolens.source.PpClient: reads Portfolio Performance through its REST API v1. Only GET requests
// exist here, no request carries an Origin header, and unknown response fields and open-set values are ignored.
import { Dec, decOfText, isDecimal, type Json, parseJson } from "../core/decimal.ts";
import type { HttpGet, HttpResponse } from "../http/http_get.ts";
import { PpException } from "./pp_exception.ts";
import type {
  ApiVersion,
  Holding,
  Holdings,
  Instrument,
  InstrumentPerformance,
  InstrumentPerformances,
  MonetaryValue,
  Performance,
  PpFile,
  Price,
  Trade,
  Trades,
  TradeWarning,
} from "./pp_model.ts";

const PROBLEMS = "https://portfolio-performance.info/rest/problems/";
const IPV4_LOOPBACK = /^127(\.\d{1,3}){3}$/;
const ALL_METRICS = "valuation,gains,income,expenses,moneyWeighted,timeWeighted,risk";

type JsonObject = { [key: string]: Json };

/** Accepts only http to a loopback IP literal or localhost, without path; returns the base URL without path. */
export function validateBaseUrl(url: string | URL | null | undefined): string {
  let parsed: URL;
  try {
    parsed = new URL(String(url ?? ""));
  } catch {
    throw new RangeError("must be an http URL such as http://127.0.0.1:5712");
  }
  if (parsed.protocol !== "http:" || parsed.hostname === "") {
    throw new RangeError("must be an http URL such as http://127.0.0.1:5712");
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== "localhost" && !IPV4_LOOPBACK.test(host) && host !== "[::1]") {
    throw new RangeError("must name a loopback host (127.0.0.1, [::1] or localhost); PP answers only those");
  }
  const text = String(url);
  if (parsed.username !== "" || parsed.password !== "" || text.includes("?") || text.includes("#")) {
    throw new RangeError("must not contain user info, query or fragment");
  }
  if (parsed.pathname !== "" && parsed.pathname !== "/") {
    throw new RangeError("must not contain a path; Lens adds /v1 itself");
  }
  return `http://${parsed.host}`;
}

/** Encodes like Java's URLEncoder with spaces as %20. */
function encode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()~]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}

export class PpClient {
  readonly #base: string;
  readonly #token: string;
  readonly #http: HttpGet;

  /** @param base the PP base URL, for example http://127.0.0.1:5712; checked by {@link validateBaseUrl} */
  constructor(base: string | URL, token: string, http: HttpGet) {
    this.#base = validateBaseUrl(base);
    this.#token = token;
    this.#http = http;
  }

  async version(): Promise<ApiVersion> {
    const json = await this.#get("/v1/version", false, "version");
    return parse(() => ({
      apiVersion: string(json, "apiVersion", "version"),
      applicationVersion: optionalString(json, "applicationVersion"),
    }));
  }

  async files(): Promise<PpFile[]> {
    const json = await this.#get("/v1/files", true, "files");
    return items(json, "files", (item) => ({
      id: string(item, "id", "files"),
      alias: optionalString(item, "alias"),
      label: string(item, "label", "files"),
      path: string(item, "path", "files"),
    }));
  }

  holdings(file: string, reportingCurrency: string | null): Promise<Holdings> {
    return this.#holdings(file, reportingCurrency == null ? "" : `?reportingCurrency=${encode(reportingCurrency)}`);
  }

  /** The holdings at the end of an earlier day, with the prices of that day. */
  holdingsOn(file: string, date: string, reportingCurrency: string): Promise<Holdings> {
    return this.#holdings(file, `?date=${date}&reportingCurrency=${encode(reportingCurrency)}`);
  }

  async #holdings(file: string, query: string): Promise<Holdings> {
    const json = await this.#get(`/v1/files/${encode(file)}/holdings${query}`, true, "holdings");
    const list = items(json, "holdings", (item): Holding => ({
      type: string(item, "type", "holdings"),
      uuid: string(item, "uuid", "holdings"),
      name: string(item, "name", "holdings"),
      shares: field(item, "shares") == null ? null : number(item, "shares", "holdings"),
      price: optionalPrice(item),
      valuation: money(item, "valuation", "holdings"),
      weight: number(item, "weight", "holdings"),
      localValuation: field(item, "localValuation") == null ? null : money(item, "localValuation", "holdings"),
    }));
    return parse(() => ({
      date: localDate(json, "date", "holdings"),
      reportingCurrency: string(json, "reportingCurrency", "holdings"),
      totalAssets: money(json, "totalAssets", "holdings"),
      items: list,
    }));
  }

  async instruments(file: string): Promise<Instrument[]> {
    const json = await this.#get(`/v1/files/${encode(file)}/instruments`, true, "instruments");
    return items(json, "instruments", (item) => ({
      uuid: string(item, "uuid", "instruments"),
      name: string(item, "name", "instruments"),
      currencyCode: optionalString(item, "currencyCode"),
      isin: optionalString(item, "isin"),
      wkn: optionalString(item, "wkn"),
      tickerSymbol: optionalString(item, "tickerSymbol"),
    }));
  }

  /** The portfolio's returns and value breakdown between two valuation dates, with FIFO gains. */
  async performance(
    file: string,
    openingDate: string,
    closingDate: string,
    reportingCurrency: string | null,
  ): Promise<Performance> {
    const query = `?openingDate=${openingDate}&closingDate=${closingDate}` +
      (reportingCurrency == null ? "" : `&reportingCurrency=${encode(reportingCurrency)}`) + "&costMethod=fifo";
    const e = "performance";
    const json = await this.#get(`/v1/files/${encode(file)}/performance${query}`, true, e);
    return parse(() => {
      const b = object(json, "breakdown", e);
      return {
        openingDate: localDate(json, "openingDate", e),
        closingDate: localDate(json, "closingDate", e),
        reportingCurrency: string(json, "reportingCurrency", e),
        ttwror: nullableNumber(json, "ttwror", e),
        irr: nullableNumber(json, "irr", e),
        breakdown: {
          openingValue: amount(b, "openingValue", e),
          unrealizedCapitalGains: amount(b, "unrealizedCapitalGains", e),
          realizedCapitalGains: amount(b, "realizedCapitalGains", e),
          income: amount(b, "income", e),
          fees: amount(b, "fees", e),
          taxes: amount(b, "taxes", e),
          currencyGains: amount(b, "currencyGains", e),
          netDeposits: amount(b, "netDeposits", e),
          closingValue: amount(b, "closingValue", e),
        },
      };
    });
  }

  /** Every instrument the period touched, with all seven metric groups, FIFO gains, taxes and fees out of the cost. */
  instrumentPerformance(file: string, openingDate: string, closingDate: string, reportingCurrency: string) {
    return this.#instrumentPerformance(file, openingDate, closingDate, reportingCurrency, ALL_METRICS);
  }

  /** Every instrument the period touched with only its income: gross dividends, their count, the last one's date. */
  instrumentIncome(file: string, openingDate: string, closingDate: string, reportingCurrency: string) {
    return this.#instrumentPerformance(file, openingDate, closingDate, reportingCurrency, "income");
  }

  /** Every instrument the period touched with only its valuation and its time-weighted return. */
  instrumentReturns(file: string, openingDate: string, closingDate: string, reportingCurrency: string) {
    return this.#instrumentPerformance(file, openingDate, closingDate, reportingCurrency, "valuation,timeWeighted");
  }

  /** Every instrument the period touched with its value, gains, income and costs; PP needs no daily series for them. */
  instrumentGains(file: string, openingDate: string, closingDate: string, reportingCurrency: string) {
    const metrics = "valuation,gains,income,expenses";
    return this.#instrumentPerformance(file, openingDate, closingDate, reportingCurrency, metrics);
  }

  async #instrumentPerformance(
    file: string,
    openingDate: string,
    closingDate: string,
    reportingCurrency: string,
    metrics: string,
  ): Promise<InstrumentPerformances> {
    const e = "performance/instruments";
    const query = `?openingDate=${openingDate}&closingDate=${closingDate}&reportingCurrency=` +
      `${encode(reportingCurrency)}&costMethod=fifo&taxesAndFees=excluded&metrics=${metrics}`;
    const json = await this.#get(`/v1/files/${encode(file)}/performance/instruments${query}`, true, e);
    const list = items(json, e, (item): InstrumentPerformance => {
      const valuation = group(item, "valuation");
      const gains = group(item, "gains");
      const income = group(item, "income");
      const expenses = group(item, "expenses");
      const moneyWeighted = group(item, "moneyWeighted");
      const timeWeighted = group(item, "timeWeighted");
      const risk = group(item, "risk");
      return {
        uuid: string(item, "uuid", e),
        name: string(item, "name", e),
        currencyCode: string(item, "currencyCode", e),
        valuation: valuation && {
          shares: number(valuation, "shares", e),
          openingValue: amount(valuation, "openingValue", e),
          closingValue: amount(valuation, "closingValue", e),
          periodCostBasis: amount(valuation, "periodCostBasis", e),
        },
        gains: gains && {
          realizedCapitalGains: amount(gains, "realizedCapitalGains", e),
          realizedCurrencyComponent: amount(gains, "realizedCurrencyComponent", e),
          unrealizedCapitalGains: amount(gains, "unrealizedCapitalGains", e),
          unrealizedCurrencyComponent: amount(gains, "unrealizedCurrencyComponent", e),
        },
        income: income && {
          dividends: amount(income, "dividends", e),
          dividendCount: intValue(number(income, "dividendCount", e)),
          lastDividend: lenientDate(optionalString(income, "lastDividend")),
        },
        expenses: expenses && { fees: amount(expenses, "fees", e), taxes: amount(expenses, "taxes", e) },
        moneyWeighted: moneyWeighted && { irr: nullableNumber(moneyWeighted, "irr", e) },
        timeWeighted: timeWeighted && {
          ttwror: nullableNumber(timeWeighted, "ttwror", e),
          ttwrorAnnualized: nullableNumber(timeWeighted, "ttwrorAnnualized", e),
        },
        risk: risk && {
          volatility: nullableNumber(risk, "volatility", e),
          semiVolatility: nullableNumber(risk, "semiVolatility", e),
          maxDrawdown: nullableNumber(risk, "maxDrawdown", e),
          longestDrawdownDays: intValue(number(risk, "longestDrawdownDays", e)),
        },
      };
    });
    return parse(() => ({
      openingDate: localDate(json, "openingDate", e),
      closingDate: localDate(json, "closingDate", e),
      reportingCurrency: string(json, "reportingCurrency", e),
      items: list,
    }));
  }

  /**
   * Every trade of the file, one per lot, with FIFO matching; taxes and fees are kept out of the values unless
   * `taxesAndFees` includes them.
   */
  async trades(
    file: string,
    reportingCurrency: string,
    taxesAndFees: "excluded" | "included" = "excluded",
  ): Promise<Trades> {
    const e = "trades";
    const query = `?grouping=per-lot&costMethod=fifo&taxesAndFees=${taxesAndFees}&reportingCurrency=${
      encode(reportingCurrency)
    }`;
    const json = await this.#get(`/v1/files/${encode(file)}/trades${query}`, true, e);
    const list = items(json, e, (item): Trade => {
      const instrument = object(item, "instrument", e);
      const end = optionalString(item, "end");
      return {
        status: string(item, "status", e),
        direction: string(item, "direction", e),
        instrumentUuid: string(instrument, "uuid", e),
        instrumentName: string(instrument, "name", e),
        start: parseDateTime(string(item, "start", e), "start"),
        end: end == null ? null : parseDateTime(end, "end"),
        shares: number(item, "shares", e),
        entryValue: field(item, "entryValue") == null ? null : amount(item, "entryValue", e),
        exitValue: field(item, "exitValue") == null ? null : amount(item, "exitValue", e),
        profitLoss: field(item, "profitLoss") == null ? null : amount(item, "profitLoss", e),
        returnRate: nullableNumber(item, "return", e),
        holdingPeriodDays: intValue(number(item, "holdingPeriodDays", e)),
      };
    });
    return parse(() => {
      const warnings = json["warnings"];
      if (!Array.isArray(warnings)) throw malformed(e, "missing field 'warnings'");
      const parsed: TradeWarning[] = warnings.map((warning) => {
        if (!isObject(warning)) throw malformed(e, "a warning is not an object");
        const instrument = object(warning, "instrument", e);
        return {
          instrumentUuid: string(instrument, "uuid", e),
          instrumentName: string(instrument, "name", e),
          code: optionalString(warning, "code") ?? "",
        };
      });
      return {
        reportingCurrency: string(json, "reportingCurrency", e),
        valuationDate: localDate(json, "valuationDate", e),
        items: list,
        warnings: parsed,
      };
    });
  }

  async #get(path: string, authenticated: boolean, endpoint: string): Promise<JsonObject> {
    const headers: Record<string, string> = authenticated
      ? { "Authorization": `Bearer ${this.#token}`, "Accept": "application/json" }
      : { "Accept": "application/json" };
    let response: HttpResponse;
    try {
      response = await this.#http(new URL(this.#base + path), headers);
    } catch (error) {
      const reason = error instanceof Error ? error.name : "error";
      // through a port forwarder a missing PP shows as a closed connection, not as refused
      throw new PpException(
        "UNREACHABLE",
        `Portfolio Performance is not reachable at ${this.#base} (${reason}): PP is not running, or its REST API is` +
          " disabled (Preferences > MCP Server & REST API)",
      );
    }
    if (response.status !== 200) throw problem(response, endpoint);
    let element: Json;
    try {
      element = parseJson(response.body);
    } catch {
      throw malformed(endpoint, "response is not valid JSON");
    }
    if (!isObject(element)) throw malformed(endpoint, "response is not a JSON object");
    return element;
  }
}

function problem(response: HttpResponse, endpoint: string): PpException {
  let type = "";
  try {
    const json = parseJson(response.body);
    if (isObject(json) && "type" in json) type = asString(json["type"]) ?? "";
  } catch {
    // An unreadable problem body is treated by its HTTP status.
  }
  const status = response.status;
  if (status === 401) {
    return new PpException(
      "UNAUTHORIZED",
      "Portfolio Performance rejected the token (HTTP 401). Create a new token in PP" +
        " (Preferences > MCP Server & REST API > Add client) and configure it.",
    );
  }
  if (status === 403) {
    return new PpException(
      "FORBIDDEN",
      `Portfolio Performance refused the request (HTTP 403${type === "" ? "" : ", " + type.replace(PROBLEMS, "")}).`,
    );
  }
  if (status === 404) {
    return new PpException(
      "NOT_FOUND",
      `Not found at the ${endpoint} endpoint (HTTP 404): the file is unknown or not enabled for the REST API in PP.`,
    );
  }
  if (status === 409 && type === PROBLEMS + "file-not-open") {
    return new PpException("FILE_NOT_OPEN", "The configured file is not open in Portfolio Performance. Open it in PP.");
  }
  if (status === 409 && type === PROBLEMS + "ambiguous-alias") {
    return new PpException(
      "AMBIGUOUS_ALIAS",
      "The configured alias matches several files. Configure the file id instead.",
    );
  }
  return new PpException("HTTP_ERROR", `Portfolio Performance answered HTTP ${status} at the ${endpoint} endpoint.`);
}

function malformed(endpoint: string, what: string): PpException {
  return new PpException("MALFORMED", `Unexpected response from the PP ${endpoint} endpoint: ${what}`);
}

/** Runs a parser; every failure inside is already a PpException. */
function parse<T>(parser: () => T): T {
  return parser();
}

function isObject(value: Json | undefined): value is JsonObject {
  return value != null && typeof value === "object" && !Array.isArray(value) && !isDecimal(value);
}

/** Like Gson's isJsonPrimitive: a string, number or boolean. */
function asString(value: Json | undefined): string | null {
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return String(value);
  if (isDecimal(value)) return value.toString();
  return null;
}

function field(json: JsonObject, name: string): Json | null {
  const value = json[name];
  return value === undefined ? null : value;
}

function items<T>(json: JsonObject, endpoint: string, parser: (item: JsonObject) => T): T[] {
  const list = json["items"];
  if (!Array.isArray(list)) throw malformed(endpoint, "missing field 'items'");
  return list.map((item) => {
    if (!isObject(item)) throw malformed(endpoint, "an item is not an object");
    return parser(item);
  });
}

function object(json: JsonObject, name: string, endpoint: string): JsonObject {
  const value = field(json, name);
  if (!isObject(value)) throw malformed(endpoint, `missing field '${name}'`);
  return value;
}

/** A metric group; absent or not an object means the group was not sent. */
function group(json: JsonObject, name: string): JsonObject | null {
  const value = field(json, name);
  return isObject(value) ? value : null;
}

function string(json: JsonObject, name: string, endpoint: string): string {
  const value = asString(field(json, name) ?? undefined);
  if (value == null) throw malformed(endpoint, `missing field '${name}'`);
  return value;
}

function optionalString(json: JsonObject, name: string): string | null {
  const value = asString(field(json, name) ?? undefined);
  return value != null && value.trim() !== "" ? value : null;
}

function number(json: JsonObject, name: string, endpoint: string): Dec {
  const value = field(json, name);
  if (isDecimal(value)) return value;
  if (typeof value === "string" && /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(value)) return decOfText(value);
  if (typeof value === "string" || typeof value === "boolean") {
    throw malformed(endpoint, `field '${name}' is not a number`);
  }
  throw malformed(endpoint, `missing field '${name}'`);
}

/** A number that PP may report as null; a null or absent value is undefined, not zero. */
function nullableNumber(json: JsonObject, name: string, endpoint: string): Dec | null {
  return field(json, name) == null ? null : number(json, name, endpoint);
}

/** Like BigDecimal.intValue for the small counts PP sends: the integer part. */
function intValue(value: Dec): number {
  return value.trunc().toNumber();
}

function money(json: JsonObject, name: string, endpoint: string): MonetaryValue {
  const value = field(json, name);
  if (!isObject(value)) throw malformed(endpoint, `missing field '${name}'`);
  return { value: number(value, "value", endpoint), currency: string(value, "currency", endpoint) };
}

/** The value of a required monetary amount; the currency is the enclosing response's reporting currency. */
function amount(json: JsonObject, name: string, endpoint: string): Dec {
  return money(json, name, endpoint).value;
}

function optionalPrice(json: JsonObject): Price | null {
  const value = field(json, "price");
  if (!isObject(value)) return null;
  return {
    value: number(value, "value", "holdings"),
    currency: string(value, "currency", "holdings"),
    date: lenientDate(optionalString(value, "date")),
  };
}

/** Whether the text is an ISO date that exists, like LocalDate.parse. */
function isDate(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function localDate(json: JsonObject, name: string, endpoint: string): string {
  const text = string(json, name, endpoint);
  if (!isDate(text)) throw malformed(endpoint, `field '${name}' is not a date`);
  return text;
}

function lenientDate(text: string | null): string | null {
  return text != null && isDate(text) ? text : null;
}

/** Reads YYYY-MM-DDTHH:MM[:SS[.fraction]]; a plain date is taken as the start of that day. */
function parseDateTime(text: string, name: string): string {
  if (text.length <= 10) {
    if (isDate(text)) return `${text}T00:00:00`;
  } else {
    const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(\.\d{1,9})?)?$/.exec(text);
    if (match && isDate(match[1]) && Number(match[2]) < 24 && Number(match[3]) < 60 && Number(match[4] ?? 0) < 60) {
      return `${match[1]}T${match[2]}:${match[3]}:${match[4] ?? "00"}${match[5] ?? ""}`;
    }
  }
  throw malformed("trades", `field '${name}' is not a date and time`);
}
