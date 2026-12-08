// Port of FakePpServerTest: the stand-in behaves like PP towards requests that PP refuses.
import { assertEquals } from "@std/assert";
import { FakePpServer } from "./fake_pp_server.ts";

async function status(url: string, headers: Record<string, string> = {}): Promise<number> {
  const response = await fetch(url, { headers });
  await response.body?.cancel();
  return response.status;
}

Deno.test("FakePpServerTest.testRefusesOriginHeaderAndAcceptsPlainRequests", async () => {
  await using server = new FakePpServer("t").serveStandard();
  const uri = server.baseUrl() + "/v1/version";
  assertEquals(await status(uri), 200);
  assertEquals(await status(uri, { Origin: "https://example.com" }), 403);
  assertEquals(await status(server.baseUrl() + "/v1/files"), 401);
});

Deno.test("FakePpServerTest.testRefusesNonLoopbackHostHeader", async () => {
  await using server = new FakePpServer("t").serveStandard();
  // fetch does not let callers set Host, so the request is written by hand
  const connection = await Deno.connect({ hostname: "127.0.0.1", port: Number(new URL(server.baseUrl()).port) });
  try {
    await connection.write(
      new TextEncoder().encode(
        "GET /v1/version HTTP/1.1\r\nHost: host.docker.internal:5712\r\nConnection: close\r\n\r\n",
      ),
    );
    const buffer = new Uint8Array(512);
    let text = "";
    while (!text.includes("\r\n")) {
      const read = await connection.read(buffer);
      if (read == null) break;
      text += new TextDecoder().decode(buffer.subarray(0, read));
    }
    assertEquals(text.split("\r\n")[0], "HTTP/1.1 403 Forbidden");
  } finally {
    connection.close();
  }
});
