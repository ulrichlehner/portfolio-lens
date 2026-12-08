// Port of io.portfoliolens.testing.FakePpServer: a loopback HTTP server that behaves like PP's REST API v1 for the
// requests Lens makes: loopback Host only, no Origin, GET only, a bearer token on everything but /v1/version.
import { readFixture } from "./fixtures.ts";

const LOOPBACK_HOST = /^(127(\.\d{1,3}){3}|localhost|\[::1\])(:\d+)?$/i;
const PROBLEMS = "https://portfolio-performance.info/rest/problems/";

/** The id of the file in pp/files-one.json; its alias is "main". */
export const FILE_ID = "5f3c1e2a-0b7d-4a1e-9c2f-000000000001";

export interface ServerRequest {
  readonly method: string;
  readonly path: string;
  readonly headers: Headers;
}

interface Answer {
  status: number;
  body: string;
}

export class FakePpServer implements AsyncDisposable {
  readonly #server: Deno.HttpServer<Deno.NetAddr>;
  readonly #answers = new Map<string, Answer>();
  readonly #pathAnswers = new Map<string, Answer>();
  readonly #requests: ServerRequest[] = [];

  constructor(readonly token: string) {
    this.#server = Deno.serve(
      { hostname: "127.0.0.1", port: 0, onListen: () => {} },
      (request) => this.#handle(request),
    );
  }

  baseUrl(): string {
    return `http://127.0.0.1:${this.#server.addr.port}`;
  }

  /** Answers GET of path (with query) with the fixture under fixtures/. */
  serve(path: string, fixture: string): this {
    return this.answer(path, 200, readFixture(fixture));
  }

  answer(path: string, status: number, body: string): this {
    this.#answers.set(path, { status, body });
    return this;
  }

  /** Answers GET of any query on path when no exact answer is set. */
  answerPath(path: string, status: number, body: string): this {
    this.#pathAnswers.set(path, { status, body });
    return this;
  }

  /** The standard synthetic file with its holdings and instruments, by alias and by id. */
  serveStandard(): this {
    this.serve("/v1/version", "pp/version.json").serve("/v1/files", "pp/files-one.json");
    for (const file of ["main", FILE_ID]) {
      this.serve(`/v1/files/${file}/holdings`, "pp/holdings.json");
      this.serve(`/v1/files/${file}/instruments`, "pp/instruments.json");
    }
    return this;
  }

  requests(): readonly ServerRequest[] {
    return [...this.#requests];
  }

  #handle(request: Request): Response {
    const url = new URL(request.url);
    const path = url.pathname + url.search;
    this.#requests.push({ method: request.method, path, headers: request.headers });
    const host = request.headers.get("host");
    let answer: Answer;
    if (host == null || !LOOPBACK_HOST.test(host)) answer = problem(403, "forbidden-host");
    else if (request.headers.get("origin") != null) answer = problem(403, "browser-origin-forbidden");
    else if (request.method !== "GET") answer = problem(405, "method-not-allowed");
    else if (path !== "/v1/version" && request.headers.get("authorization") !== `Bearer ${this.token}`) {
      answer = { status: 401, body: readFixture("pp/problem-401.json") };
    } else answer = this.#answers.get(path) ?? this.#pathAnswers.get(url.pathname) ?? problem(404, "not-found");
    return new Response(answer.body, {
      status: answer.status,
      headers: { "Content-Type": answer.status === 200 ? "application/json" : "application/problem+json" },
    });
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.#server.shutdown();
  }
}

function problem(status: number, type: string): Answer {
  return { status, body: `{"type": "${PROBLEMS}${type}", "title": "${type}", "status": ${status}}` };
}
