// The HTTP layer: one GET with headers, no redirects followed, and case-insensitive header lookup.
import { assertEquals } from "@std/assert";
import { fetchGet, header } from "../../src/http/http_get.ts";

Deno.test("fetchGet sends the user agent and headers, and does not follow redirects", async () => {
  const seen: Headers[] = [];
  await using server = Deno.serve({ hostname: "127.0.0.1", port: 0, onListen: () => {} }, (request) => {
    seen.push(request.headers);
    const path = new URL(request.url).pathname;
    if (path === "/moved") return new Response(null, { status: 302, headers: { Location: "/elsewhere" } });
    const headers = new Headers({ "Content-Type": "application/json" });
    headers.append("Set-Cookie", "a=1");
    headers.append("Set-Cookie", "b=2");
    return new Response('{"ok":true}', { status: 200, headers });
  });
  const get = fetchGet("PortfolioLens/test");
  const base = `http://127.0.0.1:${server.addr.port}`;

  const ok = await get(new URL(`${base}/data`), { Accept: "application/json" });
  assertEquals(ok.status, 200);
  assertEquals(ok.body, '{"ok":true}');
  assertEquals(header(ok, "content-type"), "application/json");
  assertEquals(ok.headers["set-cookie"], ["a=1", "b=2"]);
  assertEquals(seen[0].get("user-agent"), "PortfolioLens/test");
  assertEquals(seen[0].get("accept"), "application/json");

  const moved = await get(new URL(`${base}/moved`), {});
  assertEquals(moved.status, 302);
  assertEquals(header(moved, "Location"), "/elsewhere");
  assertEquals(seen.length, 2, "the redirect is not followed");
});

Deno.test("header is case-insensitive and null when absent or empty", () => {
  const response = { status: 200, body: "", headers: { "Retry-After": ["30"], "X-Empty": [] } };
  assertEquals(header(response, "retry-after"), "30");
  assertEquals(header(response, "x-empty"), null);
  assertEquals(header(response, "missing"), null);
});
