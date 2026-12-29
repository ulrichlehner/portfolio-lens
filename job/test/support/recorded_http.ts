// Port of io.portfoliolens.testing.RecordedHttp, for comparing: records the HTTP exchanges of a full run (every URL with
// its status, response headers and body; request headers never) and compares them with the file that the Java tests
// record in `job/test/data/recorded/<name>.json`. A run that differs from its file fails, so the inputs of the
// TypeScript run are those of the Java run. The local PP's address becomes `pp:`. The Java class wrote the file and is gone; the
// TypeScript class never writes, the files are fixed test data.
import { assertEquals } from "@std/assert";
import type { HttpGet, HttpResponse } from "../../src/http/http_get.ts";

/** Requests added after the port (change add-today-view); the frozen recordings do not hold them. */
const ADDED = /\/holdings\?date=|&taxesAndFees=included&|&metrics=valuation,gains,income,expenses$/;

const VOLATILE = new Set(["date", "content-length", "connection", "transfer-encoding", "keep-alive", ":status"]);

interface Exchange {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export class RecordedHttp {
  readonly #exchanges = new Map<string, Exchange>();
  #ppBase: string | null = null;

  constructor(readonly delegate: HttpGet, readonly secrets: readonly string[]) {}

  /** The PP address to write as `pp:` so the file does not depend on the test server's port. */
  pp(baseUrl: string): this {
    this.#ppBase = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
    return this;
  }

  readonly get: HttpGet = async (url, headers) => {
    const response: HttpResponse = await this.delegate(url, headers);
    const kept: Record<string, string> = {};
    for (const name of Object.keys(response.headers).sort()) {
      if (!VOLATILE.has(name.toLowerCase())) kept[name.toLowerCase()] = response.headers[name].join(", ");
    }
    const exchange: Exchange = { status: response.status, headers: kept, body: response.body };
    const key = this.#url(url);
    const earlier = this.#exchanges.get(key);
    if (earlier == null) this.#exchanges.set(key, exchange);
    else if (JSON.stringify(earlier) !== JSON.stringify(exchange)) throw new Error(`two different answers for ${key}`);
    return response;
  };

  #url(url: URL): string {
    const text = url.toString();
    return this.#ppBase != null && text.startsWith(this.#ppBase) ? "pp:" + text.substring(this.#ppBase.length) : text;
  }

  /** Fails unless the recorded exchanges are those of `<name>.json`. */
  assertRecorded(name: string): void {
    const text = Deno.readTextFileSync(new URL(`../data/recorded/${name}.json`, import.meta.url));
    const expected = JSON.parse(text) as { exchanges: ({ url: string } & Exchange)[] };
    for (const secret of this.secrets) if (text.includes(secret)) throw new Error(`recording ${name} holds a secret`);
    const actual = [...this.#exchanges].filter(([url]) => !ADDED.test(url)).sort((
      [a],
      [b],
    ) => (a < b ? -1 : a > b ? 1 : 0)).map(([url, e]) => ({
      url,
      ...e,
    }));
    assertEquals(actual.map((e) => e.url), expected.exchanges.map((e) => e.url), "the requests differ from " + name);
    for (let i = 0; i < actual.length; i++) assertEquals(actual[i], expected.exchanges[i], actual[i].url);
  }
}
