// Gate of task 19.2: a run of the TypeScript job reads the cache and the status that the Java job wrote. The Java job ran
// the standard synthetic portfolio twice (`LensRun` against its fake PP server and the synthetic provider answers at
// 2026-07-20T08:00:00Z, no benchmark): job/test/data/recorded/run/ holds the `cache/` and `out/status.json` and
// `out/lens-data.json` of the first run (the binary files of the cache as hex text), the `lens-data.json` of a second run
// on that cache that recalculates (`out/lens-data-rerun.json`) and the port of its fake PP server (`port.txt`), as the
// address of PP is part of the fingerprint of the inputs. The tests here put that cache in place and run the TypeScript
// job on the same portfolio.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { join } from "node:path";
import * as LensConfig from "../../src/job/lens_config.ts";
import type { HttpGet } from "../../src/http/http_get.ts";
import { LensRun } from "../../src/job/lens_run.ts";
import { FakePpServer, FILE_ID } from "../support/fake_pp_server.ts";
import { readFixture } from "../support/fixtures.ts";
import { environment, LogCapture, plusMinutes, settingsOf } from "../support/run_support.ts";
import { SyntheticProviders } from "../support/synthetic_providers.ts";
import { TempFolder } from "../support/temp_folder.ts";
import { UPDATE } from "../support/golden.ts";

const RECORDED = new URL("../data/recorded/run/", import.meta.url);
const TOKEN = "synthetic-pp-token";
const JAVA_RUN = "2026-07-20T08:00:00Z";
/** The port of the fake PP server of the Java run: the PP address is part of the fingerprint of the inputs. */
const JAVA_PORT = Number(Deno.readTextFileSync(new URL("port.txt", RECORDED)).trim());

/** Puts the recorded cache of the Java job in a folder; the hex text of a binary file becomes the file. */
function placeJavaCache(target: string): void {
  const copy = (from: URL, to: string) => {
    Deno.mkdirSync(to, { recursive: true });
    for (const entry of Deno.readDirSync(from)) {
      const source = new URL(entry.name + (entry.isDirectory ? "/" : ""), from);
      if (entry.isDirectory) copy(source, join(to, entry.name));
      else if (entry.name.endsWith(".hex")) {
        const digits = Deno.readTextFileSync(source).trim();
        Deno.writeFileSync(
          join(to, entry.name.replace(/\.hex$/, "")),
          Uint8Array.from(digits.match(/../g) ?? [], (pair) => parseInt(pair, 16)),
        );
      } else Deno.copyFileSync(source, join(to, entry.name));
    }
  };
  copy(new URL("cache/", RECORDED), target);
}

class Gate implements AsyncDisposable {
  readonly temp = new TempFolder();
  readonly pp = new FakePpServer(TOKEN).serveStandard();
  readonly http = new SyntheticProviders();
  readonly log = new LogCapture(true);
  readonly cache = join(this.temp.root, "cache");
  readonly out = join(this.temp.root, "out");

  constructor() {
    placeJavaCache(this.cache);
    Deno.mkdirSync(this.out, { recursive: true });
    Deno.copyFileSync(new URL("out/status.json", RECORDED), join(this.out, "status.json"));
    // a run is skipped only where the page it left is still there; its content does not matter to the decision
    Deno.writeTextFileSync(join(this.out, "index.html"), "<!doctype html>\n");
  }

  /** The requests for the address of the Java run go to the fake server of this test. */
  readonly #toServer: HttpGet = (url, headers) => {
    const target = new URL(url);
    if (target.hostname === "127.0.0.1" && Number(target.port) === JAVA_PORT) {
      target.port = new URL(this.pp.baseUrl()).port;
    }
    return this.http.get(target, headers);
  };

  run(now: string) {
    const env = {
      [LensConfig.PP_URL]: `http://127.0.0.1:${JAVA_PORT}`,
      [LensConfig.PP_TOKEN]: TOKEN,
      [LensConfig.CACHE_DIR]: this.cache,
      [LensConfig.OUTPUT_DIR]: this.out,
      [LensConfig.EULERPOOL_API_KEY]: "synthetic-provider-key",
      [LensConfig.LOCAL_STORAGE_CONFIRMED]: "true",
      [LensConfig.BENCHMARK]: LensConfig.NO_BENCHMARK,
    };
    return new LensRun(settingsOf(env, this.temp.root), environment(this.#toServer, now)).run();
  }

  async [Symbol.asyncDispose](): Promise<void> {
    this.log[Symbol.dispose]();
    await this.pp[Symbol.asyncDispose]();
    await this.http.settled();
    this.temp[Symbol.dispose]();
  }
}

Deno.test("java cache: the state of the Java job is read, the unchanged portfolio is skipped without a request", async () => {
  await using g = new Gate();
  assertEquals(await g.run(plusMinutes(JAVA_RUN, 5)), "SKIPPED");
  assertEquals(g.http.requests().length, 0, "the held data is not requested again");
  assertFalse(g.log.lines().some((l) => l.includes("unreadable")), String(g.log.lines()));
  const status = JSON.parse(Deno.readTextFileSync(join(g.out, "status.json")));
  assertEquals(status.result, "skipped");
  assertEquals(status.lastCheckedAt, plusMinutes(JAVA_RUN, 5));
  // what the Java run wrote stays
  assertEquals(status.generatedAt, JAVA_RUN);
  assertEquals(status.budget.usedUnits, 14);
});

Deno.test("java cache: a changed price is recalculated from the compositions and profiles the Java job stored", async () => {
  await using g = new Gate();
  g.pp.answer(
    `/v1/files/${FILE_ID}/holdings`,
    200,
    readFixture("pp/holdings.json").replace('"value": 12000.00', '"value": 12600.00'),
  );
  assertEquals(await g.run(plusMinutes(JAVA_RUN, 10)), "WRITTEN");
  assertEquals(g.http.requests().length, 0, "compositions and profiles within their cadence are not requested");
  const java = JSON.parse(Deno.readTextFileSync(new URL("out/lens-data.json", RECORDED)));
  const data = JSON.parse(Deno.readTextFileSync(join(g.out, "lens-data.json")));
  const names = (d: typeof java) => d.lookThrough.COMPANY.rows.map((r: { label: string }) => r.label);
  assertEquals(names(data), names(java), "the same companies, from the cache of the Java job");
  assert(JSON.stringify(data) !== JSON.stringify(java), "the new value changes the figures");
  const status = JSON.parse(Deno.readTextFileSync(join(g.out, "status.json")));
  assertEquals(status.result, "written");
  assertEquals(status.pendingLookups, 0);
});

Deno.test("java cache: a run that is not skipped writes the page data of the Java job byte for byte, without a request", async () => {
  await using g = new Gate();
  // the state as an earlier version wrote it: another fingerprint, so the run recalculates on the same input
  const stateFile = join(g.cache, "state.json");
  const state = JSON.parse(Deno.readTextFileSync(stateFile));
  state.fingerprint = "written-by-an-earlier-version";
  Deno.writeTextFileSync(stateFile, JSON.stringify(state, null, 2));
  assertEquals(await g.run(JAVA_RUN), "WRITTEN");
  assertEquals(g.http.requests().length, 0, "the held data is not requested again");
  if (UPDATE) {
    Deno.writeTextFileSync(
      new URL("out/lens-data-rerun.json", RECORDED),
      Deno.readTextFileSync(join(g.out, "lens-data.json")),
    );
  }
  assertEquals(
    Deno.readTextFileSync(join(g.out, "lens-data.json")),
    Deno.readTextFileSync(new URL("out/lens-data-rerun.json", RECORDED)),
    "lens-data.json of the TypeScript run on the cache of the Java run",
  );
});
