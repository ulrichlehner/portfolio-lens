// The hash codes and the HashMap order of a Java record keyed by an account and a map of identifiers, as Java 21 gives
// them (the refresh coordinator's entries, whose order reaches the run state's attempts).
import { assertEquals } from "@std/assert";
import {
  hashMapOrderOfHashes,
  recordHashCode,
  stringHashCode,
  stringMapHashCode,
} from "../../src/core/java_hash_map.ts";

const pad = (n: number) => String(n).padStart(10, "0");
const identifiers = (i: number) => ({ isin: `XS${pad(i * 7919)}`, wkn: `W${100000 + i * 37}` });
const account = recordHashCode(stringHashCode("eulerpool"), stringHashCode("synthetic-account"));
const key = (i: number) => recordHashCode(account, stringMapHashCode(identifiers(i)));

Deno.test("java hash: a record of an account and a map of identifiers has Java's hash codes", () => {
  assertEquals(account, 1492372800);
  assertEquals(stringMapHashCode(identifiers(0)), -1870799200);
  assertEquals(key(0), 1443084640);
});

Deno.test("java hash: 14 such records come out of a HashMap in Java's order", () => {
  const order = hashMapOrderOfHashes(Array.from({ length: 14 }, (_, i) => key(i)));
  assertEquals(order, [2, 0, 10, 1, 13, 12, 6, 9, 5, 11, 7, 8, 3, 4]);
});
