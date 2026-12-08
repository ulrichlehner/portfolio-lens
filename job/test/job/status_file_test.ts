// The status file as the run uses it: a broken file is replaced, members that a run does not set stay, and the writer
// of the JSON is Gson's pretty printer with its escapes.
import { assertEquals, assertThrows } from "@std/assert";
import { Num } from "../../src/provider/provider_json.ts";
import { asBoolean, asLong, type Out, prettyPrint, quote, toOut } from "../../src/job/gson.ts";
import { hashMapOrder } from "../../src/core/java_hash_map.ts";
import { FILE, periodId, signalsSummary, StatusFile } from "../../src/job/status_file.ts";
import { SIGNAL_KINDS } from "../../src/core/signal_kind.ts";
import { TempFolder } from "../support/temp_folder.ts";

const AT = "2026-07-20T08:00:00Z";

Deno.test("status file: a missing or broken file is replaced, a file of members is kept", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const file = `${directory}/${FILE}`;
  const text = () => Deno.readTextFileSync(file);
  assertEquals(StatusFile.read(directory).get("result"), null);
  for (const broken of ["", "not json", "[]", "7", "{"]) {
    Deno.writeTextFileSync(file, broken);
    assertEquals(StatusFile.read(directory).get("result"), null, broken);
  }
  Deno.writeFileSync(file, new Uint8Array([0x7b, 0xff, 0x7d]));
  assertEquals(StatusFile.read(directory).get("result"), null);
  // members of other releases stay where they are, a number keeps its text, a null member is not written back
  Deno.writeTextFileSync(file, '{"other":1.50,"list":[1,"a",null,{"x":true}],"gone":null,"result":"written"}');
  const status = StatusFile.read(directory);
  assertEquals(status.get("other"), "1.50");
  assertThrows(() => status.get("gone"), TypeError);
  assertThrows(() => status.get("list"), TypeError);
  status.checked(AT, "NO_KEY");
  status.write(directory);
  assertEquals(
    text(),
    `{\n  "other": 1.50,\n  "list": [\n    1,\n    "a",\n    null,\n    {\n      "x": true\n    }\n  ],\n  "result": "skipped",\n  "lastCheckedAt": "${AT}",\n  "providerData": "no-key"\n}`,
  );
  // the warning of a key without confirmation goes away with the confirmation
  status.checked(AT, "UNCONFIRMED");
  assertEquals(status.get("warning")!.startsWith("an Eulerpool API key is configured"), true);
  status.checked(AT, "ENABLED");
  assertEquals(status.get("warning"), null);
  assertEquals(status.get("providerData"), "enabled");
  // a failure keeps the earlier success; the next success removes the error
  status.written(AT, AT, "ENABLED", 2, AT);
  status.failed(AT, "boom", "ENABLED");
  assertEquals([status.get("result"), status.get("error"), status.get("lastFailureAt"), status.get("nextAttemptAt")], [
    "failed",
    "boom",
    AT,
    AT,
  ]);
  status.written(AT, AT, "ENABLED", 0, null);
  assertEquals([status.get("result"), status.get("error"), status.get("nextAttemptAt"), status.get("pendingLookups")], [
    "written",
    null,
    null,
    "0",
  ]);
  status.failed(AT, "boom", "ENABLED");
  status.checked(AT, "ENABLED");
  assertEquals(status.get("error"), null);
  status.benchmark("OK", null, null);
  status.write(directory);
  assertEquals(JSON.parse(text()).benchmark, { state: "ok" });
});

Deno.test("status file: the reasons and the identifiers of the periods are the Java ones", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const status = StatusFile.read(directory);
  const reasons: [Parameters<StatusFile["benchmark"]>[0], string | undefined][] = [
    ["NOT_CONFIGURED", undefined],
    ["NO_KEY", "no provider key"],
    ["NOT_CONFIRMED", "local storage not confirmed"],
    ["UNKNOWN_CURRENCY", "unknown currency"],
    ["UNAVAILABLE", "prices unavailable"],
    ["STALE", "prices not current, cached prices used"],
    ["OK", undefined],
  ];
  for (const [state, reason] of reasons) {
    status.benchmark(state, null, null);
    status.write(directory);
    const written = JSON.parse(Deno.readTextFileSync(`${directory}/${FILE}`)).benchmark;
    assertEquals(written, {
      state: state.toLowerCase().replaceAll("_", "-"),
      ...(reason === undefined ? {} : { reason }),
    });
  }
  assertEquals(
    ["YEAR_TO_DATE", "ONE_YEAR", "TWO_YEARS", "THREE_YEARS", "FIVE_YEARS", "TEN_YEARS", "SINCE_FIRST_TRADE"].map((
      kind,
    ) => periodId(kind as Parameters<typeof periodId>[0])),
    ["ytd", "1y", "2y", "3y", "5y", "10y", "max"],
  );
  status.performance({ state: "NO_TRADES", failure: null, periods: [], tradeWarnings: 0 });
  status.write(directory);
  assertEquals(JSON.parse(Deno.readTextFileSync(`${directory}/${FILE}`)).performance, {
    state: "no-trades",
    periods: [],
    tradeWarnings: 0,
  });
});

Deno.test("status file: the log line of the signals counts the kinds not evaluated", () => {
  const kinds = SIGNAL_KINDS.map((kind, index) => ({
    kind,
    reason: index < 3 ? null : "NO_TRADES" as const,
    signals: [],
  }));
  assertEquals(
    signalsSummary({ kinds, leftOut: new Map() }),
    "signals: behind-benchmark 0 behind-portfolio 0 return-for-risk 0 fund-duplication 0 held-via-funds 0 small-position 0 lot-at-loss 0 costs-vs-result 0, 5 kinds not evaluated",
  );
});

Deno.test("gson: the writer escapes like Gson, pretty prints like Gson and leaves null members out", () => {
  assertEquals(quote("a<b>&='\"\\\n\t\u0001 é"), '"a<b>&=\'\\"\\\\\\n\\t\\u0001\\u2028é"');
  assertEquals(quote("a<b>&='", true), '"a\\u003cb\\u003e\\u0026\\u003d\\u0027"');
  assertEquals(prettyPrint(new Map()), "{}");
  assertEquals(prettyPrint([]), "[]");
  assertEquals(prettyPrint(new Map<string, never>([["a", null as never]])), "{}");
  assertEquals(prettyPrint([null]), "[\n  null\n]");
  assertEquals(
    prettyPrint(
      new Map<string, Out>([["n", -4686426052016059306n], ["t", true], ["s", "<"], ["num", new Num("1.0E5")]]),
    ),
    `{
  "n": -4686426052016059306,
  "t": true,
  "s": "\\u003c",
  "num": 1.0E5
}`,
  );
  assertEquals(prettyPrint(9007199254740993n), "9007199254740993");
  assertThrows(() => prettyPrint(1.5), RangeError);
  assertEquals(
    prettyPrint(toOut({ a: [1, { b: "x" }] } as never)),
    '{\n  "a": [\n    1,\n    {\n      "b": "x"\n    }\n  ]\n}',
  );
});

Deno.test("gson: a long and a boolean are read as Gson reads them", () => {
  assertEquals(asLong(new Num("-4686426052016059306")), -4686426052016059306n);
  assertEquals(asLong(new Num("7")), 7n);
  assertEquals(asLong(new Num("1E3")), 1000n);
  assertEquals(asLong(new Num("1.9")), 1n);
  assertEquals(asLong(new Num("9223372036854775808")), -9223372036854775808n);
  assertEquals(asLong("42"), 42n);
  assertThrows(() => asLong("4.5"), TypeError);
  assertThrows(() => asLong(true), TypeError);
  assertThrows(() => asLong(undefined), TypeError);
  assertEquals([asBoolean(true), asBoolean("TRUE"), asBoolean("yes"), asBoolean(new Num("1"))], [
    true,
    true,
    false,
    false,
  ]);
  assertThrows(() => asBoolean(undefined), TypeError);
});

Deno.test("java hash map: the order of the entries is that of the table", () => {
  // the hash of "a".."e" are consecutive, so they stay in order; a longer text lands in its own bucket
  assertEquals(hashMapOrder(["e", "d", "c", "b", "a"]), ["a", "b", "c", "d", "e"]);
  assertEquals(hashMapOrder([]), []);
});
