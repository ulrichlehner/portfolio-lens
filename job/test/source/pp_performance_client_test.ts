// Port of PpPerformanceClientTest: request shape and tolerant parsing of the performance and trade reads, on
// synthetic JSON.
import { assert, assertEquals, assertFalse, assertRejects, assertStringIncludes } from "@std/assert";
import { PpClient } from "../../src/source/pp_client.ts";
import { PpException } from "../../src/source/pp_exception.ts";
import { costs, isLong, isShort, performanceChange } from "../../src/source/pp_model.ts";
import { json, RecordingHttp } from "../support/recording_http.ts";

const PERFORMANCE = `{"openingDate":"2025-12-31","closingDate":"2026-05-20","reportingCurrency":"EUR",
"costMethod":"fifo","ttwror":0.05,"irr":null,"futureField":{"a":1},
"breakdown":{"openingValue":{"value":1000,"currency":"EUR"},
"unrealizedCapitalGains":{"value":40,"currency":"EUR"},
"realizedCapitalGains":{"value":10,"currency":"EUR"},
"income":{"value":5,"currency":"EUR"},"fees":{"value":-2,"currency":"EUR"},
"taxes":{"value":-3,"currency":"EUR"},"currencyGains":{"value":1,"currency":"EUR"},
"netDeposits":{"value":100,"currency":"EUR"},
"closingValue":{"value":1151,"currency":"EUR"}}}`;

const INSTRUMENTS = `{"openingDate":"2025-12-31","closingDate":"2026-05-20","reportingCurrency":"EUR",
"items":[
{"uuid":"u-1","name":"Alpha Fund","currencyCode":"USD",
"valuation":{"shares":2.5,"openingValue":{"value":100,"currency":"EUR"},
"closingValue":{"value":120,"currency":"EUR"},"periodCostBasis":{"value":90,"currency":"EUR"}},
"gains":{"realizedCapitalGains":{"value":1,"currency":"EUR"},
"realizedCurrencyComponent":{"value":0.5,"currency":"EUR"},
"unrealizedCapitalGains":{"value":30,"currency":"EUR"},
"unrealizedCurrencyComponent":{"value":2,"currency":"EUR"}},
"income":{"dividends":{"value":4,"currency":"EUR"},"dividendCount":2,"lastDividend":"2026-03-01"},
"expenses":{"fees":{"value":1,"currency":"EUR"},"taxes":{"value":2,"currency":"EUR"}},
"moneyWeighted":{"irr":null},
"timeWeighted":{"ttwror":0.2,"ttwrorAnnualized":null},
"risk":{"volatility":0.1,"semiVolatility":null,"maxDrawdown":0.05,"longestDrawdownDays":12},
"futureGroup":{"x":1}},
{"uuid":"u-2","name":"Beta Corp","currencyCode":"EUR"}]}`;

const TRADES = `{"reportingCurrency":"EUR","valuationDate":"2026-05-20","grouping":"per-lot","warnings":[
{"instrument":{"uuid":"u-9","name":"Gamma Ltd","currencyCode":null},"code":"new-code","message":"x"}],
"items":[
{"status":"closed","direction":"long","instrument":{"uuid":"u-1","name":"Alpha Fund","currencyCode":"USD"},
"start":"2024-03-04T00:00:00","end":"2025-11-18T00:00:00","shares":10,
"entryValue":{"value":1000,"currency":"EUR"},"exitValue":{"value":1300,"currency":"EUR"},
"profitLoss":{"value":300,"currency":"EUR"},"holdingPeriodDays":624,"irr":0.1,"return":0.3,
"extra":true},
{"status":"open","direction":"short","instrument":{"uuid":"u-2","name":"Beta Corp","currencyCode":null},
"start":"2026-01-05T09:30:00","end":null,"shares":3,
"entryValue":null,"exitValue":{"value":50,"currency":"EUR"},"profitLoss":null,
"holdingPeriodDays":10,"irr":null,"return":null},
{"status":"paused","direction":"sideways","instrument":{"uuid":"u-3","name":"Delta","currencyCode":null},
"start":"2026-01-05T09:30:00","end":null,"shares":1,
"entryValue":null,"exitValue":null,"profitLoss":null,
"holdingPeriodDays":1,"irr":null,"return":null}]}`;

const client = (http: RecordingHttp) => new PpClient("http://127.0.0.1:5712", "synthetic-token", http.get);
const answering = (body: string) => new RecordingHttp(() => json(200, body));

function assertReadOnly(http: RecordingHttp): void {
  assertEquals(http.requests().length, 1);
  const request = http.requests()[0];
  assertFalse(Object.keys(request.headers).some((k) => k.toLowerCase() === "origin"));
  assertEquals(request.headers["Authorization"], "Bearer synthetic-token");
}

/** The raw query, without its question mark. */
const query = (url: URL) => url.search.substring(1);

Deno.test("PpPerformanceClientTest.testPerformanceRequestAndMapping", async () => {
  const http = answering(PERFORMANCE);
  const performance = await client(http).performance("main file", "2025-12-31", "2026-05-20", "CHF");

  assertReadOnly(http);
  const url = http.requests()[0].url;
  assertEquals(url.pathname, "/v1/files/main%20file/performance");
  assertEquals(query(url), "openingDate=2025-12-31&closingDate=2026-05-20&reportingCurrency=CHF&costMethod=fifo");
  assert(performance.ttwror?.eq("0.05"));
  assertEquals(performance.irr, null);
  assert(performance.breakdown.closingValue.eq(1151));
  assert(performanceChange(performance.breakdown).eq(51));
});

Deno.test("PpPerformanceClientTest.testPerformanceWithoutReportingCurrency", async () => {
  const http = answering(PERFORMANCE);
  await client(http).performance("main", "2025-12-31", "2026-05-20", null);
  assertEquals(query(http.requests()[0].url), "openingDate=2025-12-31&closingDate=2026-05-20&costMethod=fifo");
});

Deno.test("PpPerformanceClientTest.testPerformanceMissingBreakdownFieldNamesEndpointAndField", async () => {
  const body = PERFORMANCE.replace('"closingValue":{"value":1151,"currency":"EUR"}', '"other":1');
  const error = await assertRejects(
    () => client(answering(body)).performance("main", "2025-12-31", "2026-05-20", null),
    PpException,
  );
  assertEquals(error.kind, "MALFORMED");
  assertStringIncludes(error.message, "performance");
  assertStringIncludes(error.message, "'closingValue'");
});

Deno.test("PpPerformanceClientTest.testInstrumentPerformanceRequestAndMapping", async () => {
  const http = answering(INSTRUMENTS);
  const result = await client(http).instrumentPerformance("main", "2025-12-31", "2026-05-20", "EUR");

  assertReadOnly(http);
  const url = http.requests()[0].url;
  assertEquals(url.pathname, "/v1/files/main/performance/instruments");
  assertEquals(
    query(url),
    "openingDate=2025-12-31&closingDate=2026-05-20&reportingCurrency=EUR&costMethod=fifo" +
      "&taxesAndFees=excluded&metrics=valuation,gains,income,expenses,moneyWeighted,timeWeighted,risk",
  );
  assertEquals(result.items.length, 2);
  const full = result.items[0];
  assert(full.valuation?.shares.eq("2.5"));
  assert(full.gains?.realizedCurrencyComponent.eq("0.5"));
  assertEquals(full.income?.dividendCount, 2);
  assertEquals(full.income?.lastDividend, "2026-03-01");
  assert(full.expenses?.taxes.eq(2));
  assert(full.expenses && costs(full.expenses).eq(3));
  assertEquals(full.moneyWeighted?.irr, null);
  assert(full.timeWeighted?.ttwror?.eq("0.2"));
  assertEquals(full.timeWeighted?.ttwrorAnnualized, null);
  assertEquals(full.risk?.semiVolatility, null);
  assertEquals(full.risk?.longestDrawdownDays, 12);
  const bare = result.items[1];
  assert(
    bare.valuation == null && bare.gains == null && bare.income == null && bare.expenses == null &&
      bare.moneyWeighted == null && bare.timeWeighted == null && bare.risk == null,
  );
});

Deno.test("PpPerformanceClientTest.testInstrumentGroupMissingRequiredFieldNamesEndpointAndField", async () => {
  const body = INSTRUMENTS.replace('"periodCostBasis":{"value":90,"currency":"EUR"}', '"x":1');
  const error = await assertRejects(
    () => client(answering(body)).instrumentPerformance("main", "2025-12-31", "2026-05-20", "EUR"),
    PpException,
  );
  assertEquals(error.kind, "MALFORMED");
  assertStringIncludes(error.message, "performance/instruments");
  assertStringIncludes(error.message, "'periodCostBasis'");
});

Deno.test("PpPerformanceClientTest.testTradesRequestAndMapping", async () => {
  const http = answering(TRADES);
  const trades = await client(http).trades("main", "EUR");

  assertReadOnly(http);
  const url = http.requests()[0].url;
  assertEquals(url.pathname, "/v1/files/main/trades");
  assertEquals(query(url), "grouping=per-lot&costMethod=fifo&taxesAndFees=excluded&reportingCurrency=EUR");
  assertEquals(trades.valuationDate, "2026-05-20");
  assertEquals(trades.warnings.length, 1);
  assertEquals(trades.warnings[0].instrumentUuid, "u-9");
  assertEquals(trades.warnings[0].code, "new-code");

  const closed = trades.items[0];
  assert(isLong(closed));
  assertEquals(closed.start, "2024-03-04T00:00:00");
  assertEquals(closed.end, "2025-11-18T00:00:00");
  assert(closed.entryValue?.eq(1000));
  assert(closed.returnRate?.eq("0.3"));
  assertEquals(closed.holdingPeriodDays, 624);

  const shortTrade = trades.items[1];
  assert(isShort(shortTrade));
  assertEquals(shortTrade.end, null);
  assertEquals(shortTrade.entryValue, null);
  assertEquals(shortTrade.profitLoss, null);
  assertEquals(shortTrade.returnRate, null);
  assert(shortTrade.exitValue?.eq(50));
});

Deno.test("PpPerformanceClientTest.testUnknownTradeStatusAndDirectionAreKept", async () => {
  const trades = await client(answering(TRADES)).trades("main", "EUR");
  const unknown = trades.items[2];
  assertEquals(unknown.status, "paused");
  assertEquals(unknown.direction, "sideways");
  assertFalse(isLong(unknown) || isShort(unknown));
});

Deno.test("PpPerformanceClientTest.testTradesWithoutWarningsFieldAreRefused", async () => {
  const body = TRADES.replace(/"warnings":\[[\s\S]*?\],\s*"items"/, '"items"');
  const error = await assertRejects(() => client(answering(body)).trades("main", "EUR"), PpException);
  assertEquals(error.kind, "MALFORMED");
  assert(error.message.includes("trades") && error.message.includes("'warnings'"), error.message);
});

Deno.test("PpPerformanceClientTest.testTradeMissingRequiredFieldNamesEndpointAndField", async () => {
  const body = TRADES.replace('"holdingPeriodDays":624,', "");
  const error = await assertRejects(() => client(answering(body)).trades("main", "EUR"), PpException);
  assertEquals(error.kind, "MALFORMED");
  assert(error.message.includes("trades") && error.message.includes("'holdingPeriodDays'"), error.message);
});
