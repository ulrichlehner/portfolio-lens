// Tests of the replay server and the parity harness themselves.
import { assert, assertEquals, assertRejects } from "@std/assert";
import { loadRecording, replayFetch, servePp } from "./recording.ts";
import { assertParity, differences, loadGolden } from "./parity.ts";

const TOKEN = "synthetic-pp-token-7f3a";

Deno.test("recordings hold synthetic exchanges and no secrets", async () => {
  for (const name of ["standard", "performance"]) {
    const recording = await loadRecording(name);
    assertEquals(recording.recording, name);
    assert(recording.exchanges.some((e) => e.url === "pp:/v1/version"));
    const text = JSON.stringify(recording).toLowerCase();
    assert(!text.includes("synthetic-pp-token") && !text.includes("synthetic-provider-key"));
    assert(!text.includes("authorization"));
  }
});

Deno.test("replayFetch answers recorded URLs and refuses others", async () => {
  const fetch = replayFetch(await loadRecording("standard"), "http://pp.test");
  const version = await fetch("http://pp.test/v1/version");
  assertEquals(version.status, 200);
  assert((await version.text()).length > 0);
  await assertRejects(() => fetch("https://example.invalid/"), Error, "no recorded answer");
  await assertRejects(() => fetch("http://pp.test/v1/version", { method: "POST" }), Error, "only GET");
});

Deno.test("servePp serves PP exchanges over loopback and checks the token", async () => {
  const pp = servePp(await loadRecording("standard"), TOKEN);
  try {
    const ok = await fetch(`${pp.base}/v1/version`, { headers: { authorization: `Bearer ${TOKEN}` } });
    assertEquals(ok.status, 200);
    await ok.body?.cancel();
    const denied = await fetch(`${pp.base}/v1/version`);
    assertEquals(denied.status, 401);
    await denied.body?.cancel();
    const missing = await fetch(`${pp.base}/v1/nothing`, { headers: { authorization: `Bearer ${TOKEN}` } });
    assertEquals(missing.status, 404);
    await missing.body?.cancel();
  } finally {
    await pp.close();
  }
});

Deno.test("parity accepts the golden file itself, ignoring the build version", async () => {
  const golden = await loadGolden("standard") as Record<string, Record<string, unknown>>;
  const copy = structuredClone(golden);
  copy.run.version = "0.0.0-other";
  await assertParity("standard", copy as never);
});

Deno.test("parity names the first differing paths", () => {
  assertEquals(differences({ a: 1, b: [1, 2], c: "x" }, { a: 2, b: [1], d: "x" }), [
    "/a: expected 1, found 2",
    "/b: 2 items expected, 1 found",
    "/c: missing",
    "/d: unexpected",
  ]);
  assertEquals(differences({ a: { b: 1.5 } }, { a: { b: 1.5 } }), []);
  assertEquals(differences([1, 2, 3], [1, 2, 3, 4], 1), ["/: 3 items expected, 4 found"]);
});
