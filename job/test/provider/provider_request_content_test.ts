// Port of ProviderRequestContentTest: provider requests carry the instrument identifier and, for Eulerpool, the key
// header, and nothing about the portfolio: no amounts, quantities or holding names (fund-compositions, "Credential and
// portfolio privacy").
import { assert, assertEquals, assertFalse } from "@std/assert";
import { providerAccount } from "../../src/core/composition.ts";
import { type RecordedRequest, RecordingHttp } from "../support/recording_http.ts";
import { json } from "../support/recording_http.ts";
import {
  EulerpoolFundCompositionProvider,
  ID,
  transport,
} from "../../src/provider/eulerpool_fund_composition_provider.ts";
import { GleifCompanyRegister, transport as gleifTransport } from "../../src/provider/gleif_company_register.ts";

const CLOCK = () => new Date("2026-01-03T12:00:00Z");
const ACCOUNT = providerAccount(ID, "local");
const KEY = "synthetic-key";
const HOLDING_NAME = "My Private Fund Holding";

function assertNoPortfolioData(request: RecordedRequest) {
  const text = `${request.url} ${JSON.stringify(request.headers)}`;
  assertFalse(text.includes("Private"), text);
  assertFalse(text.includes("1234.56"), text);
  assertFalse(/[?&](shares|amount|value|quantity)=/.test(text), text);
}

Deno.test("ProviderRequestContentTest.testEulerpoolRequestsCarryOnlyTheIdentifierAndKey", async () => {
  const http = new RecordingHttp(() => json(404, ""));
  const provider = new EulerpoolFundCompositionProvider({
    credentials: () => Promise.resolve(KEY),
    transport: transport(http.get),
    clock: CLOCK,
  });
  const fund = { label: HOLDING_NAME, identifiers: { "isin": "XX0000000017" } };

  await provider.getComposition(ACCOUNT, fund);
  await provider.classify(ACCOUNT, fund);
  await provider.profile(ACCOUNT, "XX0000000017");

  assert(http.requests().length > 0);
  for (const request of http.requests()) {
    assert(request.url.toString().includes("XX0000000017"), request.url.toString());
    assertEquals(Object.keys(request.headers).sort(), ["Accept", "Authorization"]);
    assertNoPortfolioData(request);
  }
});

Deno.test("ProviderRequestContentTest.testRegisterRequestsCarryOnlyIdentifiersAndNoKey", async () => {
  const http = new RecordingHttp(() => json(200, '{"data":[],"meta":{"pagination":{"total":0}}}'));
  const register = new GleifCompanyRegister(gleifTransport(http.get), () => Promise.resolve(), CLOCK);

  await register.lookup(["XX0000000017", "XX0000000025"]);

  assert(http.requests().length > 0);
  for (const request of http.requests()) {
    assertEquals(Object.keys(request.headers), ["Accept"]);
    assertFalse(JSON.stringify(request.headers).includes(KEY));
    assertNoPortfolioData(request);
  }
});
