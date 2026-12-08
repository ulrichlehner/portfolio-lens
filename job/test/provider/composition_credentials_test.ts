// Port of CompositionCredentialsTest.
import { assertEquals, assertFalse } from "@std/assert";
import { providerAccount } from "../../src/core/composition.ts";
import { CompositionCredentials, isValid } from "../../src/provider/composition_credentials.ts";
import { IoError } from "../../src/http/io_error.ts";

const ACCOUNT = providerAccount("EULERPOOL", "local");
const KEY = "synthetic-Key_0123.abc~+/=";

Deno.test("CompositionCredentialsTest.testValidKeyIsReturned", async () => {
  const credentials = new CompositionCredentials(() => Promise.resolve(KEY));
  assertEquals(await credentials.getBearerToken(ACCOUNT), KEY);
  assertEquals((await credentials.state(ACCOUNT)).mode, "CONFIGURED");
});

Deno.test("CompositionCredentialsTest.testMissingKeyIsUnconfigured", async () => {
  const credentials = new CompositionCredentials(() => Promise.resolve(null));
  assertEquals(await credentials.getBearerToken(ACCOUNT), null);
  assertEquals((await credentials.state(ACCOUNT)).mode, "UNCONFIGURED");
});

Deno.test("CompositionCredentialsTest.testInvalidKeysAreRefused", async () => {
  for (const invalid of ["with space", "line\nbreak", "tab\t", "", "a".repeat(8193), 'quote"']) {
    const credentials = new CompositionCredentials(() => Promise.resolve(invalid));
    assertEquals(await credentials.getBearerToken(ACCOUNT), null);
    assertEquals((await credentials.state(ACCOUNT)).mode, "UNAVAILABLE");
    assertFalse(isValid(invalid));
  }
  assertEquals(isValid(KEY), true);
});

Deno.test("CompositionCredentialsTest.testUnreadableStoreIsUnavailableWithoutLeakingTheKey", async () => {
  const credentials = new CompositionCredentials(() => Promise.reject(new IoError("cannot read " + KEY)));
  assertEquals(await credentials.getBearerToken(ACCOUNT), null);
  const state = await credentials.state(ACCOUNT);
  assertEquals(state.mode, "UNAVAILABLE");
  // the revision is a bigint (a Java long), which JSON.stringify does not take without a replacer
  assertFalse(JSON.stringify(state, (_name, value) => typeof value === "bigint" ? String(value) : value).includes(KEY));
  assertFalse(JSON.stringify(credentials).includes(KEY));
  assertFalse(String(credentials).includes(KEY));
});

Deno.test("composition credentials: the revision comes from its own function and a missing key is not valid", async () => {
  const credentials = new CompositionCredentials(() => Promise.resolve(KEY), () => 42n);
  assertEquals(await credentials.state(ACCOUNT), { mode: "CONFIGURED", revision: 42n });
  assertEquals((await new CompositionCredentials(() => Promise.resolve(null)).state(ACCOUNT)).revision, 0n);
  assertFalse(isValid(null));
});
