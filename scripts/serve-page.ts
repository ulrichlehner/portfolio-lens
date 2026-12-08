// Serves one folder (the written page) on a port until stopped: `deno run --allow-net --allow-read serve-page.ts <dir> <port> <host>`.
// Used by scripts/dev.sh page and serve, in place of a web server of the JDK. Only files below the folder are served.
import { extname, join, normalize } from "node:path";

const [dir = ".", port = "8765", host = "127.0.0.1"] = Deno.args;
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".json": "application/json",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
};

Deno.serve({ hostname: host, port: Number(port) }, async (request) => {
  let path = decodeURIComponent(new URL(request.url).pathname);
  if (path.endsWith("/")) path += "index.html";
  const file = join(dir, normalize(path));
  if (!normalize(file).startsWith(normalize(dir))) return new Response("Not found", { status: 404 });
  try {
    return new Response(await Deno.readFile(file), {
      headers: { "content-type": TYPES[extname(file)] ?? "application/octet-stream" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
});
