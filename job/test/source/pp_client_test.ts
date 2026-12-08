// Port of PpClientTest: contract tests of the PP REST reader against synthetic responses shaped by PP's openapi.yaml.
import { assert, assertEquals, assertFalse, assertRejects, assertStringIncludes, assertThrows } from "@std/assert";
import { fetchGet } from "../../src/http/http_get.ts";
import { PpClient, validateBaseUrl } from "../../src/source/pp_client.ts";
import { PpException } from "../../src/source/pp_exception.ts";
import { describeFile, isCashAccount, isInstrument, major } from "../../src/source/pp_model.ts";
import { FakePpServer } from "../support/fake_pp_server.ts";
import { readFixture } from "../support/fixtures.ts";

const TOKEN = "synthetic-pp-token";

const client = (server: FakePpServer) => new PpClient(server.baseUrl(), TOKEN, fetchGet("PortfolioLens/test"));

async function kind(promise: Promise<unknown>): Promise<string> {
  const error = await assertRejects(() => promise, PpException);
  return error.kind;
}

Deno.test("PpClientTest.testOnlyGetWithoutOriginAndTokenExceptForVersion", async () => {
  await using server = new FakePpServer(TOKEN).serveStandard();
  const pp = client(server);
  await pp.version();
  await pp.files();
  await pp.holdings("main", null);
  await pp.instruments("main");

  const requests = server.requests();
  assertEquals(requests.length, 4);
  for (const request of requests) {
    assertEquals(request.method, "GET");
    assertFalse(request.headers.has("origin"));
  }
  assertFalse(requests[0].headers.has("authorization"));
  assert(requests.slice(1).every((r) => r.headers.has("authorization")));
});

Deno.test("PpClientTest.testNonLoopbackUrlIsRefusedBeforeAnyRequest", () => {
  for (
    const url of [
      "http://pp.example.com:5712",
      "https://127.0.0.1:5712",
      "http://10.0.0.2:5712",
      "http://host.docker.internal:5712",
      "http://127.0.0.1:5712/v1",
      "http://user@127.0.0.1:5712",
      "http://127.0.0.1:5712?x=1",
      "not a url",
      null,
    ]
  ) {
    assertThrows(() => validateBaseUrl(url), RangeError, undefined, String(url));
  }
  assertEquals(validateBaseUrl("http://127.0.0.1:5712"), "http://127.0.0.1:5712");
  assertEquals(validateBaseUrl("http://localhost:5712/"), "http://localhost:5712");
  assertEquals(validateBaseUrl("http://[::1]:5712"), "http://[::1]:5712");
});

Deno.test("PpClientTest.testVersionToleratesUnknownAndMissingOptionalFields", async () => {
  {
    await using server = new FakePpServer(TOKEN).serve("/v1/version", "pp/version.json");
    const version = await client(server).version();
    assertEquals(version.apiVersion, "1.2.0");
    assertEquals(major(version), 1);
    assertEquals(version.applicationVersion, "0.89.0");
  }
  {
    await using server = new FakePpServer(TOKEN).serve("/v1/version", "pp/version-without-application.json");
    assertEquals((await client(server).version()).applicationVersion, null);
  }
  {
    await using server = new FakePpServer(TOKEN).serve("/v1/version", "pp/version-v2.json");
    assertEquals(major(await client(server).version()), 2);
  }
  assertEquals(major({ apiVersion: "x.1", applicationVersion: null }), -1);
});

Deno.test("PpClientTest.testUnreachablePp", async () => {
  const listener = Deno.listen({ hostname: "127.0.0.1", port: 0 });
  const port = (listener.addr as Deno.NetAddr).port;
  listener.close();
  const pp = new PpClient(`http://127.0.0.1:${port}`, TOKEN, fetchGet("t"));
  const error = await assertRejects(() => pp.version(), PpException);
  assertEquals(error.kind, "UNREACHABLE");
  assertStringIncludes(error.message, "not running");
});

Deno.test("PpClientTest.testRejectedTokenIsNamedWithoutPrintingIt", async () => {
  await using server = new FakePpServer("another-token").serveStandard();
  const error = await assertRejects(() => client(server).files(), PpException);
  assertEquals(error.kind, "UNAUTHORIZED");
  assertFalse(error.message.includes(TOKEN));
});

Deno.test("PpClientTest.testProblemTypesMapToDistinctKinds", async () => {
  await using server = new FakePpServer(TOKEN)
    .answer("/v1/files/open/holdings", 409, readFixture("pp/problem-409-file-not-open.json"))
    .answer("/v1/files/twice/holdings", 409, readFixture("pp/problem-409-ambiguous-alias.json"))
    .answer("/v1/files/other/holdings", 409, '{"type": "https://example.invalid/new"}')
    .answer("/v1/files/broken/holdings", 500, "not json")
    .answer("/v1/files/refused/holdings", 403, readFixture("pp/problem-403-forbidden-host.json"));
  const pp = client(server);
  assertEquals(await kind(pp.holdings("open", null)), "FILE_NOT_OPEN");
  assertEquals(await kind(pp.holdings("twice", null)), "AMBIGUOUS_ALIAS");
  assertEquals(await kind(pp.holdings("other", null)), "HTTP_ERROR");
  assertEquals(await kind(pp.holdings("broken", null)), "HTTP_ERROR");
  assertEquals(await kind(pp.holdings("unknown", null)), "NOT_FOUND");
  const refused = await assertRejects(() => pp.holdings("refused", null), PpException);
  assertEquals(refused.kind, "FORBIDDEN");
  assertStringIncludes(refused.message, "forbidden-host");
});

Deno.test("PpClientTest.testFilesIgnoreUnknownFields", async () => {
  await using server = new FakePpServer(TOKEN).serve("/v1/files", "pp/files-two.json");
  const files = await client(server).files();
  assertEquals(files.length, 2);
  assertEquals(files[0].alias, "main");
  assertEquals(files[1].alias, null);
  assertFalse(describeFile(files[0]).includes("/synthetic"));
});

Deno.test("PpClientTest.testHoldingsMapping", async () => {
  await using server = new FakePpServer(TOKEN).serveStandard();
  const holdings = await client(server).holdings("main", null);
  assertEquals(holdings.date, "2026-07-20");
  assertEquals(holdings.reportingCurrency, "EUR");
  assertEquals(holdings.items.length, 7);
  const us = holdings.items[1];
  assert(isInstrument(us));
  assert(us.valuation.value.eq("1840.00"));
  assertEquals(us.localValuation?.currency, "USD");
  assertEquals(us.price?.date, "2026-07-17");
  assert(isCashAccount(holdings.items[5]));
  const wallet = holdings.items[6];
  assertFalse(isInstrument(wallet) || isCashAccount(wallet));
  assertEquals(wallet.type, "crypto-wallet");
});

Deno.test("PpClientTest.testReportingCurrencyIsPassedAsQueryParameter", async () => {
  await using server = new FakePpServer(TOKEN).serve(
    "/v1/files/main/holdings?reportingCurrency=CHF",
    "pp/holdings.json",
  );
  await client(server).holdings("main", "CHF");
  assertEquals(server.requests()[0].path, "/v1/files/main/holdings?reportingCurrency=CHF");
});

Deno.test("PpClientTest.testMissingRequiredFieldNamesEndpointAndField", async () => {
  await using server = new FakePpServer(TOKEN).serve(
    "/v1/files/main/holdings",
    "pp/holdings-missing-valuation.json",
  );
  const error = await assertRejects(() => client(server).holdings("main", null), PpException);
  assertEquals(error.kind, "MALFORMED");
  assertStringIncludes(error.message, "holdings");
  assertStringIncludes(error.message, "'valuation'");
});

Deno.test("PpClientTest.testInstrumentsWithAbsentOptionalFieldsAndNullCurrency", async () => {
  await using server = new FakePpServer(TOKEN).serveStandard();
  const instruments = await client(server).instruments("main");
  assertEquals(instruments.length, 6);
  assertEquals(instruments[0].isin, "IE00B4L5Y983");
  assertEquals(instruments[1].wkn, "865985");
  assertEquals(instruments[4].isin, null);
  assertEquals(instruments[5].currencyCode, null);
});
