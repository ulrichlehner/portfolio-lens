// Port of io.portfoliolens.testing.SyntheticProviders: one HttpGet for a whole run in tests: loopback requests go to the
// fake PP server, the Eulerpool and GLEIF hosts are answered with invented data. Provider requests are recorded. Two
// synthetic ETFs hold public large caps with invented weights.
import { fetchGet, type HttpGet, type HttpResponse } from "../../src/http/http_get.ts";
import { json, type RecordedRequest } from "./recording_http.ts";

export const WORLD_ETF = "IE00B4L5Y983";
export const ALL_WORLD_ETF = "IE00BK5BQT80";
export const APPLE = "US0378331005";
export const MICROSOFT = "US5949181045";
export const NVIDIA = "US67066G1040";
export const SAP = "DE0007164600";

export class SyntheticProviders {
  readonly #loopback = fetchGet("PortfolioLens/test");
  readonly #requests: RecordedRequest[] = [];
  #delayMillis = 0;
  /** The answers that wait for their delay; a test waits for them before it ends, so that no timer outlives it. */
  readonly #waiting = new Set<Promise<void>>();

  /** Makes every provider answer take this long, to exercise the run time limit. */
  delay(millis: number): void {
    this.#delayMillis = millis;
  }

  requests(): readonly RecordedRequest[] {
    return [...this.#requests];
  }

  /** Ends when every delayed answer has been given up or sent. */
  async settled(): Promise<void> {
    await Promise.all([...this.#waiting]);
  }

  readonly get: HttpGet = async (url, headers) => {
    if (url.hostname === "127.0.0.1") return await this.#loopback(url, headers);
    this.#requests.push({ url, headers: { ...headers } });
    if (this.#delayMillis > 0) {
      const wait = new Promise<void>((resolve) => {
        setTimeout(resolve, this.#delayMillis);
      });
      this.#waiting.add(wait);
      try {
        await wait;
      } finally {
        this.#waiting.delete(wait);
      }
    }
    return answer(url);
  };
}

function answer(url: URL): HttpResponse {
  if (url.hostname === "api.gleif.org") return json(200, '{"meta":{"pagination":{"total":0}},"data":[]}');
  if (url.hostname !== "api.eulerpool.com") return json(404, "");
  const path = url.pathname;
  if (path.startsWith("/api/1/etf/holdings/")) {
    const isin = path.substring("/api/1/etf/holdings/".length);
    switch (isin) {
      case WORLD_ETF:
        return json(
          200,
          "[" + row(isin, APPLE, "Apple", "45.5") + "," + row(isin, MICROSOFT, "Microsoft", "30") + "," +
            row(isin, NVIDIA, "NVIDIA", "20") + "," + row(isin, null, "Cash", "4.5") + "]",
        );
      case ALL_WORLD_ETF:
        return json(
          200,
          "[" + row(isin, APPLE, "Apple", "40") + "," + row(isin, MICROSOFT, "Microsoft", "35") + "," +
            row(isin, SAP, "SAP", "25") + "]",
        );
      default:
        return json(404, "");
    }
  }
  if (path.startsWith("/api/1/equity/profile/")) {
    const isin = path.substring("/api/1/equity/profile/".length);
    switch (isin) {
      case APPLE:
        return json(200, profile(isin, "Apple", "United States", "USD", "Technology"));
      case MICROSOFT:
        return json(200, profile(isin, "Microsoft", "United States", "USD", "Technology"));
      case NVIDIA:
        return json(200, profile(isin, "NVIDIA", "United States", "USD", "Technology"));
      case SAP:
        return json(200, profile(isin, "SAP", "Germany", "EUR", "Technology"));
      default:
        return json(404, "");
    }
  }
  if (path === "/api/1/equity/search") {
    const query = url.search.startsWith("?") ? decodeURIComponent(url.search.substring(1)) : "";
    if (query.includes(WORLD_ETF) || query.includes(ALL_WORLD_ETF)) {
      const isin = query.includes(WORLD_ETF) ? WORLD_ETF : ALL_WORLD_ETF;
      return json(
        200,
        `{"count":1,"results":[{"isin":"${isin}","name":"Synthetic ETF","ticker":"ETF.T","type":"etf","currency":null}]}`,
      );
    }
    return json(200, '{"count":0,"results":[]}');
  }
  if (path.startsWith("/api/1/bonds/list")) return json(200, '{"data":[],"total":0,"offset":0,"limit":50}');
  if (path.startsWith("/api/1/equity/regions/")) return json(200, "[]");
  return json(404, "");
}

/** A row of an ETF's holdings; `isin` null for a row without identifier. */
export function row(etf: string, isin: string | null, name: string, percent: string): string {
  return `{"etf_symbol":"${etf}","symbol":${
    isin == null ? "null" : `"${name.toUpperCase()}"`
  },"name":"${name}","isin":${
    isin == null ? "null" : `"${isin}"`
  },"cusip":null,"percent":${percent},"share":1,"value":1,"assetType":null,"logo":null,"updated_at":"2026-07-01T00:00:00Z"}`;
}

function profile(isin: string, name: string, country: string, currency: string, sector: string): string {
  return `{"isin":"${isin}","ticker":"T","name":"${name}","logo":null,"country":"${country}","currency":"${currency}",` +
    `"employees":1,"sector":"${sector}","industry":"Invented industry","ipo":null,"mcap":1000.0,"shares":1.0,` +
    `"website":null,"wkn":null,"description":"Invented"}`;
}

export { json };
