// Port of io.portfoliolens.testing.SyntheticUniverse: a generated portfolio for size and budget tests: invented companies
// (codes XS00000nnnnn), invented funds holding overlapping slices of them (XF00000nnnnn), a few directly held companies,
// and an HttpGet that answers PP on loopback from the fake server and the provider hosts from this universe. Every name,
// code and amount is invented.
import { fetchGet, type HttpGet } from "../../src/http/http_get.ts";
import { fixed, javaDouble, padded } from "./java_format.ts";
import { json } from "./recording_http.ts";

const COUNTRIES = [
  "United States",
  "Germany",
  "Japan",
  "France",
  "United Kingdom",
  "Switzerland",
  "Canada",
  "Netherlands",
  "Australia",
  "Korea, Republic of",
];
const SECTORS = [
  "Technology",
  "Healthcare",
  "Financial Services",
  "Industrials",
  "Consumer Cyclical",
  "Energy",
  "Utilities",
  "Basic Materials",
  "Real Estate",
  "Communication Services",
  "Consumer Defensive",
];

export interface Fund {
  readonly isin: string;
  readonly name: string;
  readonly companies: readonly number[];
}

export const companyIsin = (index: number) => `XS00000${padded(index + 1, 5)}`;
export const fundIsin = (index: number) => `XF00000${padded(index + 1, 5)}`;

/** Every fifth company has an all-caps name, as some providers deliver them. */
export function companyName(index: number): string {
  const name = "Invented Company " + (index + 1) + (index % 3 === 0 ? " Inc." : " AG");
  return index % 5 === 1 ? name.toUpperCase() : name;
}

/** Every 15th company is unknown to the provider: no profile, not found by search. */
export const unknownToProvider = (index: number) => index % 15 === 14;

/** Every third company reports revenue by region; the others have none. */
export const hasRevenue = (index: number) => index % 3 === 0;

const uuid = (n: number) => `00000000-0000-4000-9000-${padded(n, 12)}`;

export class SyntheticUniverse {
  readonly #companies: number;
  #funds: Fund[] = [];
  readonly #direct: number[] = [];
  readonly #loopback = fetchGet("PortfolioLens/test");
  #providerRequests = 0;
  #coreWeights = 0;
  #smallPositions = false;
  #failEvery = 0;
  #alwaysFailing = "";
  #outside = 0;
  readonly #netCash = new Map<string, number>();
  readonly #awkward = new Set<string>();
  readonly #malformedHoldings = new Set<string>();
  readonly #requestsByPath = new Map<string, number>();

  /** `companies` distinct companies, `fundCount` funds that each hold an overlapping slice, `directCount` directly held companies. */
  constructor(companies: number, fundCount: number, directCount: number) {
    this.#companies = companies;
    for (let f = 0; f < fundCount; f++) {
      const members: number[] = [];
      // slices of 40 % of the universe, shifted per fund, so funds overlap
      const size = Math.max(1, Math.trunc(companies * 2 / 5));
      const start = Math.trunc(f * companies / Math.max(1, fundCount));
      for (let i = 0; i < size; i++) members.push((start + i) % companies);
      this.#funds.push({ isin: fundIsin(f), name: `Invented Fund ${f + 1}`, companies: members });
    }
    for (let d = 0; d < directCount; d++) this.#direct.push(d * 7 % companies);
  }

  /**
   * Makes the funds overlap strongly and the core companies large: the same `core` companies come first in every fund
   * with equal weights of 90 % together, the rest of each fund is its own slice. The core companies are also held
   * directly. Every pair of funds then overlaps by 90 % or more.
   */
  concentrated(core: number): this {
    this.#coreWeights = core;
    const coreIndexes: number[] = [];
    for (let i = 0; coreIndexes.length < core; i++) if (!unknownToProvider(i)) coreIndexes.push(i);
    const size = Math.max(core + 1, Math.trunc(this.#companies * 2 / 5));
    const rest: number[] = [];
    for (let i = 0; i < this.#companies; i++) if (!coreIndexes.includes(i)) rest.push(i);
    const count = this.#funds.length;
    this.#funds = [];
    for (let f = 0; f < count; f++) {
      const members = [...coreIndexes];
      const start = Math.trunc(f * rest.length / Math.max(1, count));
      for (let i = 0; i < size - core; i++) members.push(rest[(start + i) % rest.length]);
      this.#funds.push({ isin: fundIsin(f), name: `Invented Fund ${f + 1}`, companies: members });
    }
    this.#direct.length = 0;
    this.#direct.push(...coreIndexes);
    return this;
  }

  /**
   * Adds directly held companies that no fund holds, so their classification comes only from the held instrument
   * itself. Their indices follow the fund companies.
   */
  addDirectOutsideFunds(count: number): void {
    for (let i = 0; i < count; i++) this.#direct.push(this.#companies + this.#outside + i);
    this.#outside += count;
  }

  /**
   * The composition of this fund reports identified rows that sum to 100% minus `percent` and rows without identifier
   * ("USD CASH", "INR/USD", "EUR CASH") that net to `percent`, for example -3 for identified rows of 103%.
   */
  netCash(fund: string, percent: number): void {
    this.#netCash.set(fund, percent);
  }

  /** The fund composition request for this code answers with a body that is not JSON. */
  malformedHoldings(isin: string): void {
    this.#malformedHoldings.add(isin);
  }

  /** The profile of this company has descriptive fields of unexpected types. */
  awkwardProfile(isin: string): void {
    this.#awkward.add(isin);
  }

  resetCounts(): void {
    this.#requestsByPath.clear();
    this.#providerRequests = 0;
  }

  funds(): readonly Fund[] {
    return this.#funds;
  }

  /** Answers every request that names this code with HTTP 500. */
  alwaysFail(code: string): void {
    this.#alwaysFailing = code;
  }

  /** Answers every n-th provider request with HTTP 500 (0 turns it off). */
  failEvery(n: number): void {
    this.#failEvery = n;
  }

  providerRequests(): number {
    return this.#providerRequests;
  }

  requestsByPath(): ReadonlyMap<string, number> {
    return new Map(this.#requestsByPath);
  }

  /**
   * Makes every fourth directly held company a small position, a few tenths of a percent of the securities value, so
   * the small-position rule fires.
   */
  withSmallPositions(): this {
    this.#smallPositions = true;
    return this;
  }

  /** The holdings report of the PP fake: every fund and the directly held companies. */
  holdingsJson(): string {
    const items: string[] = [];
    let n = 1;
    for (const fund of this.#funds) {
      const id = n++;
      // the value uses the counter after the increment, as the Java argument list does
      items.push(holding(id, fund.name, 1000 + n * 10));
    }
    let d = 0;
    for (const company of this.#direct) {
      const id = n++;
      items.push(holding(id, companyName(company), this.#smallPositions && d++ % 4 === 0 ? 40 + n : 200 + n));
    }
    return '{"date":"2026-07-20","reportingCurrency":"EUR","totalAssets":{"value":1,"currency":"EUR"},"items":[' +
      items.join(",") + "]}";
  }

  instrumentsJson(): string {
    const items: string[] = [];
    let n = 1;
    for (const fund of this.#funds) items.push(instrument(n++, fund.name, fund.isin));
    for (const company of this.#direct) items.push(instrument(n++, companyName(company), companyIsin(company)));
    return `{"items":[${items.join(",")}]}`;
  }

  readonly get: HttpGet = async (url, headers) => {
    if (url.hostname === "127.0.0.1") return await this.#loopback(url, headers);
    const number = ++this.#providerRequests;
    if (this.#failEvery > 0 && number % this.#failEvery === 0) return json(500, "");
    if (this.#alwaysFailing !== "" && url.toString().includes(this.#alwaysFailing)) return json(500, "");
    const path = url.pathname.replace(/\/[A-Z]{2}[0-9A-Z]{10}$/, "/{isin}");
    const key = url.hostname + path;
    this.#requestsByPath.set(key, (this.#requestsByPath.get(key) ?? 0) + 1);
    if (url.hostname === "api.gleif.org") return json(200, '{"meta":{"pagination":{"total":0}},"data":[]}');
    const p = url.pathname;
    if (p.startsWith("/api/1/etf/holdings/")) return this.#holdings(p.substring(p.lastIndexOf("/") + 1));
    if (p.startsWith("/api/1/equity/profile/")) return this.#profile(p.substring(p.lastIndexOf("/") + 1));
    if (p === "/api/1/equity/search") {
      const query = url.search.startsWith("?") ? decodeURIComponent(url.search.substring(1)) : "";
      const fund = this.#funds.find((f) => query.includes(f.isin));
      if (fund != null) {
        return json(
          200,
          `{"count":1,"results":[{"isin":"${fund.isin}","name":"Invented ETF","ticker":"ETF","type":"etf","currency":null}]}`,
        );
      }
      return json(200, '{"count":0,"results":[]}');
    }
    if (p.startsWith("/api/1/bonds/list")) return json(200, '{"data":[],"total":0,"offset":0,"limit":50}');
    if (p.startsWith("/api/1/equity/regions/")) {
      const isin = p.substring(p.lastIndexOf("/") + 1);
      if (isin.startsWith("XS00000")) {
        const c = Number(isin.substring(7)) - 1;
        if (c >= 0 && c < this.#companies + this.#outside && !unknownToProvider(c) && hasRevenue(c)) {
          return json(
            200,
            '[{"period":"2025-12-31","unit":"u_usd","axis":"srt_StatementGeographicalAxis","label":"United States",' +
              '"value":6,"percentage":60,"member":"country_US","symbol":"S"},' +
              '{"period":"2025-12-31","unit":"u_usd","axis":"srt_StatementGeographicalAxis",' +
              '"label":"Europe","value":4,"percentage":40,"member":"Europe","symbol":"S"}]',
          );
        }
      }
      return json(200, "[]");
    }
    return json(404, "");
  };

  #holdings(isin: string) {
    if (this.#malformedHoldings.has(isin)) return json(200, "{");
    const fund = this.#funds.find((f) => f.isin === isin);
    if (fund == null) return json(404, "");
    const rows: string[] = [];
    const members = fund.companies;
    // weights decline with the position, sum to 100 %
    const core = this.#coreWeights;
    let total = 0;
    for (let i = 0; i < members.length - core; i++) total += 1.0 / (i + 1);
    const net = this.#netCash.get(isin) ?? 0.0;
    for (let i = 0; i < members.length; i++) {
      const c = members[i];
      const percent = i < core
        ? (100.0 - net) * 0.9 / core
        : (100.0 - net) * (core > 0 ? 0.1 : 1.0) / (i - core + 1) / total;
      rows.push(
        `{"etf_symbol":"${isin}","symbol":"S${c}","name":"${companyName(c)}","isin":"${companyIsin(c)}","cusip":null,` +
          `"percent":${fixed(percent, 10)},"share":1,"value":1,"assetType":null,"logo":null,` +
          `"updated_at":"2026-07-01T00:00:00Z"}`,
      );
    }
    if (net !== 0) {
      // cash and currency rows without identifier: one large negative, one small negative forward and one positive
      // balance, netting to the configured percent
      const parts = [net - 0.5 + 0.1, -0.1, 0.5];
      const labels = ["USD CASH", "INR/USD", "EUR CASH"];
      for (let i = 0; i < parts.length; i++) {
        rows.push(
          `{"etf_symbol":"${isin}","symbol":null,"name":"${labels[i]}","isin":null,"cusip":null,"percent":${
            fixed(parts[i], 10)
          },"share":1,"value":1,"assetType":null,"logo":null,"updated_at":"2026-07-01T00:00:00Z"}`,
        );
      }
    }
    return json(200, `[${rows.join(",")}]`);
  }

  #profile(isin: string) {
    if (!isin.startsWith("XS00000")) return json(404, "");
    const c = Number(isin.substring(7)) - 1;
    if (c < 0 || c >= this.#companies + this.#outside || unknownToProvider(c)) return json(404, "");
    if (this.#awkward.has(isin)) {
      return json(
        200,
        `{"isin":"${isin}","name":"${companyName(c)}","country":0,"currency":null,"sector":"${
          SECTORS[c % SECTORS.length]
        }","industry":[],"mcap":"n/a"}`,
      );
    }
    return json(
      200,
      `{"isin":"${isin}","ticker":"S${c}","name":"${companyName(c)}","logo":null,"country":"${
        COUNTRIES[c % COUNTRIES.length]
      }","currency":"EUR","employees":1,"sector":"${SECTORS[c % SECTORS.length]}","industry":"Invented industry ${
        c % 40
      }","ipo":null,"mcap":1000.0,"shares":1.0,"website":null,"wkn":null,"description":"Invented"}`,
    );
  }
}

function holding(n: number, name: string, value: number): string {
  return `{"type":"instrument","uuid":"${uuid(n)}","name":"${name}","shares":10,"price":{"value":${
    javaDouble(value / 10.0)
  },"currency":"EUR","date":"2026-07-17"},"valuation":{"value":${value},"currency":"EUR"},"weight":0.01}`;
}

function instrument(n: number, name: string, isin: string): string {
  return `{"uuid":"${uuid(n)}","name":"${name}","currencyCode":"EUR","isin":"${isin}"}`;
}
