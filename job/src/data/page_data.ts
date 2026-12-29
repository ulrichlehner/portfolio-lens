// Generated from job/schema/page-data/schema-1.json by job/scripts/schema-types.ts. Do not edit.
// Regenerate: deno task types

/** Portfolio Lens page data, schema version 1 */
export type PageData = {
  schemaVersion: string;
  generatedAt: string;
  run: {
    version: string;
    zone: string;
    file: string;
    providerData: string;
    pendingLookups: number;
    companyData: {
      loaded: number;
      total: number;
      state: string;
      [key: string]: unknown;
    };
    accountCash?: {
      currency: string;
      amount: number;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
  comparisons: Array<{
    role: "benchmark" | "gold";
    isin: string;
    name: string | null;
    returnKind: "price" | "total";
    state: string;
    lastPriceDate?: string | null;
    [key: string]: unknown;
  }>;
  performance: {
    state: string;
    reportingCurrency: string;
    periods: unknown[];
    results: unknown[];
    benchmarks: unknown[];
    [key: string]: unknown;
  };
  periods: Array<{
    kind: string;
    label: string;
    compare: {
      /** Since 1.2.0: the gap before taxes per stretch of the period, oldest first: calendar quarters for periods of a year or less, calendar years otherwise, the first and last cut to the period. A stretch Portfolio Performance could not answer is left out and the others are marked partial. null without the money comparison with the benchmark. */
      stretches?:
        | Array<{
          kind: "QUARTER" | "YEAR";
          opening: string;
          closing: string;
          difference: number;
          partial: boolean;
          [key: string]: unknown;
        }>
        | null;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  }>;
  lookThrough: {
    COMPANY: {
      valuationDate: string;
      currencyCode: string;
      rows: Array<{
        /** Since 1.1.0, on company rows: the weight in the benchmark fund as a fraction, 0 when the benchmark does not hold the company, null without the benchmark's composition. */
        benchmarkShare?: number | null;
        /** Since 1.6.0, on company rows: the ISINs of every instrument that counts for the company, sorted, without repeats. */
        isins?: Array<string>;
        /** Since 1.6.0, on company rows: the stock symbols that the fund data and PP have for those instruments, sorted, without repeats; empty when none is known. */
        symbols?: Array<string>;
        /** Since 1.6.0, on company rows: the WKNs that PP has for the shares held directly, sorted, without repeats; empty when none is known. */
        wkns?: Array<string>;
        [key: string]: unknown;
      }>;
      [key: string]: unknown;
    };
    [key: string]: {
      valuationDate: string;
      currencyCode: string;
      rows: unknown[];
      [key: string]: unknown;
    } | unknown;
  };
  funds: Array<{
    name: string;
    identifiers: {
      [key: string]: unknown;
    };
    value: number;
    share: number | null;
    companies: number | null;
    lookedThrough: number | null;
    [key: string]: unknown;
  }>;
  overlap: {
    funds: unknown[];
    pairs: unknown[];
    [key: string]: unknown;
  };
  signals: {
    [key: string]: unknown;
  };
  signalCount: number;
  strategy: {
    cost?: {
      /** Since 1.4.0: the running cost (TER, a yearly fraction) of each held fund whose running cost Lens knows. */
      ters?: Array<{
        uuid: string;
        name: string;
        ter: number;
        [key: string]: unknown;
      }>;
      /** Since 1.3.0: the fund fees a year at today's values: the held funds with a known running cost (TER) and the benchmark's running cost on the same securities value, and the held funds whose running cost is unknown. Directly held shares cost nothing. null without the benchmark's running cost. */
      funds?: {
        portfolio: number;
        benchmark: number;
        unknown: Array<string>;
        [key: string]: unknown;
      } | null;
      [key: string]: unknown;
    } | null;
    [key: string]: unknown;
  } | null;
  riskLimits: {
    [key: string]: unknown;
  };
  benchmarkLeader: {
    [key: string]: unknown;
  } | null;
  /** Since 1.5.0: each held instrument with shares, for the plan of "What should I do?": its ISIN when PP knows one, shares, value and price per share in the reporting currency, the price as PP quotes it, the price at the end of each interval linked back from today with PP's time-weighted returns (oldest first, ending today), and the highest price seen in that history, today or in an earlier run. */
  positions?: Array<{
    uuid: string;
    name: string;
    isin: string | null;
    /** Since 1.6.0: the stock symbol PP has. */
    symbol?: string | null;
    /** Since 1.6.0: the WKN PP has. */
    wkn?: string | null;
    shares: number;
    value: number;
    price: number;
    quote: {
      value: number;
      currency: string;
      date: string | null;
      [key: string]: unknown;
    } | null;
    history: Array<{
      date: string;
      price: number;
      [key: string]: unknown;
    }>;
    high: {
      date: string;
      price: number;
      [key: string]: unknown;
    } | null;
    [key: string]: unknown;
  }>;
  /** Since 1.7.0: the held funds and shares today, without cash, for "Today", in the reporting currency; null when the run could not build them. */
  today?: {
    /** The valuation date. */
    date: string;
    value: number;
    /** The newest day for which holdings that make up half of the value have a price of that day or later. */
    lastPriceDay: string | null;
    firstTrade: string | null;
    /** The gain of each period up to the valuation date; DAY opens the day before the last price day. closing value = openingValue + added + gain. */
    periods: Array<{
      kind: "DAY" | "WEEK" | "MONTH" | "YEAR_TO_DATE" | "ONE_YEAR" | "ALL";
      opening: string;
      gain: number;
      openingValue: number;
      /** Money put in during the period less money taken out. */
      added: number;
      [key: string]: unknown;
    }>;
    /** Where the gain since the first trade comes from; costs are negative, so the four add up to it. */
    parts: {
      held: number;
      sold: number;
      dividends: number;
      costs: number;
      [key: string]: unknown;
    } | null;
    /** The internal rate of return of the funds and shares together, or why there is none. */
    yearly: {
      rate: number | null;
      missing: "TOO_SHORT" | "INCOMPLETE_TRADES" | "NO_SOLUTION" | "NO_DATA" | null;
      [key: string]: unknown;
    };
    /** The value at the end of a day and the money put in up to then, oldest first, ending on the valuation date; putIn is null when the flows are not all known. */
    series: Array<{
      date: string;
      value: number;
      putIn: number | null;
      [key: string]: unknown;
    }>;
    /** Per position its change on the last price day with the amount the percentage counts from (null when its own price is older), and its gain since bought with the cost of the shares held. */
    holdings: Array<{
      uuid: string;
      change: number | null;
      changeBase: number | null;
      gain: number | null;
      cost: number | null;
      [key: string]: unknown;
    }>;
    [key: string]: unknown;
  } | null;
  /** Since 1.1.0: the benchmark's split by line of business (SECTOR) and by country (COUNTRY) over the constituents with known attributes, and that known share; null without the benchmark's composition. Aggregates only, never a constituent. */
  benchmarkMix?: {
    known: number;
    SECTOR: Array<{
      key: string;
      label: string;
      share: number;
      [key: string]: unknown;
    }>;
    COUNTRY: Array<{
      key: string;
      label: string;
      share: number;
      [key: string]: unknown;
    }>;
    [key: string]: unknown;
  } | null;
  dataStatus: {
    [key: string]: unknown;
  };
  [key: string]: unknown;
};
