// Port of io.portfoliolens.testing.RecordingHttp: an HttpGet that records every request and answers from a function.
import type { HttpGet, HttpResponse } from "../../src/http/http_get.ts";

export interface RecordedRequest {
  readonly url: URL;
  readonly headers: Readonly<Record<string, string>>;
}

export function json(status: number, body: string): HttpResponse {
  return { status, body, headers: { "Content-Type": ["application/json"] } };
}

export class RecordingHttp {
  readonly #requests: RecordedRequest[] = [];

  constructor(readonly answers: (url: URL) => HttpResponse) {}

  readonly get: HttpGet = (url, headers) => {
    this.#requests.push({ url, headers: { ...headers } });
    return Promise.resolve(this.answers(url));
  };

  requests(): readonly RecordedRequest[] {
    return [...this.#requests];
  }
}
