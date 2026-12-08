// The seam between the run and the pages (change port-job-to-typescript, phase 5c). The run writes the page data and the
// new page itself (`lens-data.json` and `index.html`, built from the web build and the page data); the classic page
// (`lens-classic.html`, or `index.html` where the build has no new page) is written by a `ClassicPageWriter` that the
// caller gives it; the run uses the page writer of this build (`CLASSIC_WRITER`) unless the caller names another or none.
import type { PageInput } from "../page/page_input.ts";
import { write } from "../page/page_writer.ts";

/** Today's page beside the new page (change switch-to-new-page, D1). */
export const CLASSIC = "lens-classic.html";

/** Writes the classic page; the run calls it with the input of the page after it has written the page data. */
export interface ClassicPageWriter {
  /**
   * Renders and replaces the page atomically: as `CLASSIC` with a link to the new page when the new page is written
   * beside it (`besideNewPage`), else as `index.html`. An IoError where the page cannot be written.
   */
  write(outputDir: string, input: PageInput, besideNewPage: boolean): void;
}

/** The new page built by `npm run build` in `web/`; the Java build packs it into the jar as `/web/index.html`. */
const TEMPLATE = new URL("../../../web/build/index.html", import.meta.url);

/**
 * The template of the new page, null where this build has none (no web build): then the run writes no new page and
 * the classic page is `index.html`.
 */
export function newPageTemplate(): string | null {
  try {
    return Deno.readTextFileSync(TEMPLATE);
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) return null;
    throw e;
  }
}

/** The classic page writer of this build: `PageWriter.write`. */
export const CLASSIC_WRITER: ClassicPageWriter = { write };
