// Port of LensConfigTest: configuration sources, secrets and validation (lens-job and composition-provider-settings
// specs). The environment is a map, as in Java; a temporary folder stands for the home and the folder of the files.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { BetSettings } from "../../src/core/bet_settings.ts";
import { NO_LIMITS } from "../../src/core/risk_budget.ts";
import * as LensConfig from "../../src/job/lens_config.ts";
import { assertDec } from "../support/decimal.ts";
import { TempFolder } from "../support/temp_folder.ts";

const TOKEN = "synthetic-pp-token";
const KEY = "synthetic-provider-key";
const FUND_A = "XX0000000002";
const FUND_B = "XX0000000010";
const FUND_C = "XX0000000028";

/** What a test needs: its folder, the minimal environment and loading. */
class Fixture {
  readonly temporary = new TempFolder();
  readonly temp = this.temporary.root;

  minimal(): Map<string, string> {
    return new Map([[LensConfig.PP_TOKEN, TOKEN], [LensConfig.OUTPUT_DIR, `${this.temp}/out`]]);
  }

  load(env: ReadonlyMap<string, string>): LensConfig.Result {
    return LensConfig.load(env, null, this.temp, true);
  }

  [Symbol.dispose](): void {
    this.temporary[Symbol.dispose]();
  }
}

/** `result.errors().toString()`. */
const errors = (result: LensConfig.Result) => `[${result.errors.join(", ")}]`;

Deno.test("LensConfigTest.testDefaults", () => {
  using f = new Fixture();
  const settings = f.load(f.minimal()).settings!;
  assertEquals(settings.ppUrl, "http://127.0.0.1:5712");
  assertEquals(settings.ppToken, TOKEN);
  assertFalse(settings.localStorageConfirmed);
  assert(settings.registerLookup);
  assertEquals(settings.requestBudget, 20000);
  // two minutes, in seconds
  assertEquals(settings.runTimeout, 120);
  assertEquals(settings.cacheDir, `${f.temp}/.cache/portfolio-lens`);
});

Deno.test("LensConfigTest.testMissingTokenAndOutputAreNamed", () => {
  using f = new Fixture();
  const result = f.load(new Map());
  assertEquals(result.settings, null);
  assert(errors(result).includes(LensConfig.PP_TOKEN), errors(result));
  assert(errors(result).includes(LensConfig.OUTPUT_DIR), errors(result));
  // check does not need the output directory
  const check = LensConfig.load(new Map([[LensConfig.PP_TOKEN, TOKEN]]), null, f.temp, false);
  assert(check.settings != null, errors(check));
});

Deno.test("LensConfigTest.testSecretFromFileWithoutTrailingLineBreak", () => {
  using f = new Fixture();
  const file = `${f.temp}/token`;
  Deno.writeTextFileSync(file, TOKEN + "\n");
  const env = f.minimal();
  env.delete(LensConfig.PP_TOKEN);
  env.set(LensConfig.PP_TOKEN + LensConfig.FILE_SUFFIX, file);
  assertEquals(f.load(env).settings!.ppToken, TOKEN);
});

Deno.test("LensConfigTest.testSecretBothDirectAndFileIsAnError", () => {
  using f = new Fixture();
  const file = `${f.temp}/token`;
  Deno.writeTextFileSync(file, TOKEN);
  const env = f.minimal();
  env.set(LensConfig.PP_TOKEN + LensConfig.FILE_SUFFIX, file);
  const result = f.load(env);
  assertEquals(result.settings, null);
  assert(errors(result).includes(LensConfig.PP_TOKEN + LensConfig.FILE_SUFFIX), errors(result));
  assertFalse(errors(result).includes(TOKEN));
});

Deno.test("LensConfigTest.testUnreadableSecretFileIsNamed", () => {
  using f = new Fixture();
  const env = f.minimal();
  env.set(LensConfig.EULERPOOL_API_KEY + LensConfig.FILE_SUFFIX, `${f.temp}/missing`);
  const result = f.load(env);
  assert(errors(result).includes(LensConfig.EULERPOOL_API_KEY + LensConfig.FILE_SUFFIX), errors(result));
});

Deno.test("LensConfigTest.testInvalidKeyNamesSettingButNotTheKey", () => {
  using f = new Fixture();
  const env = f.minimal();
  env.set(LensConfig.EULERPOOL_API_KEY, "synthetic key\nwith-break");
  const result = f.load(env);
  assertEquals(result.settings, null);
  assert(errors(result).includes(LensConfig.EULERPOOL_API_KEY), errors(result));
  assertFalse(errors(result).includes("synthetic key"), errors(result));
});

Deno.test("LensConfigTest.testEnvironmentWinsOverPropertiesFile", () => {
  using f = new Fixture();
  const file = `${f.temp}/lens.properties`;
  Deno.writeTextFileSync(file, `${LensConfig.PP_FILE}=from-file\n${LensConfig.REQUEST_BUDGET}=500\n`);
  const env = f.minimal();
  env.set(LensConfig.PP_FILE, "from-env");
  const settings = LensConfig.load(env, file, f.temp, true).settings!;
  assertEquals(settings.ppFile, "from-env");
  assertEquals(settings.requestBudget, 500);
});

Deno.test("LensConfigTest.testNonLoopbackUrlIsAConfigurationError", () => {
  using f = new Fixture();
  const env = f.minimal();
  env.set(LensConfig.PP_URL, "http://pp.example.com:5712");
  assert(errors(f.load(env)).includes(LensConfig.PP_URL));
});

Deno.test("LensConfigTest.testConfirmationAcceptsOnlyTrueAndFalse", () => {
  using f = new Fixture();
  for (const value of ["yes", "TRUE ", "1", "True"]) {
    const env = f.minimal();
    env.set(LensConfig.LOCAL_STORAGE_CONFIRMED, value);
    const result = f.load(env);
    assertEquals(result.settings, null, value);
    assert(errors(result).includes(LensConfig.LOCAL_STORAGE_CONFIRMED + ": must be true or false"), errors(result));
  }
  const env = f.minimal();
  env.set(LensConfig.LOCAL_STORAGE_CONFIRMED, "true");
  assert(f.load(env).settings!.localStorageConfirmed);
});

Deno.test("LensConfigTest.testUnconfirmedKeyState", () => {
  using f = new Fixture();
  const env = f.minimal();
  env.set(LensConfig.EULERPOOL_API_KEY, KEY);
  let settings = f.load(env).settings!;
  assert(settings.unconfirmedKey());
  assertFalse(settings.providerEnabled());
  assertFalse(settings.toString().includes(KEY));
  env.set(LensConfig.LOCAL_STORAGE_CONFIRMED, "true");
  settings = f.load(env).settings!;
  assertFalse(settings.unconfirmedKey());
  assert(settings.providerEnabled());
});

Deno.test("LensConfigTest.testInvalidNumbersAndDurations", () => {
  using f = new Fixture();
  const env = f.minimal();
  env.set(LensConfig.REQUEST_BUDGET, "-5");
  env.set(LensConfig.RUN_TIMEOUT, "two minutes");
  env.set(LensConfig.REPORTING_CURRENCY, "euro");
  const text = errors(f.load(env));
  assert(text.includes(LensConfig.REQUEST_BUDGET), text);
  assert(text.includes(LensConfig.RUN_TIMEOUT), text);
  assert(text.includes(LensConfig.REPORTING_CURRENCY), text);
});

Deno.test("LensConfigTest.testBenchmarkUnsetValidAndMalformed", () => {
  using f = new Fixture();
  // without the setting the default applies
  const unset = f.load(f.minimal()).settings!;
  assertEquals(unset.benchmark, LensConfig.DEFAULT_BENCHMARK);
  assert(unset.defaultBenchmark());

  // "none" in any letter case turns the benchmark off
  for (const off of ["none", " NONE ", "None"]) {
    const env = f.minimal();
    env.set(LensConfig.BENCHMARK, off);
    const settings = f.load(env).settings!;
    assertEquals(settings.benchmark, null, off);
    assertFalse(settings.defaultBenchmark());
  }

  const env = f.minimal();
  env.set(LensConfig.BENCHMARK, " IE00BK5BQT80 ");
  const settings = f.load(env).settings!;
  assertEquals(settings.benchmark, "IE00BK5BQT80");
  env.set(LensConfig.BENCHMARK, "IE00B4L5Y983");
  assertFalse(f.load(env).settings!.defaultBenchmark());

  env.set(LensConfig.BENCHMARK, "ACWI");
  const malformed = f.load(env);
  assertEquals(malformed.settings, null);
  assert(errors(malformed).includes(LensConfig.BENCHMARK), errors(malformed));

  env.set(LensConfig.BENCHMARK, "IE00BK5BQT8" + "1");
  assert(errors(f.load(env)).includes(LensConfig.BENCHMARK));
});

Deno.test("LensConfigTest.testBenchmarkChangesTheFingerprintPart", () => {
  using f = new Fixture();
  const env = f.minimal();
  env.set(LensConfig.BENCHMARK, LensConfig.NO_BENCHMARK);
  const without = f.load(env).settings!.fingerprintPart();
  env.set(LensConfig.BENCHMARK, "IE00BK5BQT80");
  const withIt = f.load(env).settings!.fingerprintPart();
  env.set(LensConfig.BENCHMARK, "IE00B4L5Y983");
  const other = f.load(env).settings!.fingerprintPart();
  assertFalse(without === withIt);
  assertFalse(withIt === other);
});

Deno.test("LensConfigTest.testTaxRateSetting", () => {
  using f = new Fixture();
  // spec "Tax rate setting": a percentage with a decimal point; absent means inferred
  assertEquals(f.load(f.minimal()).settings!.taxRate, null);
  const env = new Map(f.minimal());
  env.set(LensConfig.TAX_RATE, "26.375");
  assertDec(f.load(env).settings!.taxRate, "0.26375");
  for (const bad of ["26,4", "-1", "101", "abc"]) {
    env.set(LensConfig.TAX_RATE, bad);
    const result = f.load(env);
    assertEquals(result.settings, null, bad);
    assert(errors(result).includes(LensConfig.TAX_RATE), errors(result));
  }
});

Deno.test("LensConfigTest.testRiskLimits", () => {
  using f = new Fixture();
  // change risk-budget: optional percentages above 0 and at most 100, no defaults
  assertEquals(f.load(f.minimal()).settings!.limits, NO_LIMITS);
  const env = new Map(f.minimal());
  env.set(LensConfig.LIMIT_DRAWDOWN, "25");
  env.set(LensConfig.LIMIT_TRACKING_ERROR, " 5.5 ");
  env.set(LensConfig.LIMIT_COMPANY, "100");
  const limits = f.load(env).settings!.limits;
  assertDec(limits.drawdown, "0.25");
  assertDec(limits.trackingError, "0.055");
  assertDec(limits.company, 1);
  // spec "Invalid limit" and "Limit with a comma"
  for (const setting of [LensConfig.LIMIT_DRAWDOWN, LensConfig.LIMIT_TRACKING_ERROR, LensConfig.LIMIT_COMPANY]) {
    for (const bad of ["0", "7,5", "-1", "100.1", "abc"]) {
      const wrong = new Map(env);
      wrong.set(setting, bad);
      const result = f.load(wrong);
      assertEquals(result.settings, null, `${setting} ${bad}`);
      assert(errors(result).includes(setting), errors(result));
    }
  }
});

Deno.test("LensConfigTest.testGoldUnsetValidAndMalformed", () => {
  using f = new Fixture();
  // change lead-chart-and-gold, D2: Xetra-Gold by default, "none" turns it off, an ISIN replaces it
  assertEquals(f.load(f.minimal()).settings!.gold, LensConfig.DEFAULT_GOLD);
  const env = f.minimal();
  env.set(LensConfig.GOLD, " None ");
  assertEquals(f.load(env).settings!.gold, null);
  env.set(LensConfig.GOLD, "IE00B579F325");
  assertEquals(f.load(env).settings!.gold, "IE00B579F325");
  env.set(LensConfig.GOLD, "GOLD");
  const malformed = f.load(env);
  assertEquals(malformed.settings, null);
  assert(errors(malformed).includes(LensConfig.GOLD), errors(malformed));
});

Deno.test("LensConfigTest.testCoreAndBetsUnsetByDefault", () => {
  using f = new Fixture();
  // change add-bet-scoreboard: both settings are optional
  assertEquals(f.load(f.minimal()).settings!.bets, BetSettings.NONE);
});

Deno.test("LensConfigTest.testCoreNamed", () => {
  using f = new Fixture();
  // spec "Core setting": a comma-separated list of ISINs, blanks around them and empty entries are ignored
  const env = f.minimal();
  env.set(LensConfig.CORE, ` ${FUND_A} , ${FUND_B},`);
  const core = f.load(env).settings!.bets.core!;
  assertEquals(core, new Set([FUND_A, FUND_B]));
});

Deno.test("LensConfigTest.testMalformedCoreNamesTheSetting", () => {
  using f = new Fixture();
  // spec "Malformed value"
  for (const bad of ["WORLD", `${FUND_A},WORLD`, `${FUND_A};${FUND_B}`, "XX0000000003", ","]) {
    const env = f.minimal();
    env.set(LensConfig.CORE, bad);
    const result = f.load(env);
    assertEquals(result.settings, null, bad);
    assert(errors(result).includes(LensConfig.CORE), errors(result));
    assertFalse(errors(result).includes("WORLD"), "no value in the message");
  }
});

Deno.test("LensConfigTest.testBetGroups", () => {
  using f = new Fixture();
  // spec "Bet groups": name=ISIN+ISIN entries separated by semicolons
  const env = f.minimal();
  env.set(LensConfig.BETS, `Emerging markets=${FUND_A}+${FUND_B}; Energy = ${FUND_C};`);
  const bets = f.load(env).settings!.bets;
  assertEquals([...bets.groups.keys()], ["Emerging markets", "Energy"]);
  assertEquals(bets.groups.get("Emerging markets"), new Set([FUND_A, FUND_B]));
  assertEquals(bets.groupOf(FUND_C), "Energy");
  assertEquals(bets.groupOf("XX0000000036"), null);
  assertEquals(bets.core, null);
});

Deno.test("LensConfigTest.testInvalidBetGroupsNameTheSetting", () => {
  using f = new Fixture();
  // spec "Instrument in two groups", an empty name and a malformed ISIN
  for (
    const bad of [`One=${FUND_A};Two=${FUND_A}+${FUND_B}`, `=${FUND_A}`, "One=WORLD", `One=${FUND_A}+`, "One", "One="]
  ) {
    const env = f.minimal();
    env.set(LensConfig.BETS, bad);
    const result = f.load(env);
    assertEquals(result.settings, null, bad);
    assert(errors(result).includes(LensConfig.BETS), errors(result));
  }
});

Deno.test("LensConfigTest.testGroupedInstrumentCannotBeNamedAsCore", () => {
  using f = new Fixture();
  // spec "Bet groups": an instrument in a group and in LENS_CORE is a configuration error
  const env = f.minimal();
  env.set(LensConfig.CORE, FUND_A);
  env.set(LensConfig.BETS, `One=${FUND_A}+${FUND_B}`);
  const result = f.load(env);
  assertEquals(result.settings, null);
  assert(errors(result).includes(LensConfig.BETS), errors(result));
  env.set(LensConfig.BETS, `One=${FUND_B}`);
  assert(f.load(env).settings != null);
});

Deno.test("LensConfigTest.testCoreAndBetsChangeTheFingerprintPart", () => {
  using f = new Fixture();
  const plain = f.load(f.minimal()).settings!.fingerprintPart();
  const env = f.minimal();
  env.set(LensConfig.CORE, FUND_A);
  const named = f.load(env).settings!.fingerprintPart();
  env.set(LensConfig.BETS, `One=${FUND_B}`);
  const grouped = f.load(env).settings!.fingerprintPart();
  assertFalse(plain === named || named === grouped);
});
