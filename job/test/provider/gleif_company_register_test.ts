// Port of GleifCompanyRegisterTest. All payloads, ISINs and LEIs here are invented, not copied register data.
import { assert, assertEquals, assertRejects } from "@std/assert";
import { RegisterRateLimited } from "../../src/core/company_enrichment_service.ts";
import { registerRecord } from "../../src/core/register_record.ts";
import { IoError } from "../../src/http/io_error.ts";
import { GleifCompanyRegister, type GleifResponse } from "../../src/provider/gleif_company_register.ts";

const NOW = "2026-01-03T12:00:00Z";
const CLOCK = () => new Date(NOW);
const FIRST = "KY0000000001";
const SECOND = "XX0000000002";
const LEI = "SYNTHETICLEI00000001";

class Fixture {
  readonly calls: URL[] = [];
  readonly answers: GleifResponse[] = [];
  pauses = 0;

  register() {
    return new GleifCompanyRegister((url) => {
      this.calls.push(url);
      return Promise.resolve(this.answers.shift()!);
    }, () => {
      this.pauses++;
      return Promise.resolve();
    }, CLOCK);
  }
}

/** The query as Java's URI.getQuery decodes it. */
const query = (url: URL) => decodeURIComponent(url.search.substring(1));

function record(lei: string, headquarters: string | null, legal: string | null): string {
  const country = (code: string | null) => code == null ? "null" : `"${code}"`;
  return `{"type":"lei-records","id":"${lei}","attributes":{"lei":"${lei}",
     "entity":{"legalName":{"name":"Invented Holding"},
     "legalAddress":{"country":${country(legal)}},"headquartersAddress":{"country":${country(headquarters)}}}}}`;
}

const page = (total: number, ...records: string[]): GleifResponse => ({
  status: 200,
  body: `{"meta":{"pagination":{"total":${total}}},"data":[${records.join(",")}]}`,
  retryAfter: null,
});

Deno.test("GleifCompanyRegisterTest.testSingleIsinIsAttributedWithHeadquartersAndLegalCountry", async () => {
  const f = new Fixture();
  f.answers.push(page(1, record(LEI, "HK", "KY")));
  const result = await f.register().lookup([FIRST]);
  assertEquals(result, new Map([[FIRST, registerRecord(FIRST, LEI, "HK", "KY", NOW)]]));
  const url = f.calls[0];
  assertEquals(url.protocol, "https:");
  assertEquals(url.hostname, "api.gleif.org");
  assertEquals(url.pathname, "/api/v1/lei-records");
  assertEquals(query(url), `filter[isin]=${FIRST}&page[size]=200`);
  assertEquals(f.pauses, 0);
});

Deno.test("GleifCompanyRegisterTest.testEmptyBatchIsDefinitiveForAllIsins", async () => {
  const f = new Fixture();
  f.answers.push(page(0));
  const result = await f.register().lookup([FIRST, SECOND]);
  assertEquals(result, new Map([[FIRST, null], [SECOND, null]]));
  assertEquals(f.calls.length, 1);
  assertEquals(query(f.calls[0]), `filter[isin]=${FIRST},${SECOND}&page[size]=200`);
});

Deno.test("GleifCompanyRegisterTest.testBatchWithRecordsFallsBackToSingleLookupsAndAmbiguityIsNoRecord", async () => {
  const f = new Fixture();
  const third = "XX0000000003";
  f.answers.push(page(2, record(LEI, "HK", "KY"), record("SYNTHETICLEI00000002", "DE", "DE")));
  f.answers.push(page(1, record(LEI, "HK", "KY")));
  f.answers.push(page(0));
  f.answers.push(page(2, record(LEI, "HK", "KY"), record("SYNTHETICLEI00000002", "DE", "DE")));
  const result = await f.register().lookup([FIRST, SECOND, third]);
  // The batch records cannot be attributed, so the ISINs were asked one by one.
  assertEquals(result.get(FIRST)!.headquartersCountry, "HK");
  assertEquals(result.get(SECOND), null);
  assertEquals(result.get(third), null);
  assertEquals(f.calls.length, 4);
  assertEquals(query(f.calls[2]), `filter[isin]=${SECOND}&page[size]=200`);
  // Every request after the first is paced.
  assertEquals(f.pauses, 3);
});

Deno.test("GleifCompanyRegisterTest.testUnassignedCountryIsUnknownAndMalformedAnswersFail", async () => {
  const f = new Fixture();
  f.answers.push(page(1, record(LEI, "XX", null)));
  const found = (await f.register().lookup([FIRST])).get(FIRST)!;
  assertEquals(found.headquartersCountry, null);
  assertEquals(found.legalCountry, null);

  for (
    const body of [
      '{"data":[]}',
      '{"meta":{"pagination":{"total":0}},"data":{}}',
      '{"meta":{"pagination":{"total":1}},"data":[{"attributes":{"lei":"short"}}]}',
      '{"meta":{"pagination":{"total":0}},"data":[]} trailing',
      "",
      "[]",
    ]
  ) {
    f.answers.push({ status: 200, body, retryAfter: null });
    await assertRejects(() => f.register().lookup([FIRST]), IoError, undefined, body);
  }
  f.answers.push({ status: 500, body: null, retryAfter: null });
  await assertRejects(() => f.register().lookup([FIRST]), IoError);
  await assertRejects(() => f.register().lookup(["not-an-isin"]), RangeError);
});

Deno.test("GleifCompanyRegisterTest.testRateLimitCarriesRetryTime", async () => {
  const f = new Fixture();
  f.answers.push({ status: 429, body: null, retryAfter: "30" });
  const limited = await assertRejects(() => f.register().lookup([FIRST]), RegisterRateLimited);
  assertEquals(limited.retryAt, "2026-01-03T12:00:30Z");
});

Deno.test("gleif register: not found, an empty list, more than a batch and further malformed answers", async () => {
  const f = new Fixture();
  assertEquals(await f.register().lookup([]), new Map());
  assertEquals(f.calls.length, 0);
  f.answers.push({ status: 404, body: null, retryAfter: null });
  assertEquals(await f.register().lookup([FIRST]), new Map([[FIRST, null]]));
  const many = Array.from({ length: 201 }, (_, i) => `XX${String(i).padStart(9, "0")}0`);
  await assertRejects(() => f.register().lookup(many), RangeError);
  for (
    const body of [
      '{"meta":{"pagination":{"total":0.5}},"data":[]}',
      '{"meta":{"pagination":{"total":"1"}},"data":[]}',
      '{"meta":{"pagination":{"total":0}},"data":[{"attributes":{"lei":"' + LEI + '","entity":{}}}]}',
      '{"meta":{"pagination":{"total":1}},"data":[{"attributes":{"lei":null,"entity":{}}}]}',
      '{"meta":{"pagination":{"total":1}},"data":[{"attributes":{"lei":"' + LEI + '","entity":[]}}]}',
      '{"meta":{"pagination":{"total":1}},"data":[{"attributes":{"lei":"' + LEI + '","entity":{"legalAddress":[]}}}]}',
      '{"meta":{"pagination":{"total":1}},"data":[{"attributes":{"lei":"' + LEI +
      '","entity":{"legalAddress":{"country":5}}}}]}',
      '{"meta":{"pagination":{"total":1}},"data":[1]}',
      "  ",
    ]
  ) {
    f.answers.push({ status: 200, body, retryAfter: null });
    await assertRejects(() => f.register().lookup([FIRST]), IoError, undefined, body);
  }
  // a missing address is unknown, and a record with no country at all still counts
  f.answers.push(page(1, `{"attributes":{"lei":"${LEI}","entity":{"headquartersAddress":{}}}}`));
  const bare = (await f.register().lookup([FIRST])).get(FIRST)!;
  assert(bare.headquartersCountry == null && bare.legalCountry == null);
  // a rate limit without a usable Retry-After has no retry time
  f.answers.push({ status: 429, body: null, retryAfter: "soon" });
  assertEquals((await assertRejects(() => f.register().lookup([FIRST]), RegisterRateLimited)).retryAt, null);
});

Deno.test("gleif register: the default pause waits between two requests", async () => {
  const urls: URL[] = [];
  const register = new GleifCompanyRegister(
    (url) => {
      urls.push(url);
      return Promise.resolve(page(0));
    },
    undefined,
    CLOCK,
  );
  const started = performance.now();
  await register.lookup([FIRST]);
  await register.lookup([FIRST]);
  assertEquals(urls.length, 2);
  assert(performance.now() - started >= 1000);
});
