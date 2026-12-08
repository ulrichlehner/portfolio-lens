// status.json and state.json are public interface: the output directory is read by monitoring and by the next run, the
// cache directory by the next run of either job. The Java test StatusFixtureTest records what the Java classes write for
// synthetic data in src/test/resources/recorded/job-status/. The tests here write the same data with the TypeScript
// classes, byte for byte, and read the recorded files.
import { assert, assertEquals, assertThrows } from "@std/assert";
import type { AccountSnapshot } from "../../src/core/composition_request_budget.ts";
import { providerAccount } from "../../src/core/composition.ts";
import { INSTANT_MIN } from "../../src/core/dates.ts";
import { Dec } from "../../src/core/decimal.ts";
import { failedLookup } from "../../src/core/company_enrichment_service.ts";
import type { Period } from "../../src/core/performance_periods.ts";
import type { KindResult, NotEvaluated, Result as SignalsResult } from "../../src/core/review_signals.ts";
import { SIGNAL_KINDS } from "../../src/core/signal_kind.ts";
import { IoError } from "../../src/http/io_error.ts";
import { ID } from "../../src/provider/eulerpool_fund_composition_provider.ts";
import { durationText } from "../../src/job/java_duration.ts";
import * as LensConfig from "../../src/job/lens_config.ts";
import { backoffKey, FILE as STATE_FILE, RunState } from "../../src/job/run_state.ts";
import { FILE as STATUS_FILE, type PerformanceStatus, StatusFile } from "../../src/job/status_file.ts";
import { TempFolder } from "../support/temp_folder.ts";

const RECORDED = decodeURIComponent(
  new URL("../../../src/test/resources/recorded/job-status/", import.meta.url).pathname,
);
const START = "2026-07-20T08:00:00Z";
const GENERATED = "2026-07-20T08:00:41.250Z";
const NEXT = "2026-07-21T08:00:00Z";
const LATER = "2026-07-20T09:00:00Z";
const LATEST = "2026-07-21T09:30:15.123456789Z";
const KEY = "synthetic-provider-key";
const SALT = "000102030405060708090a0b0c0d0e0f";
// LensRun.ACCOUNT of part 5c
const ACCOUNT = providerAccount(ID, "local");

const recorded = (name: string) => Deno.readTextFileSync(RECORDED + name);

/** The files of the recorded folder: the names that the Java test writes. */
const NAMES = [
  "key-revision-none.txt",
  "key-revision.txt",
  "settings.txt",
  "state-full.json",
  "state-minimal.json",
  "status-failed.json",
  "status-rewritten.json",
  "status-skipped.json",
  "status-written.json",
];

const performance = (state: PerformanceStatus["state"], failure: string | null, tradeWarnings: number) => {
  const periods: Period[] = [
    { kind: "YEAR_TO_DATE", opening: "2025-12-31", closing: "2026-07-17", available: true },
    { kind: "ONE_YEAR", opening: "2025-07-17", closing: "2026-07-17", available: true },
    { kind: "TWO_YEARS", opening: "2024-07-17", closing: "2026-07-17", available: false },
    { kind: "SINCE_FIRST_TRADE", opening: "2025-03-03", closing: "2026-07-17", available: true },
  ];
  return { state, failure, periods, tradeWarnings };
};

function signals(): SignalsResult {
  const reasons: NotEvaluated[] = [
    "NO_BENCHMARK",
    "FEWER_THAN_TWO_DECOMPOSED_FUNDS",
    "NO_LOOK_THROUGH",
    "NO_TRADES",
    "NO_PERIOD",
    "NO_SECURITIES_VALUE",
  ];
  let reason = 0;
  const kinds: KindResult[] = SIGNAL_KINDS.map((kind) => {
    if (kind === "BEHIND_BENCHMARK") {
      const signal = (uuid: string) => ({
        kind,
        subject: { type: "instrument" as const, uuid, name: `Synthetic ${uuid}` },
        measures: [],
        threshold: new Dec(1),
        ordering: new Dec(10),
      });
      return { kind, reason: null, signals: [signal("one"), signal("two")] };
    }
    if (kind === "BEHIND_PORTFOLIO") return { kind, reason: null, signals: [] };
    return { kind, reason: reasons[reason++ % reasons.length], signals: [] };
  });
  return { kinds, leftOut: new Map() };
}

Deno.test("status compat: the recorded folder holds the files of the Java test", () => {
  assertEquals([...Deno.readDirSync(RECORDED)].map((entry) => entry.name).sort(), NAMES);
});

/** The status files of the Java test, written in its order. */
function checkStatusFiles(): void {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const text = () => Deno.readTextFileSync(`${directory}/${STATUS_FILE}`);

  const written = StatusFile.read(directory);
  written.written(START, GENERATED, "UNCONFIRMED", 3, NEXT);
  written.budget({ used: 120, capacity: 20000, windowSeconds: 24 * 3600, oldestExpiresAt: NEXT });
  written.performance(performance("OK", null, 2));
  written.benchmark("OK", "2020-01-02", "2026-07-17");
  written.gold("UNAVAILABLE", null, null);
  written.signals(signals());
  written.write(directory);
  assertEquals(text(), recorded("status-written.json"));

  const skipped = StatusFile.read(directory);
  skipped.checked(LATER, "ENABLED");
  skipped.write(directory);
  assertEquals(text(), recorded("status-skipped.json"));

  const failed = StatusFile.read(directory);
  failed.failed(LATEST, "synthetic failure: a=b <c> & 'd' \"quoted\" \\ é \t", "NO_KEY");
  failed.write(directory);
  assertEquals(text(), recorded("status-failed.json"));

  const again = StatusFile.read(directory);
  again.written(LATEST, LATEST, "UNCONFIRMED", 0, null);
  again.budget({ used: 0, capacity: 1, windowSeconds: 90 * 60, oldestExpiresAt: null });
  again.performance(performance("FAILED", "synthetic reason", 0));
  again.benchmark("STALE", "2020-01-02", "2026-07-10");
  again.gold("NOT_CONFIGURED", null, null);
  again.write(directory);
  assertEquals(text(), recorded("status-rewritten.json"));
}

Deno.test("StatusFixtureTest.testRecordedStatusAndStateEqualWhatTheClassesWrite", () => {
  checkStatusFiles();
  checkStateFiles();
  checkSettings();
});

Deno.test("status compat: a status.json that Java wrote is read and written back unchanged", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  for (const name of ["status-written.json", "status-skipped.json", "status-failed.json", "status-rewritten.json"]) {
    Deno.writeTextFileSync(`${directory}/${STATUS_FILE}`, recorded(name));
    const status = StatusFile.read(directory);
    status.write(directory);
    assertEquals(Deno.readTextFileSync(`${directory}/${STATUS_FILE}`), recorded(name), name);
  }
  // the members as text
  Deno.writeTextFileSync(`${directory}/${STATUS_FILE}`, recorded("status-written.json"));
  const status = StatusFile.read(directory);
  assertEquals(status.get("result"), "written");
  assertEquals(status.get("pendingLookups"), "3");
  assertEquals(status.get("generatedAt"), GENERATED);
  assertEquals(status.get("error"), null);
  assertThrows(() => status.get("budget"), TypeError);
});

/** The seed of the Java test: a state with a salt and nothing else. */
const SEED = `{"version":1,"salt":"${SALT}","budget":{"charges":[],"providerRetryAt":"MIN"},"attempts":[]}`;

/** The state files of the Java test and the key revision, a Java long. */
function checkStateFiles(): void {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const text = () => Deno.readTextFileSync(`${directory}/${STATE_FILE}`);
  Deno.writeTextFileSync(`${directory}/${STATE_FILE}`, SEED);
  RunState.read(directory, ACCOUNT)!.write(directory, ACCOUNT);
  assertEquals(text(), recorded("state-minimal.json"));

  const state = RunState.read(directory, ACCOUNT)!;
  const revision = state.keyRevision(KEY);
  assertEquals(`${revision}\n`, recorded("key-revision.txt"));
  assertEquals(`${state.keyRevision(null)}\n`, recorded("key-revision-none.txt"));
  const account: AccountSnapshot = { account: ACCOUNT, configuration: revision, suspended: true, retryAt: LATER };
  state.budget = {
    charges: [{ at: START, units: 40 }, { at: LATER, units: 80 }, { at: LATEST, units: 1 }],
    providerRetryAt: NEXT,
    accounts: [account],
  };
  state.attempts = [
    {
      identifiers: { ISIN: "XF0000000001", WKN: "SYN001" },
      attemptedAt: START,
      retryAt: INSTANT_MIN,
      noComposition: false,
      composition: true,
    },
    {
      identifiers: { ISIN: "XS0000000002" },
      attemptedAt: LATER,
      retryAt: NEXT,
      noComposition: true,
      composition: false,
    },
  ];
  state.fingerprint = "0123456789abcdef";
  state.nextDueAt = NEXT;
  for (let index = 1; index <= 14; index++) {
    const identifiers = { ISIN: `XX00000000${String(index).padStart(2, "0")}`, kind: `profile${index}` };
    state.lookupBackoff.set(backoffKey(identifiers), {
      identifiers,
      backoff: {
        failures: index % 4 + 1,
        nextAttempt: new Date(Date.parse(START) + index * 3600_000).toISOString().replace(".000Z", "Z"),
      },
    });
  }
  state.failedLookups = [
    failedLookup("PROFILE", "XX0000000010", 2, NEXT),
    failedLookup("REGISTER", "XX0000000028", 1, LATER),
  ];
  state.validationRules = 2;
  state.write(directory, ACCOUNT);
  assertEquals(text(), recorded("state-full.json"));
}

Deno.test("status compat: a state.json that Java wrote is read and written back unchanged", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  for (const name of ["state-minimal.json", "state-full.json"]) {
    Deno.writeTextFileSync(`${directory}/${STATE_FILE}`, recorded(name));
    const state = RunState.read(directory, ACCOUNT)!;
    state.write(directory, ACCOUNT);
    assertEquals(Deno.readTextFileSync(`${directory}/${STATE_FILE}`), recorded(name), name);
  }
  const state = RunState.read(directory, ACCOUNT)!;
  assertEquals(state.budget.charges.length, 3);
  assertEquals(state.budget.providerRetryAt, NEXT);
  assertEquals(state.budget.accounts.length, 1);
  assertEquals(state.budget.accounts[0].configuration, state.keyRevision(KEY));
  assertEquals(state.attempts[0].retryAt, INSTANT_MIN);
  assertEquals(state.attempts[1].noComposition, true);
  assertEquals(state.fingerprint, "0123456789abcdef");
  assertEquals(state.nextDueAt, NEXT);
  assertEquals(state.lookupBackoff.size, 14);
  assertEquals(state.failedLookups.map((lookup) => lookup.kind), ["PROFILE", "REGISTER"]);
  assertEquals(state.validationRules, 2);
});

/** The settings of the Java test, in its order. */
const SCENARIOS: Record<string, string>[] = [
  {},
  { [LensConfig.LIMIT_DRAWDOWN]: "25", [LensConfig.LIMIT_TRACKING_ERROR]: " 5.5 ", [LensConfig.LIMIT_COMPANY]: "100" },
  {
    [LensConfig.LIMIT_DRAWDOWN]: "1E+2",
    [LensConfig.LIMIT_TRACKING_ERROR]: "0.0000001",
    [LensConfig.LIMIT_COMPANY]: "12.500",
  },
  {
    [LensConfig.LIMIT_DRAWDOWN]: "1E+2",
    [LensConfig.LIMIT_TRACKING_ERROR]: "0.5E-3",
    [LensConfig.LIMIT_COMPANY]: "00100.00",
  },
  {
    [LensConfig.PP_URL]: " http://localhost:5712 ",
    [LensConfig.PP_FILE]: " synthetic.portfolio ",
    [LensConfig.REPORTING_CURRENCY]: "EUR",
    [LensConfig.EULERPOOL_API_KEY]: KEY,
    [LensConfig.LOCAL_STORAGE_CONFIRMED]: "true",
    [LensConfig.REGISTER_LOOKUP]: "false",
    [LensConfig.REQUEST_BUDGET]: "500",
    [LensConfig.BENCHMARK]: "none",
    [LensConfig.GOLD]: "IE00B579F325",
  },
  {
    [LensConfig.CORE]: "XX0000000002, XX0000000010,",
    [LensConfig.BETS]: "Emerging markets=XX0000000028+XX0000000036; Energy = XX0000000044;",
  },
  { [LensConfig.EULERPOOL_API_KEY]: KEY, [LensConfig.CACHE_DIR]: "/var//cache/lens/" },
];

/** The text of the settings of the Java test: the part of the fingerprint and the summary. */
function checkSettings(): void {
  let text = "";
  for (const scenario of SCENARIOS) {
    const env = new Map(Object.entries(scenario));
    env.set(LensConfig.PP_TOKEN, "synthetic-pp-token");
    const settings = LensConfig.load(env, null, "/home/synthetic", false).settings!;
    assert(settings != null);
    text += `${settings.fingerprintPart()}\n${settings}\n${settings.cacheDir} ${durationText(settings.runTimeout)} ${
      settings.taxRate == null ? "Optional.empty" : "Optional[" + settings.taxRate + "]"
    }\n`;
  }
  assertEquals(text, recorded("settings.txt"));
}

Deno.test("status compat: a state that is no state is an IoError", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  assertEquals(RunState.read(directory, ACCOUNT), null);
  for (
    const broken of [
      "",
      "[]",
      "{",
      '{"version":2}',
      SEED.replace(SALT, "0g"),
      SEED.replace(SALT, "abc"),
      SEED.replace('"MIN"', '"yesterday"'),
    ]
  ) {
    Deno.writeTextFileSync(`${directory}/${STATE_FILE}`, broken);
    const error = assertThrows(() => RunState.read(directory, ACCOUNT), IoError);
    assertEquals(error.message, broken === '{"version":2}' ? "unsupported state version" : "unreadable state file");
  }
  // a directory in place of the file, and bytes that are no UTF-8
  Deno.removeSync(`${directory}/${STATE_FILE}`);
  Deno.mkdirSync(`${directory}/${STATE_FILE}`);
  assertThrows(() => RunState.read(directory, ACCOUNT), IoError);
  Deno.removeSync(`${directory}/${STATE_FILE}`);
  Deno.writeFileSync(`${directory}/${STATE_FILE}`, new Uint8Array([0xff, 0xfe]));
  assertThrows(() => RunState.read(directory, ACCOUNT), IoError);
});

Deno.test("the key revision changes with the key and is derived once per key", () => {
  const state = RunState.empty();
  const first = state.keyRevision("synthetic-key-one");
  const start = globalThis.performance.now();
  assertEquals(state.keyRevision("synthetic-key-one"), first);
  assert(globalThis.performance.now() - start < 50, "the second call reuses the derivation");
  assert(state.keyRevision("synthetic-key-two") !== first);
  assertEquals(state.keyRevision("synthetic-key-one"), first);
  assertEquals(state.keyRevision(null), 0n);
  assertEquals(RunState.empty().keyRevision("synthetic-key-one") === first, false, "another salt, another revision");
});
