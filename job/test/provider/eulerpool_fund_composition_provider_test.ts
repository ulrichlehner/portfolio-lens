// Port of EulerpoolFundCompositionProviderTest. All payloads and identifiers here are invented, not copied provider data.
import { assert, assertEquals, assertFalse, assertRejects, assertThrows } from "@std/assert";
import {
  type CompositionResult,
  type CompositionStatus,
  type ProviderAccount,
  providerAccount,
} from "../../src/core/composition.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import { validate } from "../../src/core/composition_validator.ts";
import { isUsable } from "../../src/core/composition_validator.ts";
import { CompanyEnrichmentCache } from "../../src/core/company_enrichment_cache.ts";
import { compositionPersistencePolicy, effectiveMode } from "../../src/core/composition_persistence_policy.ts";
import { EnrichmentFailure } from "../../src/core/composition_refresh_coordinator.ts";
import type { InstrumentEvidence } from "../../src/core/instrument_evidence.ts";
import { resolve } from "../../src/core/instrument_resolver.ts";
import { incomplete, memberKey } from "../../src/core/revenue_split.ts";
import { IoError } from "../../src/http/io_error.ts";
import {
  CLASSIFICATION_REQUEST_COST,
  EulerpoolFundCompositionProvider,
  type EulerpoolResponse,
  eulerpoolResponse as response,
  ID,
  SYMBOL,
  type Transport,
} from "../../src/provider/eulerpool_fund_composition_provider.ts";
import { assertDec } from "../support/decimal.ts";

const NOW = "2026-01-03T12:00:00Z";
const REFRESH = "2026-01-02T01:00:00Z";
const CLOCK = () => new Date(NOW);
const ACCOUNT = providerAccount(ID, "local-one");
const FUND: CompositionInstrument = {
  label: "Invented fund",
  identifiers: { "ISIN": "SYNTHETIC001", [SYMBOL]: "FUND.TEST" },
};
const TOKEN = "synthetic-session-token";
const ROW = `{"etf_symbol":"FUND.TEST","symbol":"ROW.TEST","name":"Invented constituent",
 "isin":"SYNTHETIC002","cusip":"INVENTED2","percent":37.12345678901234567890123456789,
 "share":12.5,"value":210.0,"assetType":null,"logo":null,
 "updated_at":"2026-01-02T01:00:00Z"}`;

const withToken = (transport: Transport, localStorageConfirmed?: (account: ProviderAccount) => boolean) =>
  new EulerpoolFundCompositionProvider({
    credentials: () => Promise.resolve(TOKEN),
    transport,
    clock: CLOCK,
    localStorageConfirmed,
  });

const noRequest: Transport = () => {
  throw new Error("No request expected");
};

function retrieve(status: number, body: string | null, retryAfter: string | null = null): Promise<CompositionResult> {
  return withToken(() => Promise.resolve(response(status, body, retryAfter))).getComposition(ACCOUNT, FUND);
}

const retrieveBody = (body: string | null) => retrieve(200, body);
const text = (value: unknown) => JSON.stringify(value);

Deno.test("EulerpoolFundCompositionProviderTest.testIdentifierOnlyRequestUsesBearerHeaderAndIsinPreference", async () => {
  const calls: URL[] = [];
  const provider = new EulerpoolFundCompositionProvider({
    credentials: (account) => {
      assertEquals(account, ACCOUNT);
      return Promise.resolve(TOKEN);
    },
    transport: (url, authorization) => {
      calls.push(url);
      assertEquals(authorization, "Bearer " + TOKEN);
      assertEquals(url.protocol, "https:");
      assertEquals(url.hostname, "api.eulerpool.com");
      assertEquals(url.pathname, "/api/1/etf/holdings/SYNTHETIC001");
      assertEquals(url.search, "");
      assertEquals(url.username, "");
      assertFalse(url.toString().includes(TOKEN));
      assertFalse(url.toString().includes(FUND.label));
      return Promise.resolve(response(200, `[${ROW}]`));
    },
    clock: CLOCK,
  });

  assertEquals((await provider.getComposition(ACCOUNT, FUND)).status, "RECEIVED");
  assertEquals(calls.length, 1);
  assertFalse(text(provider).includes(TOKEN));
  assertFalse(String(provider).includes(TOKEN));
});

Deno.test("EulerpoolFundCompositionProviderTest.testExactDecimalAndIndependentProvenanceWithoutAcceptanceClaims", async () => {
  const result = await retrieveBody(`[${ROW}]`);
  assertEquals(result.status, "RECEIVED");
  const composition = result.composition!;
  assertEquals(composition.provenance.source, ACCOUNT);
  assertEquals(composition.provenance.fund, FUND);
  assertEquals(composition.provenance.retrievedAt, NOW);
  assertEquals(composition.provenance.providerRefreshedAt, REFRESH);
  assertEquals(composition.provenance.holdingsEffectiveDate, null);
  assertEquals(composition.denominator, "UNKNOWN");
  assertEquals(composition.exposureBasis, "UNKNOWN");
  assertEquals(composition.completeness, "UNKNOWN");
  const row = composition.constituents[0];
  assertEquals(row.weight, "0.3712345678901234567890123456789");
  assertEquals(row.instrument.label, "Invented constituent");
  assertEquals(row.instrument.identifiers, { "ISIN": "SYNTHETIC002", "CUSIP": "INVENTED2", [SYMBOL]: "ROW.TEST" });
  assertEquals(result.retryAfter, null);
});

Deno.test("EulerpoolFundCompositionProviderTest.testHundredPercentAndEquityLabelDoNotValidateSemantics", async () => {
  const composition = (await retrieveBody('[{"name":"Invented equity","percent":100,"assetType":"Equity"}]'))
    .composition!;
  assertEquals(composition.denominator, "UNKNOWN");
  assertEquals(composition.exposureBasis, "UNKNOWN");
  assertEquals(composition.completeness, "UNKNOWN");
  assertEquals(Object.keys(composition.constituents[0].instrument.identifiers).length, 0);
  const validation = validate(composition);
  assertFalse(isUsable(validation));
  assertEquals(validation.rows.length, 0);
  assertEquals(validation.shortfall, null);
});

Deno.test("EulerpoolFundCompositionProviderTest.testNullAndMissingFieldsRemainUnknown", async () => {
  for (
    const body of [
      '[{"name":null,"symbol":null,"isin":null,"cusip":null,"percent":null,"share":null,"value":null,"assetType":null,' +
      '"updated_at":null,"logo":null}]',
      "[{}]",
    ]
  ) {
    const composition = (await retrieveBody(body)).composition!;
    assertEquals(composition.provenance.providerRefreshedAt, null);
    assertEquals(composition.provenance.holdingsEffectiveDate, null);
    const row = composition.constituents[0];
    assertEquals(row.instrument.label, "");
    assertEquals(Object.keys(row.instrument.identifiers).length, 0);
    assertEquals(row.weight, null);
  }
});

Deno.test("EulerpoolFundCompositionProviderTest.testEmptyResponsesAreNotReplacementSnapshots", async () => {
  for (const result of [await retrieveBody("[]"), await retrieve(204, null), await retrieve(404, "not found")]) {
    assertEquals(result.status, "UNAVAILABLE");
    assertEquals(result.composition, null);
  }
});

Deno.test("EulerpoolFundCompositionProviderTest.testMalformedResponseIsRedacted", async () => {
  const bodies: (string | null)[] = [
    "",
    " ",
    "null",
    "{}",
    "not json " + TOKEN,
    "[",
    "[null]",
    "[true]",
    "[1]",
    "[] []",
    "[{name:'not strict JSON'}]",
    '[{"percent":NaN}]',
    '[{"percent":Infinity}]',
    '[{"percent":"37.5"}]',
    '[{"percent":true}]',
    '[{"percent":{}}]',
    '[{"name":9}]',
    '[{"isin":[]}]',
    '[{"assetType":false}]',
    '[{"share":"bad"}]',
    '[{"value":false}]',
    '[{"updated_at":"not a date"}]',
    null,
  ];
  for (const body of bodies) {
    const result = await retrieveBody(body);
    assertEquals(result.status, "MALFORMED_RESPONSE", String(body));
    assertEquals(result.composition, null);
    assertFalse(text(result).includes(TOKEN));
  }
});

Deno.test("EulerpoolFundCompositionProviderTest.testDuplicatesSignedAndOverfullWeightsAreNotDiscardedOrNormalized", async () => {
  const composition = (await retrieveBody(`[${ROW},${ROW},{"percent":-2.5},{"percent":120},{"percent":1e-25}]`))
    .composition!;
  assertEquals(composition.constituents.length, 5);
  assertEquals(composition.constituents[0], composition.constituents[1]);
  assertEquals(composition.constituents[2].weight, "-0.025");
  assertEquals(composition.constituents[3].weight, "1.20");
  assertEquals(composition.constituents[4].weight, "0.000000000000000000000000001");
});

Deno.test("EulerpoolFundCompositionProviderTest.testMixedRowRefreshDatesAreNotReportedAsNewestOrEffectiveDate", async () => {
  for (
    const second of [
      ROW.replace("2026-01-02T01:00:00Z", "2026-01-01T01:00:00Z"),
      ROW.replace('"2026-01-02T01:00:00Z"', "null"),
    ]
  ) {
    const composition = (await retrieveBody(`[${ROW},${second}]`)).composition!;
    assertEquals(composition.provenance.providerRefreshedAt, null);
    assertEquals(composition.provenance.holdingsEffectiveDate, null);
  }
});

Deno.test("EulerpoolFundCompositionProviderTest.testProviderSymbolLookupWithoutSearchOrEnrichmentRequests", async () => {
  const calls: URL[] = [];
  const provider = withToken((url) => {
    calls.push(url);
    return Promise.resolve(response(200, "[]"));
  });
  const fund = { label: "Invented ticker fund", identifiers: { [SYMBOL]: "FUND.TEST" } };
  assertEquals((await provider.getComposition(ACCOUNT, fund)).status, "UNAVAILABLE");
  assertEquals(calls.map(String), ["https://api.eulerpool.com/api/1/etf/holdings/FUND.TEST"]);
});

Deno.test("EulerpoolFundCompositionProviderTest.testMissingOrUnsafeIdentifiersDoNotCauseRequests", async () => {
  const provider = new EulerpoolFundCompositionProvider({
    credentials: () => {
      throw new Error("No credentials needed for unsupported lookup");
    },
    transport: noRequest,
    clock: CLOCK,
  });
  for (
    const identifiers of [
      {} as Record<string, string>,
      { "CUSIP": "INVENTED1" },
      { "ISIN": " " },
      { "ISIN": "../escape" },
      { "ISIN": "id?token=secret" },
      { "ISIN": "https://example.invalid" },
      { "ISIN": "id\r\nheader" },
    ]
  ) {
    const result = await provider.getComposition(ACCOUNT, { label: "Never use this name as lookup", identifiers });
    assertEquals(result.status, "UNSUPPORTED");
  }
});

Deno.test("EulerpoolFundCompositionProviderTest.testMissingAndInvalidCredentialsDoNotCauseRequests", async () => {
  for (const token of [null, "", " ", "bad\r\nheader"]) {
    const provider = new EulerpoolFundCompositionProvider({
      credentials: () => Promise.resolve(token),
      transport: noRequest,
      clock: CLOCK,
    });
    assertEquals((await provider.getComposition(ACCOUNT, FUND)).status, "AUTHENTICATION_FAILED");
  }
});

Deno.test("EulerpoolFundCompositionProviderTest.testAccountsAreResolvedIndependentlyOnEveryCall", async () => {
  const other = providerAccount(ID, "local-two");
  const tokens = new Map<string, string>([[ACCOUNT.accountId, TOKEN], [other.accountId, "other-synthetic-token"]]);
  const headers: string[] = [];
  const provider = new EulerpoolFundCompositionProvider({
    credentials: (account) => Promise.resolve(tokens.get(account.accountId) ?? null),
    transport: (_url, authorization) => {
      headers.push(authorization);
      return Promise.resolve(response(200, "[]"));
    },
    clock: CLOCK,
  });
  await provider.getComposition(ACCOUNT, FUND);
  await provider.getComposition(other, FUND);
  tokens.set(ACCOUNT.accountId, "replacement-synthetic-token");
  await provider.getComposition(ACCOUNT, FUND);
  tokens.delete(ACCOUNT.accountId);
  assertEquals((await provider.getComposition(ACCOUNT, FUND)).status, "AUTHENTICATION_FAILED");
  assertEquals(headers, ["Bearer " + TOKEN, "Bearer other-synthetic-token", "Bearer replacement-synthetic-token"]);
});

Deno.test("EulerpoolFundCompositionProviderTest.testFailureStatusesNeverExposeReflectedBodyOrRetryForAuth", async () => {
  const expected: [number, CompositionStatus][] = [
    [401, "AUTHENTICATION_FAILED"],
    [402, "ENTITLEMENT_FAILED"],
    [403, "ENTITLEMENT_FAILED"],
    [500, "FAILED"],
    [302, "FAILED"],
  ];
  for (const [status, expectedStatus] of expected) {
    const result = await retrieve(status, "reflected secret: " + TOKEN, "60");
    assertEquals(result.status, expectedStatus);
    assertEquals(result.composition, null);
    assertEquals(result.retryAfter, null);
    assertFalse(text(result).includes(TOKEN));
  }
  const reflected: EulerpoolResponse = response(401, TOKEN, TOKEN);
  assertFalse(reflected.toString().includes(TOKEN));
  assertFalse(text(reflected).includes(TOKEN));
});

Deno.test("EulerpoolFundCompositionProviderTest.testRateLimitRetryMetadataUsesClockAndHttpDate", async () => {
  assertEquals((await retrieve(429, TOKEN, "75")).retryAfter, "2026-01-03T12:01:15Z");
  assertEquals((await retrieve(429, TOKEN, "Sat, 3 Jan 2026 12:02:00 GMT")).retryAfter, "2026-01-03T12:02:00Z");
  for (const header of [null, "-1", "invalid " + TOKEN, "999999999999999999999999999999999"]) {
    const result = await retrieve(429, TOKEN, header);
    assertEquals(result.status, "RATE_LIMITED");
    assertEquals(result.retryAfter, null);
    assertEquals(result.composition, null);
    assertFalse(text(result).includes(TOKEN));
  }
});

Deno.test("EulerpoolFundCompositionProviderTest.testTransportAndCredentialErrorsAreRedacted", async () => {
  let provider = withToken((_url, authorization) => Promise.reject(new IoError("reflected " + authorization)));
  let result = await provider.getComposition(ACCOUNT, FUND);
  assertEquals(result.status, "FAILED");
  assertFalse(text(result).includes(TOKEN));

  provider = new EulerpoolFundCompositionProvider({
    credentials: () => Promise.reject(new IoError(TOKEN)),
    transport: noRequest,
    clock: CLOCK,
  });
  result = await provider.getComposition(ACCOUNT, FUND);
  assertEquals(result.status, "FAILED");
  assertFalse(text(result).includes(TOKEN));
});

Deno.test("EulerpoolFundCompositionProviderTest.testDiscoveryIsSafelyUnconfiguredAndPersistenceAlwaysUnverified", async () => {
  const provider = new EulerpoolFundCompositionProvider();
  assertEquals((await provider.getComposition(ACCOUNT, FUND)).status, "AUTHENTICATION_FAILED");
  const other = providerAccount(ID, "local-two");
  for (const account of [ACCOUNT, other]) {
    const policy = provider.getPersistencePolicy(account);
    assertEquals(policy.account, account);
    assertEquals(policy.permission, "UNVERIFIED");
    assertEquals(policy.maximumAgeSeconds, null);
    assertEquals(effectiveMode(policy, true), "SESSION_ONLY");
    assertEquals(effectiveMode(policy, null), "SESSION_ONLY");
  }
  const wrong = providerAccount("OTHER-PROVIDER", "local-one");
  assertThrows(() => provider.getPersistencePolicy(wrong), RangeError);
  await assertRejects(() => provider.getComposition(wrong, FUND), RangeError);
});

Deno.test("EulerpoolFundCompositionProviderTest.testPersistencePermittedOnlyForConfirmedAccount", () => {
  const other = providerAccount(ID, "local-two");
  const provider = withToken(noRequest, (account) => account.accountId === ACCOUNT.accountId);

  const confirmed = provider.getPersistencePolicy(ACCOUNT);
  assertEquals(confirmed.permission, "PERMITTED");
  assertEquals(confirmed.maximumAgeSeconds, null);
  assertEquals(effectiveMode(confirmed, null), "PERSISTENT");
  assertEquals(effectiveMode(confirmed, false), "SESSION_ONLY");

  const unconfirmed = provider.getPersistencePolicy(other);
  assertEquals(unconfirmed.permission, "UNVERIFIED");
  assertEquals(effectiveMode(unconfirmed, true), "SESSION_ONLY");
});

function classify(instrument: CompositionInstrument, transport: Transport): Promise<InstrumentEvidence | null> {
  return withToken(transport).classify(ACCOUNT, instrument);
}

Deno.test("EulerpoolFundCompositionProviderTest.testClassifyStockAsGroupedEquity", async () => {
  const instrument = { label: "APPLE", identifiers: { "ISIN": "SYNTHETIC100" } };
  const evidence = (await classify(instrument, () =>
    Promise.resolve(response(
      200,
      '{"count":1,"results":[{"name":"Apple","isin":"SYNTHETIC100","ticker":"APL","type":"stock","currency":null}]}',
    ))))!;
  assertEquals(evidence.classification!.value, "EQUITY");
  assert(evidence.company != null);
  assertEquals(evidence.company.value.value, "SYNTHETIC100");
});

Deno.test("EulerpoolFundCompositionProviderTest.testClassifyEtfAsFundWithoutCompany", async () => {
  const instrument = { label: "Invented fund", identifiers: { "ISIN": "SYNTHETIC001" } };
  const evidence = (await classify(instrument, () =>
    Promise.resolve(response(
      200,
      '{"count":1,"results":[{"name":"Fund","isin":"SYNTHETIC001","ticker":"F.T","type":"etf","currency":null}]}',
    ))))!;
  assertEquals(evidence.classification!.value, "FUND");
  assertEquals(evidence.company, null);
});

Deno.test("EulerpoolFundCompositionProviderTest.testClassifyBondThroughBondListFallback", async () => {
  const instrument = { label: "Invented bond", identifiers: { "ISIN": "SYNTHETICBND1" } };
  const evidence = (await classify(instrument, (url) =>
    Promise.resolve(
      url.pathname === "/api/1/equity/search" ? response(200, '{"count":0,"results":[]}') : response(
        200,
        '{"data":[{"isin":"SYNTHETICBND1","figi":null,"description":"Bond","exchange":null}],"total":1,"offset":0,"limit":50}',
      ),
    )))!;
  assertEquals(evidence.classification!.value, "OTHER_NON_EQUITY");
  assertEquals(evidence.company, null);
});

Deno.test("EulerpoolFundCompositionProviderTest.testClassifyUnknownReturnsEmpty", async () => {
  const instrument = { label: "Invented unknown", identifiers: { "ISIN": "SYNTHETICUNK1" } };
  const evidence = await classify(instrument, () => Promise.resolve(response(200, '{"count":0,"results":[]}')));
  assertEquals(evidence, null);
});

Deno.test("EulerpoolFundCompositionProviderTest.testClassificationDoesNotHideTransportErrors", async () => {
  const instrument = { label: "Invented", identifiers: { "ISIN": "SYNTHETICERR1" } };
  const provider = withToken(() => Promise.reject(new IoError("transport")));
  await assertRejects(() => provider.classify(ACCOUNT, instrument), IoError);
  assertEquals(await provider.classify(ACCOUNT, { label: "No id", identifiers: {} }), null);
});

Deno.test("EulerpoolFundCompositionProviderTest.testProfileFallbackRequiresMatchingIdentity", async () => {
  const instrument = { label: "Synthetic issuer", identifiers: { "ISIN": "SYNTHETIC100" } };
  for (const returned of ["SYNTHETIC100", "DIFFERENT"]) {
    const evidence = await classify(instrument, (url) =>
      Promise.resolve(
        url.pathname.includes("/profile/")
          ? response(200, `{"isin":"${returned}","sector":"Industrials","industry":"Services"}`)
          : response(200, '{"results":[],"data":[]}'),
      ));
    assertEquals(evidence != null, returned === "SYNTHETIC100");
  }
});

Deno.test("EulerpoolFundCompositionProviderTest.testDifferentIsinIsNotAcceptedFromSingleOrTickerMatch", async () => {
  const instrument = { label: "Synthetic wanted", identifiers: { "ISIN": "SYNTHETIC100", [SYMBOL]: "SYN" } };
  const evidence = await classify(instrument, (url) =>
    Promise.resolve(
      url.pathname.endsWith("/search")
        ? response(200, '{"results":[{"isin":"DIFFERENT","ticker":"SYN","type":"stock"}]}')
        : response(404, ""),
    ));
  assertEquals(evidence, null);
});

Deno.test("EulerpoolFundCompositionProviderTest.testClassificationFailureStopsFallbackRequests", async () => {
  const instrument = { label: "Synthetic", identifiers: { "ISIN": "SYNTHETIC100" } };
  for (const status of [401, 403, 429]) {
    let requests = 0;
    await assertRejects(
      () =>
        classify(instrument, () => {
          requests++;
          return Promise.resolve(response(status, "", "60"));
        }),
      EnrichmentFailure,
    );
    assertEquals(requests, 1);
  }
});

Deno.test("EulerpoolFundCompositionProviderTest.testClassificationRequestCostBoundsFallbacks", async () => {
  let requests = 0;
  const instrument = { label: "Synthetic", identifiers: { "ISIN": "SYNTHETIC100", [SYMBOL]: "SYN" } };
  assertEquals(
    await classify(instrument, () => {
      requests++;
      return Promise.resolve(response(404, ""));
    }),
    null,
  );
  assertEquals(requests, CLASSIFICATION_REQUEST_COST);
});

// The three tests that share profiles use the real company enrichment cache, in memory: the session keeps the profiles
// of an account whose policy does not verify retention (as the Java test's profileCache()).
function profileCache(): CompanyEnrichmentCache {
  const cache = new CompanyEnrichmentCache(null, CLOCK);
  cache.configure(compositionPersistencePolicy(ACCOUNT, "UNVERIFIED", null), null);
  return cache;
}

Deno.test("EulerpoolFundCompositionProviderTest.testConstituentIsClassifiedFromItsProfileInOneRequestAndSharesIt", async () => {
  const cache = profileCache();
  const paths: string[] = [];
  const provider = withToken((url) => {
    paths.push(url.pathname);
    if (url.pathname === "/api/1/equity/profile/XX0000000017") {
      return Promise.resolve(response(
        200,
        '{"isin":"XX0000000017","country":"United States","sector":"Invented sector","industry":null}',
      ));
    }
    throw new Error("Only the profile is needed");
  });
  const instrument = { label: "Invented company", identifiers: { "ISIN": "XX0000000017" } };
  const requests = { count: 0 };
  const evidence = (await provider.classify(ACCOUNT, instrument, { profiles: cache, profileFirst: true, requests }))!;
  assertEquals(evidence.classification!.value, "EQUITY");
  assert(evidence.company != null);
  assertEquals(requests.count, 1);
  assertEquals(paths, ["/api/1/equity/profile/XX0000000017"]);
  // Enrichment finds the profile in the shared cache.
  const shared = cache.profile(ACCOUNT, "XX0000000017")!.value!;
  assertEquals(shared.country, "US");
  assertEquals(shared.sector, "Invented sector");

  // A known profile classifies without any request.
  const again = { count: 0 };
  const known = await provider.classify(ACCOUNT, instrument, { profiles: cache, profileFirst: true, requests: again });
  assertEquals(known!.classification!.value, "EQUITY");
  assertEquals(again.count, 0);
  assertEquals(paths.length, 1);
});

Deno.test("EulerpoolFundCompositionProviderTest.testProfileNotFoundIsSharedAndSearchDecides", async () => {
  const cache = profileCache();
  const paths: string[] = [];
  const provider = withToken((url) => {
    paths.push(url.pathname);
    return Promise.resolve(
      url.pathname === "/api/1/equity/search"
        ? response(200, '{"results":[{"isin":"XX0000000025","type":"etf"}]}')
        : response(404, ""),
    );
  });
  const instrument = { label: "Invented fund", identifiers: { "ISIN": "XX0000000025" } };
  const requests = { count: 0 };
  const evidence = (await provider.classify(ACCOUNT, instrument, { profiles: cache, profileFirst: true, requests }))!;
  assertEquals(evidence.classification!.value, "FUND");
  assertEquals(paths, ["/api/1/equity/profile/XX0000000025", "/api/1/equity/search"]);
  assertEquals(requests.count, 2);
  // "Not found" is an answer for enrichment too.
  assertEquals(cache.profile(ACCOUNT, "XX0000000025")!.value, null);

  // Search first, as for held instruments: the known "not found" saves the profile request.
  paths.length = 0;
  const held = { count: 0 };
  assert(
    await provider.classify(ACCOUNT, instrument, { profiles: cache, profileFirst: false, requests: held }) != null,
  );
  assertEquals(paths, ["/api/1/equity/search"]);
  assertEquals(held.count, 1);
});

Deno.test("EulerpoolFundCompositionProviderTest.testSearchAnswerForOtherIsinOrMalformedBodyIsAnAnsweredLookup", async () => {
  const instrument = { label: "Invented", identifiers: { "ISIN": "SYNTHETIC0001" } };
  assertEquals(
    await classify(
      instrument,
      () => Promise.resolve(response(200, '{"count":1,"results":[{"isin":"SYNTHETIC0002","type":"stock"}]}')),
    ),
    null,
  );
  assertEquals(await classify(instrument, () => Promise.resolve(response(200, "<html>not json"))), null);
});

Deno.test("EulerpoolFundCompositionProviderTest.testClientErrorsOfOneInstrumentAreAnsweredLookups", async () => {
  const instrument = { label: "Invented", identifiers: { "ISIN": "SYNTHETIC0001" } };
  for (const status of [400, 404, 410, 422]) {
    assertEquals(await classify(instrument, () => Promise.resolve(response(status, ""))), null, String(status));
  }
});

Deno.test("EulerpoolFundCompositionProviderTest.testServerErrorsAndTimeoutsAreNotAnswers", async () => {
  const instrument = { label: "Invented", identifiers: { "ISIN": "SYNTHETIC0001" } };
  for (const status of [408, 500, 502, 503]) {
    await assertRejects(
      () => classify(instrument, () => Promise.resolve(response(status, ""))),
      IoError,
      undefined,
      String(status),
    );
  }
  // A later step failing is not an answer either.
  await assertRejects(
    () => classify(instrument, (url) => Promise.resolve(response(url.pathname.includes("bonds") ? 503 : 404, ""))),
    IoError,
  );
});

Deno.test("EulerpoolFundCompositionProviderTest.testInstrumentWithoutIsinIsOnlySearched", async () => {
  const requests = { count: 0 };
  const provider = withToken(() => Promise.resolve(response(404, "")));
  const instrument = { label: "Invented", identifiers: { [SYMBOL]: "SYN" } };
  assertEquals(
    await provider.classify(ACCOUNT, instrument, { profiles: profileCache(), profileFirst: true, requests }),
    null,
  );
  // Profile and bond list answer by ISIN only.
  assertEquals(requests.count, 1);
});

Deno.test("EulerpoolFundCompositionProviderTest.testSecondaryTickerDoesNotCreateConflictingAliasesAcrossFunds", async () => {
  const first = { label: "Synthetic first listing", identifiers: { "ISIN": "SYNTHETIC100", [SYMBOL]: "SYN.FIRST" } };
  const second = { label: "Synthetic second listing", identifiers: { "ISIN": "SYNTHETIC100", [SYMBOL]: "SYN.SECOND" } };
  const evidence = (await classify(
    first,
    () => Promise.resolve(response(200, '{"results":[{"isin":"SYNTHETIC100","ticker":"SYN","type":"stock"}]}')),
  ))!;
  assertEquals(evidence.identifiers, { "ISIN": "SYNTHETIC100" });
  const resolved = await resolve(second, [evidence], () => Promise.resolve([]), () => false);
  assertEquals(resolved.state, "GROUPED_EQUITY");
});

Deno.test("EulerpoolFundCompositionProviderTest.testLegitimateDuplicateRowsAreKept", async () => {
  const fund = { label: "Synthetic fund", identifiers: { "ISIN": "SYNTHETIC-DUP" } };
  const result = await withToken(() =>
    Promise.resolve(response(
      200,
      "[" +
        '{"isin":"SYNTHETIC-DUP1","name":"Same instrument","percent":30.0,"share":1000,"value":300,"updated_at":"2026-01-01T00:00:00Z"},' +
        '{"isin":"SYNTHETIC-DUP1","name":"Same instrument","percent":70.0,"share":2000,"value":700,"updated_at":"2026-01-01T00:00:00Z"}]',
    ))
  ).getComposition(ACCOUNT, fund);
  assertEquals(result.status, "RECEIVED");
  assertEquals(result.composition!.constituents.length, 2);
});

Deno.test("EulerpoolFundCompositionProviderTest.testRepeatedSecurityWithSameNominalAndDifferentWeightIsMalformed", async () => {
  const fund = { label: "Synthetic fund", identifiers: { "ISIN": "SYNTHETIC-DUP" } };
  const result = await withToken(() =>
    Promise.resolve(response(
      200,
      "[" +
        '{"isin":"SYNTHETIC-DUP1","name":"Same instrument","percent":60.0,"share":1000,"value":600,"updated_at":"2026-01-01T00:00:00Z"},' +
        '{"isin":"SYNTHETIC-DUP1","name":"Same instrument","percent":40.0,"share":1000,"value":400,"updated_at":"2026-01-01T00:00:00Z"}]',
    ))
  ).getComposition(ACCOUNT, fund);
  assertEquals(result.status, "MALFORMED_RESPONSE");
  assertEquals(result.composition, null);
});

Deno.test("EulerpoolFundCompositionProviderTest.testCompanyProfileFieldsAreParsedStrictly", async () => {
  const calls: URL[] = [];
  const provider = withToken((url) => {
    calls.push(url);
    return Promise.resolve(response(
      200,
      `{"isin":"XX0000000017","ticker":"SYN","name":"Invented company","logo":null,
 "country":"United States","currency":"USD","employees":12.5,"sector":"Invented sector",
 "industry":"Invented industry","ipo":"2001-01-01","mcap":1234.5,"shares":10.0,
 "website":null,"wkn":null,"description":"Invented"}`,
    ));
  });
  const profile = (await provider.profile(ACCOUNT, "XX0000000017"))!;
  assertEquals(calls[0].pathname, "/api/1/equity/profile/XX0000000017");
  assertEquals(profile.country, "US");
  assertEquals(profile.currency, "USD");
  assertEquals(profile.sector, "Invented sector");
  assertEquals(profile.industry, "Invented industry");
  assertDec(profile.marketCapMillions, "1234.5");
  assertEquals(profile.retrievedAt, NOW);
});

Deno.test("EulerpoolFundCompositionProviderTest.testCompanyProfileUnmappedCountryNotFoundAndMalformedAnswers", async () => {
  const unmapped =
    (await withToken(() =>
      Promise.resolve(response(200, '{"isin":"XX0000000017","country":"Invented Land","mcap":null}'))
    ).profile(ACCOUNT, "XX0000000017"))!;
  assertEquals(unmapped.country, null);
  assertEquals(unmapped.marketCapMillions, null);

  // descriptive fields of an unexpected type or length are unknown, the profile still counts
  const awkward = (await withToken(() =>
    Promise.resolve(response(
      200,
      '{"isin":"XX0000000017","country":7,"currency":["USD"],"sector":"Invented sector","industry":"' +
        "x".repeat(2000) + '","mcap":"n/a"}',
    ))
  ).profile(ACCOUNT, "XX0000000017"))!;
  assertEquals(awkward.sector, "Invented sector");
  assertEquals(awkward.country, null);
  assertEquals(awkward.currency, null);
  assertEquals(awkward.industry, null);
  assertEquals(awkward.marketCapMillions, null);

  assertEquals(
    await withToken(() => Promise.resolve(response(404, null))).profile(ACCOUNT, "XX0000000017"),
    null,
  );
  for (
    const body of [
      '{"isin":"XX0000000025","sector":"Other"}',
      '{"isin":1}',
      '{"isin":"XX0000000017"} trailing',
      "[]",
      "",
    ]
  ) {
    const provider = withToken(() => Promise.resolve(response(200, body)));
    await assertRejects(() => provider.profile(ACCOUNT, "XX0000000017"), IoError, undefined, body);
  }
  const limited = withToken(() => Promise.resolve(response(429, null, "60")));
  const failure = await assertRejects(() => limited.profile(ACCOUNT, "XX0000000017"), EnrichmentFailure);
  assertEquals(failure.result.status, "RATE_LIMITED");
  await assertRejects(() => limited.profile(ACCOUNT, "XX/../other"), RangeError);
});

function regions(body: string, calls: URL[]) {
  return withToken((url) => {
    calls.push(url);
    return Promise.resolve(response(200, body));
  });
}

Deno.test("EulerpoolFundCompositionProviderTest.testRevenueRegionsUseLatestPeriodAndLargestGeographicalAxis", async () => {
  const calls: URL[] = [];
  const split = (await regions(
    `[{"period":"2023-06-30","unit":"u_usd","axis":"srt_StatementGeographicalAxis","label":"Old","value":1,"percentage":100,"member":"country_FR","symbol":"SYN"},
 {"period":"2024-06-30","unit":"u_usd","axis":"srt_ProductOrServiceAxis","label":"Product","value":1,"percentage":100,"member":"x_Product","symbol":"SYN"},
 {"period":"2024-06-30","unit":"u_usd","axis":"srt_StatementGeographicalAxis","label":"United States","value":6,"percentage":60,"member":"country_US","symbol":"SYN"},
 {"period":"2024-06-30","unit":"u_usd","axis":"srt_StatementGeographicalAxis","label":"Europe","value":3,"percentage":30,"member":"srt_EuropeMember","symbol":"SYN"},
 {"period":"2024-06-30","unit":"u_usd","axis":"srt_StatementGeographicalAxis","label":"Other","value":1,"percentage":10,"member":"","symbol":"SYN"},
 {"period":"2024-06-30","unit":"u_usd","axis":"x_OtherGeographicalAxis","label":"Asia","value":10,"percentage":100,"member":"x_AsiaMember","symbol":"SYN"}]`,
    calls,
  ).revenueRegions(ACCOUNT, "XX0000000017"))!;
  assertEquals(calls[0].pathname, "/api/1/equity/regions/XX0000000017");
  assertEquals(split.period, "2024-06-30");
  assertEquals(split.shares.length, 3);
  assertDec(split.shares[0].percent, "60");
  assertEquals(memberKey(split.shares[0].member), "country:US");
  assertFalse(incomplete(split));
  assertEquals(split.retrievedAt, NOW);
});

Deno.test("EulerpoolFundCompositionProviderTest.testRevenueRegionsNotFoundEmptyAndMalformedAnswers", async () => {
  assertEquals(
    await withToken(() => Promise.resolve(response(404, null))).revenueRegions(ACCOUNT, "XX0000000017"),
    null,
  );
  assertEquals(await regions("[]", []).revenueRegions(ACCOUNT, "XX0000000017"), null);
  // Only non-geographical axes: no revenue by region.
  assertEquals(
    await regions('[{"period":"2024-06-30","axis":"srt_ProductOrServiceAxis","percentage":100}]', [])
      .revenueRegions(ACCOUNT, "XX0000000017"),
    null,
  );
  for (
    const body of [
      "{}",
      "[1]",
      '[{"axis":"geo"}]',
      '[{"period":"soon","axis":"geo"}]',
      '[{"period":"2024-06-30","axis":"geographical","percentage":"7"}]',
      "[] trailing",
      "",
    ]
  ) {
    const provider = regions(body, []);
    await assertRejects(() => provider.revenueRegions(ACCOUNT, "XX0000000017"), IoError, undefined, body);
  }
  const limited = withToken(() => Promise.resolve(response(429, null, "60")));
  const failure = await assertRejects(() => limited.revenueRegions(ACCOUNT, "XX0000000017"), EnrichmentFailure);
  assertEquals(failure.result.status, "RATE_LIMITED");
  await assertRejects(() => limited.revenueRegions(ACCOUNT, "XX/../other"), RangeError);
});
