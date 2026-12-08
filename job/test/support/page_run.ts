// What the classic-page tests share (the Java tests repeat it in each class): a whole run on invented data, read back as the
// classic page. `setup` adjusts the fake PP server before the run; `http` replaces the providers.
import { assert } from "@std/assert";
import { join } from "node:path";
import type { HttpGet } from "../../src/http/http_get.ts";
import { classic } from "../../src/page/page_writer.ts";
import { FakePpServer } from "./fake_pp_server.ts";
import { lensRun } from "./run_support.ts";
import type { TempFolder } from "./temp_folder.ts";

export const NOW = "2026-07-20T08:00:00Z";

export interface PageRunOptions {
  readonly token: string;
  readonly key: string;
  readonly extra?: Record<string, string>;
  readonly http?: HttpGet;
  readonly setup?: (pp: FakePpServer) => void;
}

/** One run with the standard synthetic file; the text of the classic page it wrote. */
export async function runPage(temp: TempFolder, options: PageRunOptions): Promise<string> {
  await using pp = new FakePpServer(options.token).serveStandard();
  options.setup?.(pp);
  const env = {
    LENS_PP_URL: pp.baseUrl(),
    LENS_PP_TOKEN: options.token,
    LENS_EULERPOOL_API_KEY: options.key,
    LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED: "true",
    LENS_CACHE_DIR: join(temp.root, "cache"),
    LENS_OUTPUT_DIR: join(temp.root, "out"),
    ...options.extra,
  };
  await lensRun(env, temp.root, options.http!, NOW);
  return Deno.readTextFileSync(classic(join(temp.root, "out")));
}

/** `text.split(Pattern.quote(part), -1).length - 1`: the number of times the part occurs (not overlapping). */
export function occurrences(text: string, part: string): number {
  let count = 0;
  for (let at = text.indexOf(part); at >= 0; at = text.indexOf(part, at + part.length)) count++;
  return count;
}

/** The part of `text` from the first `from` up to, not including, the next `to` after it (or the end). */
export function between(text: string, from: string, to: string): string {
  const start = text.indexOf(from);
  assert(start >= 0, from);
  const end = text.indexOf(to, start + from.length);
  return text.substring(start, end < 0 ? text.length : end);
}

/**
 * The page with the periods the script builds put in place from their embedded data (change more-periods, D2):
 * key figures, bridge, kinds and the Overview as the server wrote them. The instrument tables of those periods
 * stay data; the parity test shows the script writes them as the server does.
 */
export function expanded(page: string): string {
  let out = page;
  const put = (text: string, target: string, value: string) => text.split(target).join(value);
  for (const id of ["perf-data", "ov-data"]) {
    const start = out.indexOf('<script type="application/json" id="' + id + '">');
    if (start < 0) continue;
    const from = out.indexOf(">", start) + 1;
    const data = JSON.parse(out.substring(from, out.indexOf("</script>", from))) as Record<string, unknown>;
    for (const [kind, value] of Object.entries(data)) {
      if (id === "ov-data") {
        out = put(
          out,
          `<div class="variant" data-period="${kind}" data-lazy="ov"></div>`,
          `<div class="variant" data-period="${kind}">${value as string}</div>`,
        );
      } else {
        const d = value as Record<string, string>;
        out = put(
          out,
          `<div class="variant" data-period="${kind}" data-lazy="perf"></div>`,
          `<div class="variant" data-period="${kind}">${d.head}</div>`,
        );
        for (const sub of ["bridge", "kinds"]) {
          out = put(
            out,
            `<div class="variant" data-sub="${sub}" data-period="${kind}" data-lazy="${sub}"></div>`,
            `<div class="variant" data-sub="${sub}" data-period="${kind}">${d[sub]}</div>`,
          );
        }
      }
    }
  }
  return out;
}
