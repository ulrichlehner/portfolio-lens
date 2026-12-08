// Port of CountingHttpGetTest. testLogLevelAppliesToLensOnly configures java.util.logging through `Main.configureLogging`
// and looks at the JDK's own loggers (`javax.net.ssl`, `jdk.internal.httpclient.debug`): those two assertions are
// Java-only (the TypeScript job has no JDK logger that could be turned to FINE), so the test checks the level of the
// job's own log, which the command sets from LENS_LOG_LEVEL.
import { assert, assertEquals, assertFalse, assertRejects, assertThrows } from "@std/assert";
import { CountingHttpGet, isin, outcome, type } from "../../src/job/counting_http_get.ts";
import { IoError } from "../../src/http/io_error.ts";
import { Logger, logger } from "../../src/job/logger.ts";
import { configureLogging } from "../../src/main.ts";
import { json, RecordingHttp } from "../support/recording_http.ts";

Deno.test("CountingHttpGetTest.testCountsByTypeAndOutcomeWithoutIdentifiers", async () => {
  const http = new CountingHttpGet(
    new RecordingHttp((uri) => {
      switch (uri.pathname) {
        case "/api/1/equity/profile/XX0000000017":
          return json(200, '{"isin":"XX0000000017"}');
        case "/api/1/equity/profile/XX0000000025":
          return json(404, "");
        case "/api/1/equity/regions/XX0000000017":
          return json(200, "[]");
        case "/api/1/etf/holdings/XX0000000033":
          return json(500, "");
        case "/api/v1/lei-records":
          return json(200, '{"meta":{"pagination":{"total":0}},"data":[]}');
        default:
          return json(200, '{"count":2,"results":[1,2]}');
      }
    }).get,
  );
  for (
    const path of [
      "https://api.eulerpool.com/api/1/equity/profile/XX0000000017",
      "https://api.eulerpool.com/api/1/equity/profile/XX0000000025",
      "https://api.eulerpool.com/api/1/equity/regions/XX0000000017",
      "https://api.eulerpool.com/api/1/etf/holdings/XX0000000033",
      "https://api.gleif.org/api/v1/lei-records?filter=x",
      "https://api.eulerpool.com/api/1/equity/search?q=x",
    ]
  ) await http.get(new URL(path), {});
  const summary = http.summary();
  assertEquals(summary.includes("company profile 2 (found 1, not found 1, failed 0)"), true, summary);
  assertEquals(summary.includes("revenue split 1 (found 0, not found 1, failed 0)"), true, summary);
  assertEquals(summary.includes("fund composition 1 (found 0, not found 0, failed 1)"), true, summary);
  assertEquals(summary.includes("GLEIF register 1 (found 0, not found 1, failed 0)"), true, summary);
  assertEquals(summary.includes("classification search 1 (found 1"), true, summary);
  assertFalse(summary.includes("XX00"), summary);
  assertEquals(http.count(), 6);

  const failing = new CountingHttpGet(() => {
    throw new IoError("down");
  });
  await assertRejects(() => failing.get(new URL("https://api.gleif.org/api/v1/lei-records"), {}), IoError);
  assertEquals(failing.summary().includes("GLEIF register 1 (found 0, not found 0, failed 1)"), true);
});

Deno.test("CountingHttpGetTest.testFineLogsOneLinePerRequestWithTheIsinOnly", async () => {
  const lines: string[] = [];
  const logger = new Logger();
  logger.level = "FINE";
  logger.addHandler((message) => lines.push(message));
  const http = new CountingHttpGet(
    new RecordingHttp((uri) => uri.pathname.includes("profile") ? json(200, '{"isin":"XX0000000017"}') : json(404, ""))
      .get,
    logger,
  );
  await http.get(new URL("https://api.eulerpool.com/api/1/equity/profile/XX0000000017"), {});
  await http.get(new URL("https://api.gleif.org/api/v1/lei-records?filter%5Bisin%5D=XX0000000025&page=secret"), {});
  assertEquals(lines, [
    "request company profile XX0000000017: found (HTTP 200)",
    "request GLEIF register XX0000000025: not found (HTTP 404)",
  ]);
});

Deno.test("counting http get: a failed request is logged with its class and nothing of the URL", async () => {
  const lines: string[] = [];
  const logger = new Logger();
  logger.level = "FINE";
  const handler = (message: string) => lines.push(message);
  logger.addHandler(handler);
  const failures = [new IoError("down"), new RangeError("odd"), "plain"];
  for (const failure of failures) {
    const http = new CountingHttpGet(() => Promise.reject(failure), logger);
    await assertRejects(() =>
      http.get(new URL("https://api.eulerpool.com/api/1/etf/holdings/XX0000000033?key=secret"), {})
    );
  }
  assertEquals(lines, [
    "request fund composition XX0000000033: failed (IOException)",
    "request fund composition XX0000000033: failed (RangeError)",
    "request fund composition XX0000000033: failed (Error)",
  ]);
  // at the default level nothing is logged, and a handler can be removed
  logger.level = "INFO";
  await new CountingHttpGet(() => Promise.resolve(json(200, "{}")), logger).get(new URL("https://example.org/"), {});
  logger.level = "FINE";
  logger.removeHandler(handler);
  await new CountingHttpGet(() => Promise.resolve(json(200, "{}")), logger).get(new URL("https://example.org/"), {});
  assertEquals(lines.length, 3);
});

Deno.test("counting http get: no request is a line of its own, and the helpers read the URL like the Java class", () => {
  assertEquals(
    new CountingHttpGet(() => Promise.resolve(json(200, "{}"))).summary(),
    "no provider or register requests",
  );
  assertEquals(type(new URL("https://api.eulerpool.com/api/1/bonds/list")), "SEARCH");
  assertEquals(type(new URL("https://api.eulerpool.com/api/1/equity/search?q=x")), "SEARCH");
  assertEquals(type(new URL("https://api.eulerpool.com/api/1/other")), "OTHER");
  // the path as `URI.getPath` gives it has its escapes resolved; where it cannot be resolved the raw path is read
  assertEquals(type(new URL("https://api.eulerpool.com/api/1/etf%2Fholdings%2FXX0000000017")), "COMPOSITION");
  assertEquals(type(new URL("https://api.eulerpool.com/api/1/%E0%A4%A/etf/holdings/")), "COMPOSITION");
  assertEquals(isin(new URL("https://api.eulerpool.com/api/1/equity/profile/XX0000000017")), "XX0000000017");
  assertEquals(isin(new URL("https://api.eulerpool.com/api/1/equity/search?isin=XX0000000025")), "XX0000000025");
  assertEquals(isin(new URL("https://api.eulerpool.com/api/1/equity/search")), "-");
  for (
    const [status, body, expected] of [[204, "", "NOT_FOUND"], [404, "x", "NOT_FOUND"], [302, "x", "FAILED"], [
      200,
      "",
      "NOT_FOUND",
    ], [
      200,
      '{"total": 0}',
      "NOT_FOUND",
    ], [200, '{"a":1}', "FOUND"]] as const
  ) {
    assertEquals(outcome({ status, body, headers: {} }), expected, `${status} ${body}`);
  }
});

Deno.test("logger: a message goes to the handlers at the level FINE only", () => {
  const logger = new Logger();
  const lines: string[] = [];
  logger.addHandler((message) => lines.push(message));
  logger.fine("not logged");
  assertFalse(logger.isFine());
  logger.level = "FINE";
  logger.fine("logged");
  assertEquals(lines, ["logged"]);
});

Deno.test("a host that only ends in the register's name is no register request", () => {
  assertEquals(type(new URL("https://api.gleif.org/api/v1/lei-records")), "REGISTER");
  assertEquals(type(new URL("https://gleif.org/x")), "REGISTER");
  assertEquals(type(new URL("https://notgleif.org/x")), "OTHER");
});

Deno.test("CountingHttpGetTest.testLogLevelAppliesToLensOnly", () => {
  configureLogging(null);
  // without LENS_LOG_LEVEL: INFO; Java-only: the JDK's TLS logger never gets FINE
  assertFalse(logger.isLoggable("FINE"));
  assert(logger.isLoggable("INFO"));

  configureLogging("FINE");
  try {
    assert(logger.isLoggable("FINE"));
  } finally {
    configureLogging(null);
  }
  assertFalse(logger.isLoggable("FINE"));
  // a name that is no level is refused, as `Level.parse` does
  assertThrows(() => configureLogging("LOUD"), RangeError);
});
