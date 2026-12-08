// What the Java tests of the configuration do not reach and this port must keep: the secrets stay out of every text of
// the settings, the properties file, the paths and the forms of numbers and durations that Java accepts.
import { assert, assertEquals, assertFalse, assertThrows } from "@std/assert";
import * as LensConfig from "../../src/job/lens_config.ts";
import { durationText, parseDuration } from "../../src/job/java_duration.ts";
import { parseProperties } from "../../src/job/java_properties.ts";
import { assertDec } from "../support/decimal.ts";
import { TempFolder } from "../support/temp_folder.ts";

const TOKEN = "synthetic-pp-token";
const KEY = "synthetic-provider-key";

function load(
  entries: Record<string, string>,
  requireOutput = false,
  home = "/home/synthetic",
  file: string | null = null,
) {
  return LensConfig.load(
    new Map(Object.entries({ [LensConfig.PP_TOKEN]: TOKEN, ...entries })),
    file,
    home,
    requireOutput,
  );
}

const errors = (result: LensConfig.Result) => result.errors.map(String);

Deno.test("lens config: no text of the settings holds a secret", () => {
  const settings = load({ [LensConfig.EULERPOOL_API_KEY]: KEY }).settings!;
  assertEquals(settings.ppToken, TOKEN);
  assertEquals(settings.eulerpoolKey, KEY);
  const summary = "Settings[ppUrl=http://127.0.0.1:5712, ppFile=, key=set, localStorageConfirmed=false]";
  assertEquals(String(settings), summary);
  assertEquals(JSON.stringify(settings), JSON.stringify(summary));
  assertEquals(JSON.stringify({ settings }), JSON.stringify({ settings: summary }));
  assertEquals(Deno.inspect(settings), summary);
  for (const text of [JSON.stringify({ ...settings }), settings.fingerprintPart(), Deno.inspect({ ...settings })]) {
    assertFalse(text.includes(TOKEN) || text.includes(KEY), text);
  }
  assert(
    Object.keys(settings).every((name) => !name.toLowerCase().includes("token") && !name.toLowerCase().includes("key")),
  );
  // an unset key is said so
  assertEquals(String(load({}).settings!).includes("key=unset"), true);
});

Deno.test("lens config: the error of a setting names it and never the value", () => {
  const secret = "secret-value with spaces";
  for (
    const entries of <Record<string, string>[]> [
      { [LensConfig.PP_TOKEN]: secret },
      { [LensConfig.EULERPOOL_API_KEY]: secret },
      { [LensConfig.REQUEST_BUDGET]: secret },
      { [LensConfig.RUN_TIMEOUT]: secret },
      { [LensConfig.TAX_RATE]: secret },
      { [LensConfig.CORE]: secret },
      { [LensConfig.BETS]: secret },
    ]
  ) {
    const result = load(entries);
    assertEquals(result.settings, null);
    assertFalse(errors(result).join("\n").includes(secret), JSON.stringify(entries));
  }
  assertEquals(errors(load({ [LensConfig.PP_TOKEN]: "a b" })), [
    "LENS_PP_TOKEN: contains characters that a token cannot contain (for example spaces)",
  ]);
});

Deno.test("lens config: the messages and their order are the Java ones", () => {
  const result = load({
    [LensConfig.PP_URL]: "ftp://127.0.0.1",
    [LensConfig.LOCAL_STORAGE_CONFIRMED]: "maybe",
    [LensConfig.REGISTER_LOOKUP]: "no",
    [LensConfig.REQUEST_BUDGET]: "1.5",
    [LensConfig.RUN_TIMEOUT]: "PT0S",
    [LensConfig.REPORTING_CURRENCY]: "eur",
    [LensConfig.BENCHMARK]: "x",
    [LensConfig.GOLD]: "y",
    [LensConfig.TAX_RATE]: "200",
    [LensConfig.LIMIT_DRAWDOWN]: "0",
    [LensConfig.CORE]: "z",
    [LensConfig.BETS]: "w",
  }, true);
  assertEquals(errors(result), [
    "LENS_PP_URL: must be an http URL such as http://127.0.0.1:5712",
    "LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED: must be true or false",
    "LENS_REGISTER_LOOKUP: must be true or false",
    "LENS_REQUEST_BUDGET: must be a whole number of request units, 0 or more",
    "LENS_RUN_TIMEOUT: must be a positive ISO-8601 duration such as PT2M",
    "LENS_REPORTING_CURRENCY: must be a three-letter ISO 4217 code such as EUR",
    "LENS_BENCHMARK: must be an ISIN: 12 characters with a valid check digit, or none",
    "LENS_GOLD: must be an ISIN: 12 characters with a valid check digit, or none",
    "LENS_TAX_RATE: must be a percentage from 0 to 100 with a decimal point, such as 26.375",
    "LENS_OUTPUT_DIR: is required: the directory where index.html is written",
    "LENS_LIMIT_DRAWDOWN: must be a percentage above 0 and at most 100 with a decimal point, such as 12.5",
    "LENS_CORE: must be a comma-separated list of ISINs: an ISIN is 12 characters with a valid check digit",
    "LENS_BETS: must be name=ISIN+ISIN entries separated by semicolons, with a name, valid ISINs (an ISIN is 12 characters with a valid check digit) and every ISIN in one group only",
  ]);
  assertEquals(errors(load({}, false)).length, 0);
  assertEquals(errors(LensConfig.load(new Map(), null, "/home/synthetic", false)), [
    "LENS_PP_TOKEN: is required: create a token in Portfolio Performance (Preferences > MCP Server & REST API > Add client) and set LENS_PP_TOKEN or LENS_PP_TOKEN_FILE",
  ]);
  assertEquals(
    LensConfig.unconfirmedWarning(),
    "an Eulerpool API key is configured, but LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED is not true: no provider data is requested or used. Set LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true if your Eulerpool plan allows storing its data locally.",
  );
  assertEquals(LensConfig.CONFIRMATION_HINT, "LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true");
});

Deno.test("lens config: blank values are not set, and a value is trimmed where Java trims it", () => {
  const settings = load({
    [LensConfig.PP_URL]: "  \t ",
    [LensConfig.PP_FILE]: "\u00a0 file name \t",
    [LensConfig.REPORTING_CURRENCY]: " USD ",
    [LensConfig.REQUEST_BUDGET]: " 0 ",
    [LensConfig.RUN_TIMEOUT]: " pt1h30m ",
    [LensConfig.REGISTER_LOOKUP]: "",
    [LensConfig.TAX_RATE]: "   ",
    [LensConfig.LIMIT_COMPANY]: "",
  }).settings!;
  assertEquals(settings.ppUrl, "http://127.0.0.1:5712");
  assertEquals(settings.ppFile, "\u00a0 file name");
  assertEquals(settings.reportingCurrency, "USD");
  assertEquals(settings.requestBudget, 0);
  assertEquals(settings.runTimeout, 5400);
  assert(settings.registerLookup);
  assertEquals(settings.taxRate, null);
  assertEquals(settings.limits.company, null);
  // a token of blanks is none
  assertEquals(errors(load({ [LensConfig.PP_TOKEN]: "  " })).length, 1);
});

Deno.test("lens config: the base URL is checked and kept without a trailing slash", () => {
  assertEquals(load({ [LensConfig.PP_URL]: " http://[::1]:5712/ " }).settings!.ppUrl, "http://[::1]:5712");
  assertEquals(load({ [LensConfig.PP_URL]: "http://localhost:5712" }).settings!.ppUrl, "http://localhost:5712");
  for (
    const bad of [
      "http://127.0.0.1:5712/v1",
      "http://user@127.0.0.1:5712",
      "http://127.0.0.1:5712?x=1",
      "http://a b",
      "127.0.0.1:5712",
    ]
  ) {
    const result = load({ [LensConfig.PP_URL]: bad });
    assertEquals(result.settings, null, bad);
    assert(errors(result)[0].startsWith("LENS_PP_URL: "), bad);
  }
});

Deno.test("lens config: the cache directory is the setting, the XDG directory or the home", () => {
  assertEquals(load({}).settings!.cacheDir, "/home/synthetic/.cache/portfolio-lens");
  assertEquals(load({}, false, "/").settings!.cacheDir, "/.cache/portfolio-lens");
  assertEquals(load({}, false, "").settings!.cacheDir, ".cache/portfolio-lens");
  assertEquals(load({ XDG_CACHE_HOME: "/var//xdg/" }).settings!.cacheDir, "/var/xdg/portfolio-lens");
  assertEquals(load({ XDG_CACHE_HOME: "/" }).settings!.cacheDir, "/portfolio-lens");
  assertEquals(load({ XDG_CACHE_HOME: "relative" }).settings!.cacheDir, "relative/portfolio-lens");
  assertEquals(
    load({ [LensConfig.CACHE_DIR]: "/srv/cache/", XDG_CACHE_HOME: "/xdg" }).settings!.cacheDir,
    "/srv/cache",
  );
  assertEquals(load({ [LensConfig.OUTPUT_DIR]: "/srv//out/" }, true).settings!.outputDir, "/srv/out");
  assertEquals(load({}).settings!.outputDir, null);
  // only the settings of Lens and the XDG directory are read from the environment
  assertEquals(load({ HOME: "/elsewhere", OTHER: "x" }).settings!.cacheDir, "/home/synthetic/.cache/portfolio-lens");
});

Deno.test("lens config: a configuration file is read as properties, and a file that cannot be read is named", () => {
  using temporary = new TempFolder();
  const file = `${temporary.root}/lens.properties`;
  Deno.writeTextFileSync(
    file,
    "# comment\n! another\n\nLENS_PP_FILE : first\\\n    second\nLENS_LIMIT_COMPANY 12.5\nLENS_GOLD=none\nLENS_BENCHMARK = IE00B4L5Y983\n",
  );
  const settings = LensConfig.load(new Map([[LensConfig.PP_TOKEN, TOKEN]]), file, "/home/synthetic", false).settings!;
  assertEquals(settings.ppFile, "firstsecond");
  assertDec(settings.limits.company, "0.125");
  assertEquals(settings.gold, null);
  assertEquals(settings.benchmark, "IE00B4L5Y983");
  for (const broken of [`${temporary.root}/missing`, temporary.root]) {
    const result = LensConfig.load(new Map([[LensConfig.PP_TOKEN, TOKEN]]), broken, "/home/synthetic", false);
    assertEquals(result.settings, null);
    assertEquals(errors(result), ["--config: cannot read the configuration file"]);
  }
  // a malformed escape is a file that cannot be read
  Deno.writeTextFileSync(file, "LENS_PP_FILE=\\u12\n");
  assertEquals(errors(LensConfig.load(new Map([[LensConfig.PP_TOKEN, TOKEN]]), file, "/home/synthetic", false)), [
    "--config: cannot read the configuration file",
  ]);
});

Deno.test("lens config: a secret file is read once, its line break dropped, and a large or odd file is named", () => {
  using temporary = new TempFolder();
  const secret = (content: string | Uint8Array) => {
    const file = `${temporary.root}/secret`;
    if (typeof content === "string") Deno.writeTextFileSync(file, content);
    else Deno.writeFileSync(file, content);
    return load({ [LensConfig.PP_TOKEN]: "", [LensConfig.PP_TOKEN + LensConfig.FILE_SUFFIX]: file });
  };
  assertEquals(secret("token\r\n").settings!.ppToken, "token");
  assertEquals(secret("token").settings!.ppToken, "token");
  assertEquals(secret("token\n\n").errors.length, 1);
  // an empty file is no secret, so the token is missing
  assertEquals(errors(secret("\n")).length, 1);
  assertEquals(errors(secret("\n"))[0].startsWith("LENS_PP_TOKEN: is required"), true);
  for (const bad of ["x".repeat(8193), new Uint8Array([0xff, 0xfe, 0x41])]) {
    assertEquals(
      errors(secret(bad)),
      ["LENS_PP_TOKEN_FILE: names a file that cannot be read"].concat(
        errors(secret(bad)).slice(1),
      ),
    );
  }
  // a directory and a path with a NUL character are not files
  assertEquals(
    errors(load({ [LensConfig.PP_TOKEN]: "", [LensConfig.PP_TOKEN + LensConfig.FILE_SUFFIX]: temporary.root }))[0],
    "LENS_PP_TOKEN_FILE: names a file that cannot be read",
  );
  assertEquals(
    errors(load({ [LensConfig.PP_TOKEN]: "", [LensConfig.PP_TOKEN + LensConfig.FILE_SUFFIX]: "a\0b" }))[0],
    "LENS_PP_TOKEN_FILE: names a file that cannot be read",
  );
});

Deno.test("lens config: the request budget is a long of zero or more", () => {
  assertEquals(load({ [LensConfig.REQUEST_BUDGET]: "+7" }).settings!.requestBudget, 7);
  assertEquals(
    load({ [LensConfig.REQUEST_BUDGET]: "9223372036854775807" }).settings!.requestBudget,
    9223372036854775807,
  );
  for (const bad of ["9223372036854775808", "", "1e3", "0x10", "-0 1", "--1"]) {
    if (bad === "") continue;
    assertEquals(load({ [LensConfig.REQUEST_BUDGET]: bad }).settings, null, bad);
  }
  assertEquals(load({ [LensConfig.REQUEST_BUDGET]: "-0" }).settings!.requestBudget, 0);
});

Deno.test("lens config: percentages are read as BigDecimal reads them and kept with their scale in the fingerprint", () => {
  const part = (entries: Record<string, string>) => load(entries).settings!.fingerprintPart().split("|")[9];
  assertEquals(
    part({ [LensConfig.LIMIT_DRAWDOWN]: "100" }),
    "Limits[drawdown=Optional[1.00], trackingError=Optional.empty, company=Optional.empty]",
  );
  assertEquals(
    part({ [LensConfig.LIMIT_DRAWDOWN]: "1E+2" }),
    "Limits[drawdown=Optional[1], trackingError=Optional.empty, company=Optional.empty]",
  );
  assertEquals(
    part({ [LensConfig.LIMIT_DRAWDOWN]: "1E+1" }),
    "Limits[drawdown=Optional[0.1], trackingError=Optional.empty, company=Optional.empty]",
  );
  assertEquals(
    part({ [LensConfig.LIMIT_TRACKING_ERROR]: "0.0000001" }),
    "Limits[drawdown=Optional.empty, trackingError=Optional[1E-9], company=Optional.empty]",
  );
  assertEquals(
    part({ [LensConfig.LIMIT_COMPANY]: "5." }),
    "Limits[drawdown=Optional.empty, trackingError=Optional.empty, company=Optional[0.05]]",
  );
  assertEquals(
    part({ [LensConfig.LIMIT_COMPANY]: ".5" }),
    "Limits[drawdown=Optional.empty, trackingError=Optional.empty, company=Optional[0.005]]",
  );
  assertEquals(
    part({ [LensConfig.LIMIT_COMPANY]: "+0.5e0" }),
    "Limits[drawdown=Optional.empty, trackingError=Optional.empty, company=Optional[0.005]]",
  );
  for (const bad of [".", "e5", "1e", "1e99999999999", "1e-99999999999", "0x1", "1_0", "١٢"]) {
    assertEquals(load({ [LensConfig.LIMIT_COMPANY]: bad }).settings, null, bad);
  }
  assertDec(load({ [LensConfig.TAX_RATE]: "0" }).settings!.taxRate, 0);
  assertDec(load({ [LensConfig.TAX_RATE]: "-0.0" }).settings!.taxRate, 0);
  assertDec(load({ [LensConfig.TAX_RATE]: "1E+2" }).settings!.taxRate, 1);
  assertDec(load({ [LensConfig.TAX_RATE]: "100.000" }).settings!.taxRate, 1);
  assertEquals(load({ [LensConfig.TAX_RATE]: "100.0001" }).settings, null);
});

Deno.test("lens config: the groups of bets are merged by name and the core may repeat itself", () => {
  const bets = load({
    [LensConfig.CORE]: "XX0000000002,XX0000000002",
    [LensConfig.BETS]: "One=XX0000000010+XX0000000010; One=XX0000000028;  ;Two=XX0000000036",
  }).settings!.bets;
  assertEquals(bets.core, new Set(["XX0000000002"]));
  assertEquals([...bets.groups.keys()], ["One", "Two"]);
  assertEquals(bets.groups.get("One"), new Set(["XX0000000010", "XX0000000028"]));
  // the same ISIN in two entries of one name is two groups of one ISIN
  assertEquals(load({ [LensConfig.BETS]: "One=XX0000000010;One=XX0000000010" }).settings, null);
});

Deno.test("java duration: the forms of Duration.parse and Duration.toString", () => {
  const forms: [string, number | null][] = [
    ["PT2M", 120],
    ["pt2m", 120],
    ["P1DT1H", 90000],
    ["P1D", 86400],
    ["-PT1S", -1],
    ["+PT1.5S", 1.5],
    ["PT0,25S", 0.25],
    ["PT-0.5S", -0.5],
    ["PT1H-30M", 1800],
    ["PT5.S", 5],
    ["PT0S", 0],
    ["P", null],
    ["PT", null],
    ["P1H", null],
    ["PT1", null],
    ["PT1.1234567891S", null],
    ["2 minutes", null],
    ["PT9223372036854775808S", null],
    ["P106751991167301D", null],
    ["PT2562047788015216H", null],
    ["PT9223372036854775807S", 9223372036854775807],
    ["PT2562047788015215H1000000M", null],
    ["-PT-9223372036854775808S", null],
  ];
  for (const [text, seconds] of forms) assertEquals(parseDuration(text), seconds, text);
  assertEquals(durationText(0), "PT0S");
  assertEquals(durationText(120), "PT2M");
  assertEquals(durationText(86400), "PT24H");
  assertEquals(durationText(5400), "PT1H30M");
  assertEquals(durationText(3601), "PT1H1S");
  assertEquals(durationText(0.5), "PT0.5S");
  assertEquals(durationText(61.25), "PT1M1.25S");
  assertEquals(durationText(1), "PT1S");
  assertEquals(durationText(3600.000001), "PT1H0.000001S");
  assertThrows(() => durationText(-1), RangeError);
});

Deno.test("java properties: lines, separators, comments, continuations and escapes", () => {
  const read = (text: string) => [...parseProperties(text)];
  assertEquals(read("a=1\nb:2\nc 3\nd\t=\t4\r\ne=5\rf = 6"), [["a", "1"], ["b", "2"], ["c", "3"], ["d", "4"], [
    "e",
    "5",
  ], ["f", "6"]]);
  assertEquals(read("# c\n! c\n   # indented\n\n  \nk=v"), [["k", "v"]]);
  assertEquals(read("k=a\\\n   b\\\n  c"), [["k", "abc"]]);
  assertEquals(read("k=a\\\\\nl=b"), [["k", "a\\"], ["l", "b"]]);
  assertEquals(read("k=a\\"), [["k", "a"]]);
  assertEquals(read("k=a\\\n\nl=b"), [["k", "a"], ["l", "b"]]);
  assertEquals(read("k=a\\\n# not a comment"), [["k", "a# not a comment"]]);
  assertEquals(read("a\\ b=c\\=d\\:e\nf\\tg=\\u0041\\n\\x\\r\\f"), [["a b", "c=d:e"], ["f\tg", "A\nx\r\f"]]);
  assertEquals(read("k=\nl"), [["k", ""], ["l", ""]]);
  assertEquals(read("k=1\nk=2"), [["k", "2"]]);
  assertEquals(read("= v"), [["", "v"]]);
  assertEquals(read("k = = v"), [["k", "= v"]]);
  assertEquals(read("\\"), []);
  assertEquals(read(""), []);
  for (const bad of ["k=\\u12", "k=\\u12G4", "k=\\u"]) {
    try {
      parseProperties(bad);
      throw new Error("no error for " + bad);
    } catch (e) {
      assert(e instanceof RangeError, bad);
    }
  }
});
