// Runs a compiled executable once against the fake PP server with the synthetic standard portfolio, without provider
// settings, and checks that it writes both pages: the new page with its page data (proof that the web build is compiled
// in) and the classic page beside it. The release workflow runs it on the Linux x64 executable.
// Usage: deno run -A scripts/smoke-executable.ts <path to portfolio-lens> [<version it must log>]
import { join } from "node:path";
import { FakePpServer } from "../test/support/fake_pp_server.ts";

const TOKEN = "synthetic-pp-token-smoke";

function fail(message: string): never {
  console.error(`smoke: ${message}`);
  Deno.exit(1);
}

const executable = Deno.args[0] ?? fail("usage: smoke-executable.ts <executable>");
const root = Deno.makeTempDirSync({ prefix: "lens-smoke-" });
try {
  await using pp = new FakePpServer(TOKEN).serveStandard();
  const out = join(root, "out");
  const result = await new Deno.Command(executable, {
    args: ["run"],
    clearEnv: true,
    env: {
      HOME: root,
      LENS_PP_URL: pp.baseUrl(),
      LENS_PP_TOKEN: TOKEN,
      LENS_CACHE_DIR: join(root, "cache"),
      LENS_OUTPUT_DIR: out,
    },
    stdout: "piped",
    stderr: "piped",
  }).output();
  const log = new TextDecoder().decode(result.stderr) + new TextDecoder().decode(result.stdout);
  if (result.code !== 0) fail(`run exited with ${result.code}\n${log}`);
  const version = Deno.args[1];
  if (version && !log.includes(`Portfolio Lens ${version} run started`)) {
    fail(`the log does not name version ${version}\n${log}`);
  }
  const index = Deno.readTextFileSync(join(out, "index.html"));
  if (!index.includes('id="lens-data"')) fail("index.html is not the new page: the web build is not compiled in");
  if (index.includes(TOKEN)) fail("index.html contains the PP token");
  const classic = Deno.readTextFileSync(join(out, "lens-classic.html"));
  if (!classic.includes('href="index.html"')) fail("lens-classic.html does not link to the new page");
  for (const file of ["lens-data.json", "status.json"]) Deno.statSync(join(out, file));
  console.log(`smoke: ${executable} wrote index.html (${index.length} chars) and lens-classic.html`);
} finally {
  Deno.removeSync(root, { recursive: true });
}
