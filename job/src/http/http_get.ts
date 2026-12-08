// Port of io.portfoliolens.http: the only way Lens talks to other systems is one HTTP GET. There is no function for
// any other verb, so no code path can write to Portfolio Performance or a provider. Implementations must not follow
// redirects and must not log header values, which carry credentials.

export interface HttpResponse {
  readonly status: number;
  readonly body: string;
  /** Header values by name as sent; look them up with {@link header}. */
  readonly headers: Readonly<Record<string, readonly string[]>>;
}

/** First value of a header, case-insensitive. */
export function header(response: HttpResponse, name: string): string | null {
  const wanted = name.toLowerCase();
  for (const [key, values] of Object.entries(response.headers)) {
    if (key.toLowerCase() === wanted && values.length > 0) return values[0];
  }
  return null;
}

/** One GET. Throws on a failed connection or request; any HTTP status is a response. */
export type HttpGet = (url: URL, headers: Readonly<Record<string, string>>) => Promise<HttpResponse>;

/** Request time limit, like the Java client's 30 seconds. */
export const REQUEST_TIMEOUT_MS = 30_000;

/** An {@link HttpGet} on fetch: bounded time, no redirects, no retries. */
export function fetchGet(userAgent: string, timeoutMs = REQUEST_TIMEOUT_MS): HttpGet {
  return async (url, headers) => {
    const response = await fetch(url, {
      method: "GET",
      headers: { ...headers, "User-Agent": userAgent },
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const collected: Record<string, string[]> = {};
    response.headers.forEach((value, name) => (collected[name] ??= []).push(value));
    return { status: response.status, body: await response.text(), headers: collected };
  };
}
