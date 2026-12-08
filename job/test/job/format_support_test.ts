// Tests of the helpers that make the cache files the Java files: the data streams, Gson's text, BigDecimal's text, the
// order of a HashMap and the atomic replacement of a file.
import { assert, assertEquals, assertThrows } from "@std/assert";
import { DataIn, DataOut } from "../../src/core/data_stream.ts";
import { bigDecimalString, Dec } from "../../src/core/decimal.ts";
import { IoError } from "../../src/http/io_error.ts";
import { write } from "../../src/job/atomic_files.ts";
import { FundCostCache } from "../../src/job/fund_cost_cache.ts";
import {
  asArray,
  asBigDecimal,
  asDate,
  asInt,
  asObject,
  asString,
  get,
  parseObject,
  quote,
} from "../../src/job/gson.ts";
import { hashMapOrder } from "../../src/core/java_hash_map.ts";
import { Num } from "../../src/provider/provider_json.ts";
import { exists, TempFolder } from "../support/temp_folder.ts";

Deno.test("data streams: integers, booleans and text as java.io writes them", () => {
  const out = new DataOut();
  out.int(-2);
  out.boolean(true);
  out.utf("a\u0000é€\u{1F600}");
  const bytes = out.bytes();
  // the NUL as two bytes, the euro sign as three, the emoji as two surrogates of three bytes each
  assertEquals(
    Array.from(bytes.slice(5), (b) => b.toString(16).padStart(2, "0")).join(""),
    "000e" + "61" + "c080" + "c3a9" + "e282ac" + "eda0bd" + "edb880",
  );
  const input = new DataIn(bytes);
  assertEquals(input.int(), -2);
  assertEquals(input.boolean(), true);
  assertEquals(input.utf(), "a\u0000é€\u{1F600}");
  assertEquals(input.available(), 0);
  assertThrows(() => input.int(), IoError);
  assertThrows(() => input.boolean(), IoError);
  assertThrows(() => input.utf(), IoError);
});

Deno.test("data streams: text that is cut or not well formed is refused", () => {
  const refuse = (...bytes: number[]) =>
    assertThrows(() => new DataIn(Uint8Array.of(0, bytes.length, ...bytes)).utf(), IoError);
  refuse(0xc3);
  refuse(0xc3, 0x28);
  refuse(0xe2, 0x82);
  refuse(0xe2, 0x28, 0xac);
  refuse(0xe2, 0x82, 0x28);
  refuse(0x80);
  refuse(0xf0);
  assertThrows(() => new DataIn(Uint8Array.of(0, 5, 65)).utf(), IoError);
  assertThrows(() => new DataOut().utf("x".repeat(65536)), IoError);
  assertEquals(new DataIn(new DataOut().bytes()).available(), 0);
});

Deno.test("Gson text: what is escaped, and what is not", () => {
  assertEquals(quote("a\"b\\c\n\t\r\b\f\u0001<>&='é  "), '"a\\"b\\\\c\\n\\t\\r\\b\\f\\u0001<>&=\'é\\u2028\\u2029"');
});

Deno.test("Gson text: strict reading with Gson's conversions", () => {
  const root = parseObject(
    '{"n":1.0,"s":"x","t":"true","b":true,"d":"2026-05-20","a":[1],"o":{},"z":null,"big":0.048,"text":"7"}',
  );
  assertEquals(asInt(get(root, "n")), 1);
  assertEquals(asInt(get(root, "text")), 7);
  assertThrows(() => asInt(get(root, "s")), TypeError);
  assertThrows(() => asInt(get(root, "b")), TypeError);
  assertEquals(asString(get(root, "n")), "1.0");
  assertEquals(asString(get(root, "b")), "true");
  assertThrows(() => asString(get(root, "o")), TypeError);
  assertThrows(() => asString(get(root, "z")), TypeError);
  assertThrows(() => asString(get(root, "missing")), TypeError);
  assertEquals(asBigDecimal(get(root, "big")).toString(), "0.048");
  assertEquals(asBigDecimal(new Num("1E2")).toString(), "100");
  assertEquals(asBigDecimal("7").toString(), "7");
  assertThrows(() => asBigDecimal(get(root, "s")), TypeError);
  assertThrows(() => asBigDecimal(get(root, "b")), TypeError);
  assertEquals(asDate(get(root, "d")), "2026-05-20");
  assertThrows(() => asDate(get(root, "s")), TypeError);
  assertEquals(asArray(get(root, "a")).length, 1);
  assertThrows(() => asArray(get(root, "o")), TypeError);
  assertEquals(asObject(get(root, "o")), {});
  assertThrows(() => asObject(get(root, "a")), TypeError);
  assertThrows(() => parseObject("[]"), TypeError);
  assertThrows(() => parseObject("{} x"), SyntaxError);
  assertEquals(get(root, "toString"), undefined);
});

Deno.test("BigDecimal text: plain digits, and the scientific form below the exponent -6", () => {
  const text = (value: string) => bigDecimalString(new Dec(value));
  assertEquals(
    ["0", "100", "0.0022", "-12.5", "0.000001", "0.0000001", "0.00000015", "-0.0000001", "1234567.891"].map(text),
    ["0", "100", "0.0022", "-12.5", "0.000001", "1E-7", "1.5E-7", "-1E-7", "1234567.891"],
  );
});

Deno.test("HashMap order: buckets of 16, doubling above three quarters, the order of the puts within a bucket", () => {
  // String.hashCode of one character is its code, so the keys go to the buckets of their codes
  assertEquals(hashMapOrder(["c", "a", "b"]), ["a", "b", "c"]);
  // 'a' and 'q' share the bucket 1 of 16 (97 and 113): the earlier put comes first
  assertEquals(hashMapOrder(["q", "a"]), ["q", "a"]);
  assertEquals(hashMapOrder(["a", "q"]), ["a", "q"]);
  // 13 entries need 32 buckets: 'a' (97) and 'q' (113) are no longer together
  const keys = ["q", ..."abcdefghijkl"];
  assertEquals(hashMapOrder(keys).indexOf("a") < hashMapOrder(keys).indexOf("q"), true);
});

Deno.test("atomic files: the directory is made, the file replaced, no temporary file stays", () => {
  using temporary = new TempFolder();
  const target = `${temporary.root}/nested/deeper/file.json`;
  write(target, new TextEncoder().encode("one"));
  write(target, new TextEncoder().encode("two"));
  assertEquals(Deno.readTextFileSync(target), "two");
  assertEquals([...Deno.readDirSync(`${temporary.root}/nested/deeper`)].map((entry) => entry.name), ["file.json"]);
  if (Deno.build.os !== "windows") assertEquals(Deno.statSync(target).mode! & 0o777, 0o600);
  // a target that cannot be replaced is an IoError and leaves nothing behind
  const blocked = `${temporary.root}/blocked`;
  Deno.mkdirSync(`${blocked}/inside`, { recursive: true });
  assertThrows(() => write(blocked, new Uint8Array()), IoError);
  assertEquals([...Deno.readDirSync(temporary.root)].map((entry) => entry.name).sort(), ["blocked", "nested"]);
  assertThrows(() => write(`${target}/below`, new Uint8Array()), IoError);
  assert(exists(target));
});

Deno.test("fund costs: a missing file is an empty cache, deleting nothing is no failure", () => {
  using temporary = new TempFolder();
  const cache = new FundCostCache(temporary.newFolder());
  assertEquals(cache.load().size, 0);
  cache.delete();
});
