// Port of EulerpoolBenchmarkSourceTest: requests of the benchmark source on a fake transport; prices and keys are
// invented. The budget is the real one, like in the Java test; the RecordingBudget only keeps what the source recorded,
// for the test of the outcomes below.
import { assert, assertEquals, assertFalse, assertRejects } from "@std/assert";
import { BenchmarkFailure, type BenchmarkFailureReason, FX_RANGES } from "../../src/core/benchmark_source.ts";
import { type CompositionResult, type ProviderAccount, providerAccount } from "../../src/core/composition.ts";
import { CompositionRequestBudget } from "../../src/core/composition_request_budget.ts";
import { IoError } from "../../src/http/io_error.ts";
import { EulerpoolBenchmarkSource } from "../../src/provider/eulerpool_benchmark_source.ts";
import {
  type EulerpoolResponse,
  eulerpoolResponse,
  ID,
} from "../../src/provider/eulerpool_fund_composition_provider.ts";
import { assertDec } from "../support/decimal.ts";

const CLOCK = () => new Date("2026-05-20T12:00:00Z");
const ACCOUNT = providerAccount(ID, "local");
const ISIN = "IE00BK5BQT80";
const KEY = "synthetic-key";
const ONE_MONTH = FX_RANGES[0];
const MAX = FX_RANGES[FX_RANGES.length - 1];

class Fixture {
  readonly uris: URL[] = [];
  readonly authorizations: string[] = [];
  confirmed = true;
  key: string | null = KEY;
  answers: (url: URL) => EulerpoolResponse = () => eulerpoolResponse(404, null);
  budget: RecordingBudget = new RecordingBudget(ID, CLOCK, 10, 24 * 3600, 600);

  source() {
    return new EulerpoolBenchmarkSource(
      ACCOUNT,
      () => Promise.resolve(this.key),
      (url, authorization) => {
        this.uris.push(url);
        this.authorizations.push(authorization);
        return Promise.resolve(this.answers(url));
      },
      CLOCK,
      () => this.confirmed,
      this.budget,
    );
  }
}

/** The real budget that also keeps the results recorded for it. */
class RecordingBudget extends CompositionRequestBudget {
  readonly recorded: CompositionResult[] = [];

  override record(account: ProviderAccount, result: CompositionResult): void {
    this.recorded.push(result);
    super.record(account, result);
  }
}

const ok = (body: string) => eulerpoolResponse(200, body);

async function reason(promise: Promise<unknown>): Promise<BenchmarkFailureReason> {
  return (await assertRejects(() => promise, BenchmarkFailure)).reason;
}

Deno.test("EulerpoolBenchmarkSourceTest.testProfileQuotesAndFxRequestsCarryOnlyIdentifiersAndDates", async () => {
  const f = new Fixture();
  f.answers = (url) => {
    if (url.pathname.includes("/etf/profile/")) return ok('{"currency":"GBP","name":"Some Fund","price":123.4}');
    if (url.pathname.includes("/etf/quotes/")) return ok("[[1767600000000,100.5],[1767686400000,101.25]]");
    return ok('{"from":"GBP","to":"EUR","range":"1m","rates":[[1767600000000,1.15]]}');
  };
  const source = f.source();
  assertEquals(await source.priceCurrency(ISIN), "GBP");
  const quotes = await source.quotes(ISIN, "2026-01-01", "2026-01-31");
  const rates = await source.fx("GBP", "EUR", ONE_MONTH);

  assertDec(quotes.get("2026-01-05"), "100.5");
  assertEquals(quotes.size, 2);
  assertDec(rates.get("2026-01-05"), "1.15");
  assertEquals(f.uris.map(String), [
    `https://api.eulerpool.com/api/1/etf/profile/${ISIN}`,
    `https://api.eulerpool.com/api/1/etf/quotes/${ISIN}?startdate=1767225600000&enddate=1769903999999`,
    "https://api.eulerpool.com/api/1/market/fx/GBP/EUR?range=1m",
  ]);
  assertEquals(f.authorizations, [`Bearer ${KEY}`, `Bearer ${KEY}`, `Bearer ${KEY}`]);
  for (const uri of f.uris) assertFalse(uri.toString().includes(KEY));
  assertEquals(f.budget.usage().used, 3);
});

Deno.test("EulerpoolBenchmarkSourceTest.testNoRequestWithoutKey", async () => {
  const f = new Fixture();
  f.key = null;
  assertEquals(await reason(f.source().priceCurrency(ISIN)), "NO_KEY");
  assertEquals(f.uris, []);
  assertEquals(f.budget.usage().used, 0);
});

Deno.test("EulerpoolBenchmarkSourceTest.testNoRequestWithoutConfirmation", async () => {
  const f = new Fixture();
  f.confirmed = false;
  assertEquals(await reason(f.source().quotes(ISIN, "2026-01-01", "2026-01-31")), "NOT_CONFIRMED");
  assertEquals(f.uris, []);
});

Deno.test("EulerpoolBenchmarkSourceTest.testBudgetRefusalMakesNoRequest", async () => {
  const f = new Fixture();
  f.budget = new RecordingBudget(ID, CLOCK, 0, 24 * 3600, 600);
  assertEquals(await reason(f.source().priceCurrency(ISIN)), "BUDGET");
  assertEquals(f.uris, []);
});

Deno.test("EulerpoolBenchmarkSourceTest.testUnknownOrMalformedCurrency", async () => {
  const f = new Fixture();
  for (const body of ['{"name":"x"}', '{"currency":"gbp"}', '{"currency":5}']) {
    f.answers = () => ok(body);
    assertEquals(await reason(f.source().priceCurrency(ISIN)), "UNKNOWN_CURRENCY", body);
  }
  f.answers = () => ok("[1]");
  assertEquals(await reason(f.source().priceCurrency(ISIN)), "MALFORMED");
});

Deno.test("EulerpoolBenchmarkSourceTest.testMalformedSeries", async () => {
  const f = new Fixture();
  for (const body of ["{}", "[[1767600000000]]", '[[1767600000000,"x"]]', "[[1767600000000,-1]]", "not json"]) {
    f.answers = () => ok(body);
    assertEquals(await reason(f.source().quotes(ISIN, "2026-01-01", "2026-01-31")), "MALFORMED", body);
  }
});

Deno.test("EulerpoolBenchmarkSourceTest.testHttpFailuresAreReasonsNotExceptionsWithPayload", async () => {
  const f = new Fixture();
  f.answers = () => eulerpoolResponse(500, null);
  assertEquals(await reason(f.source().priceCurrency(ISIN)), "HTTP");
  f.answers = () => eulerpoolResponse(429, null, "120");
  assertEquals(await reason(f.source().priceCurrency(ISIN)), "RATE_LIMITED");
  // the rate limit pauses further requests
  assertEquals(await reason(f.source().priceCurrency(ISIN)), "BUDGET");
});

Deno.test("EulerpoolBenchmarkSourceTest.testAuthenticationFailureSuspendsTheAccount", async () => {
  const f = new Fixture();
  f.answers = () => eulerpoolResponse(401, null);
  assertEquals(await reason(f.source().priceCurrency(ISIN)), "AUTHENTICATION");
  assert(f.budget.isSuspended(ACCOUNT));
});

Deno.test("EulerpoolBenchmarkSourceTest.testTransportFailureAndInvalidKey", async () => {
  const f = new Fixture();
  const failing = new EulerpoolBenchmarkSource(
    ACCOUNT,
    () => Promise.resolve(f.key),
    () => Promise.reject(new IoError("secret detail " + KEY)),
    CLOCK,
    () => true,
    f.budget,
  );
  const failure = await assertRejects(() => failing.priceCurrency(ISIN), BenchmarkFailure);
  assertEquals(failure.reason, "NETWORK");
  assertFalse(String(failure.message).includes(KEY));
  assertFalse(JSON.stringify(failure).includes(KEY));

  f.key = "bad key with spaces";
  assertEquals(await reason(f.source().priceCurrency(ISIN)), "NO_KEY");
});

Deno.test("EulerpoolBenchmarkSourceTest.testIdentifiersAreRestricted", async () => {
  const f = new Fixture();
  await assertRejects(() => f.source().priceCurrency("IE00BK5BQT80/../x"), RangeError);
  await assertRejects(() => f.source().fx("GB", "EUR", MAX), RangeError);
  assertEquals(f.uris, []);
});

Deno.test("benchmark source: the outcome of every status is recorded for the budget, without any body", async () => {
  const f = new Fixture();
  const cases: [number, BenchmarkFailureReason, string, string | null][] = [
    [500, "HTTP", "FAILED", null],
    [429, "RATE_LIMITED", "RATE_LIMITED", "2026-05-20T12:02:00Z"],
    [401, "AUTHENTICATION", "AUTHENTICATION_FAILED", null],
    [402, "AUTHENTICATION", "ENTITLEMENT_FAILED", null],
    [403, "AUTHENTICATION", "ENTITLEMENT_FAILED", null],
    [204, "HTTP", "UNAVAILABLE", null],
    [404, "HTTP", "UNAVAILABLE", null],
  ];
  for (const [status, expected, recorded, retryAfter] of cases) {
    // a fixture of its own: the real budget pauses after a rate limit and stops after an authentication failure
    const each = new Fixture();
    each.answers = () => eulerpoolResponse(status, null, "120");
    assertEquals(await reason(each.source().priceCurrency(ISIN)), expected, String(status));
    const last = each.budget.recorded.at(-1)!;
    assertEquals([last.status, last.retryAfter], [recorded, retryAfter], String(status));
    assertEquals(last.composition, null);
  }
  // an answer counts for the budget as an answer, not as a failure
  f.answers = () => ok('{"currency":"EUR"}');
  await f.source().priceCurrency(ISIN);
  assertEquals(f.budget.recorded.at(-1)!.status, "UNAVAILABLE");
  // a transport failure counts as a failure
  const failing = new EulerpoolBenchmarkSource(
    ACCOUNT,
    () => Promise.resolve(KEY),
    () => Promise.reject(new Error("down")),
    CLOCK,
    () => true,
    f.budget,
  );
  assertEquals(await reason(failing.priceCurrency(ISIN)), "NETWORK");
  assertEquals(f.budget.recorded.at(-1)!.status, "FAILED");
});

Deno.test("benchmark source: a blank answer, an unreadable key store and odd profiles", async () => {
  const f = new Fixture();
  f.answers = () => ok("  ");
  assertEquals(await reason(f.source().priceCurrency(ISIN)), "MALFORMED");
  f.answers = () => eulerpoolResponse(200, null);
  assertEquals(await reason(f.source().priceCurrency(ISIN)), "MALFORMED");

  const unreadable = new EulerpoolBenchmarkSource(
    ACCOUNT,
    () => Promise.reject(new IoError(KEY)),
    () => {
      throw new Error("No request expected");
    },
    CLOCK,
    () => true,
    f.budget,
  );
  assertEquals(await reason(unreadable.priceCurrency(ISIN)), "NO_KEY");

  // name: stripped, cut to 120 characters, blank is none; the running cost is given in percent and kept in 0..10
  f.answers = () => ok(`{"currency":" EUR ","name":"  ${"n".repeat(130)}  ","expenseRatio":0.14}`);
  const profile = await f.source().profile(ISIN);
  assertEquals(profile.currency, "EUR");
  assertEquals(profile.name, "n".repeat(120));
  assertDec(profile.ter, "0.0014");
  const expenses: [string, string | null][] = [
    ["0", "0"],
    ["10", "0.1"],
    ["10.5", null],
    ["-1", null],
    ['"0.1"', null],
    [
      "null",
      null,
    ],
  ];
  for (const [expense, ter] of expenses) {
    f.answers = () => ok(`{"currency":"EUR","name":"  ","expenseRatio":${expense}}`);
    const shown = await f.source().profile(ISIN);
    assertEquals(shown.name, null);
    if (ter == null) assertEquals(shown.ter, null, expense);
    else assertDec(shown.ter, ter, expense);
  }
});

Deno.test("benchmark source: series keep the last row of a day, sorted, and reject odd rows", async () => {
  const f = new Fixture();
  f.answers = () => ok("[[1767686400000,2],[1767600000000,1],[1767603600000,1.5]]");
  const quotes = await f.source().quotes(ISIN, "2026-01-01", "2026-01-31");
  assertEquals([...quotes.keys()], ["2026-01-05", "2026-01-06"]);
  assertDec(quotes.get("2026-01-05"), "1.5");
  for (
    const body of [
      '{"rates":[[1767600000000,1]]}',
      "[[1767600000000.5,1]]",
      "[[1767600000000,1],5]",
      '[["1767600000000",1]]',
      "[[1767600000000,0]]",
      "[[1e400,1]]",
    ]
  ) {
    f.answers = () => ok(body);
    assertEquals(await reason(f.source().quotes(ISIN, "2026-01-01", "2026-01-31")), "MALFORMED", body);
  }
  f.answers = () => ok('{"rates":[[1767600000000,1.1]]}');
  assertEquals((await f.source().fx("GBP", "EUR", ONE_MONTH)).size, 1);
  f.answers = () => ok("[[1767600000000,1.1]]");
  assertEquals(await reason(f.source().fx("GBP", "EUR", ONE_MONTH)), "MALFORMED");
  assertEquals(await reason(f.source().priceCurrency(ISIN)), "MALFORMED");
  assert(f.uris.length > 0);
});
