// Replays the HTTP exchanges that the Java tests record in src/test/resources/recorded/ (RecordedHttp).

export interface Exchange {
  url: string;
  status: number;
  headers: Record<string, string>;
  body: string;
}

export interface Recording {
  recording: string;
  exchanges: Exchange[];
}

const RECORDED = new URL("../../../src/test/resources/recorded/", import.meta.url);

/** Reads a recording by name, e.g. "standard". */
export async function loadRecording(name: string): Promise<Recording> {
  return JSON.parse(await Deno.readTextFile(new URL(`${name}.json`, RECORDED)));
}

/** A fetch that answers from the recording; PP URLs are given relative to `ppBase`. Unknown URLs fail loudly. */
export function replayFetch(recording: Recording, ppBase = "pp:"): typeof fetch {
  const byUrl = new Map(recording.exchanges.map((e) => [e.url, e]));
  return (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    if (method !== "GET") return Promise.reject(new Error(`only GET is allowed, got ${method} ${url}`));
    const key = url.startsWith(ppBase) ? "pp:" + url.substring(ppBase.length) : url;
    const exchange = byUrl.get(key);
    if (!exchange) return Promise.reject(new Error(`no recorded answer for ${key}`));
    return Promise.resolve(
      new Response(exchange.body, { status: exchange.status, headers: exchange.headers }),
    );
  };
}

/** Serves the recording's PP exchanges over HTTP on a loopback port, checking the bearer token like PP. */
export function servePp(recording: Recording, token: string): { base: string; close: () => Promise<void> } {
  const pp = new Map(
    recording.exchanges.filter((e) => e.url.startsWith("pp:")).map((e) => [e.url.substring(3), e]),
  );
  const server = Deno.serve({ hostname: "127.0.0.1", port: 0, onListen: () => {} }, (request) => {
    if (request.headers.get("authorization") !== `Bearer ${token}`) {
      return new Response(null, { status: 401 });
    }
    const url = new URL(request.url);
    const exchange = pp.get(url.pathname + url.search);
    if (request.method !== "GET" || !exchange) return new Response(null, { status: 404 });
    return new Response(exchange.body, { status: exchange.status, headers: exchange.headers });
  });
  return { base: `http://127.0.0.1:${server.addr.port}`, close: () => server.shutdown() };
}
