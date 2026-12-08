// Parity of the PP client with the Java job on the recorded synthetic runs (design D3): for every PP request the
// Java job made, the TypeScript client builds the same URL and reads the recorded answer, and the valuation of the
// recorded holdings gives the account cash of the Java golden page data.
import { assert, assertEquals } from "@std/assert";
import type { HttpGet } from "../../src/http/http_get.ts";
import { PpClient } from "../../src/source/pp_client.ts";
import { PpException } from "../../src/source/pp_exception.ts";
import { value } from "../../src/source/rest_valuation_adapter.ts";
import { moneyToDecimal } from "../../src/core/money.ts";
import { loadGolden } from "../harness/parity.ts";
import { loadRecording, replayFetch } from "../harness/recording.ts";

const BASE = "http://127.0.0.1:5712";

/** An HttpGet over the recording that also notes each URL asked for. */
function replay(fetchReplay: typeof fetch, asked: string[]): HttpGet {
  return async (url) => {
    asked.push(url.href);
    const response = await fetchReplay(url.href);
    return { status: response.status, body: await response.text(), headers: {} };
  };
}

/** Calls the client method that builds this recorded PP URL. */
function call(client: PpClient, url: URL): Promise<unknown> {
  const q = url.searchParams;
  const path = url.pathname;
  const file = decodeURIComponent(path.split("/")[3] ?? "");
  if (path === "/v1/version") return client.version();
  if (path === "/v1/files") return client.files();
  if (path.endsWith("/holdings")) return client.holdings(file, q.get("reportingCurrency"));
  if (path.endsWith("/instruments") && !path.includes("/performance/")) return client.instruments(file);
  if (path.endsWith("/trades")) return client.trades(file, q.get("reportingCurrency")!);
  if (path.endsWith("/performance")) {
    return client.performance(file, q.get("openingDate")!, q.get("closingDate")!, q.get("reportingCurrency"));
  }
  if (path.endsWith("/performance/instruments")) {
    const args = [file, q.get("openingDate")!, q.get("closingDate")!, q.get("reportingCurrency")!] as const;
    switch (q.get("metrics")) {
      case "income":
        return client.instrumentIncome(...args);
      case "valuation,timeWeighted":
        return client.instrumentReturns(...args);
      default:
        return client.instrumentPerformance(...args);
    }
  }
  throw new Error(`no client method for ${path}`);
}

for (const name of ["standard", "performance"]) {
  Deno.test(`PP client parity on the recorded ${name} run`, async () => {
    const recording = await loadRecording(name);
    const asked: string[] = [];
    const client = new PpClient(BASE, "synthetic", replay(replayFetch(recording, BASE), asked));
    const exchanges = recording.exchanges.filter((e) => e.url.startsWith("pp:"));
    assert(exchanges.length > 0);
    for (const exchange of exchanges) {
      const url = BASE + exchange.url.substring(3);
      try {
        await call(client, new URL(url));
        assertEquals(exchange.status, 200);
      } catch (error) {
        // the Java job met the same answer: a recorded 404 is PP without that report
        if (!(error instanceof PpException)) throw error;
        assertEquals([exchange.status, error.kind], [404, "NOT_FOUND"], url);
      }
      assertEquals(asked.at(-1), url, "the client builds the URL the Java job asked for");
    }

    const file = (await client.files())[0].id;
    const scope = value(await client.holdings(file, null), await client.instruments(file));
    const golden = await loadGolden(name) as { run: { accountCash: { amount: number; currency: string } } };
    assertEquals(moneyToDecimal(scope.accountCash).toNumber(), golden.run.accountCash.amount);
    assertEquals(scope.accountCash.currencyCode, golden.run.accountCash.currency);
  });
}
