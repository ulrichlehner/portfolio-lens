// Port of io.portfoliolens.job.AtomicFiles: replaces files so that a reader sees either the old or the new content,
// never a part. The content is written to a private temporary file of the same directory, which then takes the place of
// the target in one rename; a rename is atomic within one directory, so there is no fallback.
import { basename, dirname, isAbsolute, join } from "node:path";
import { io } from "../core/file_io.ts";

/** Writes the content to the target; the directory is created where it does not exist. An IoError where it fails. */
export function write(target: string, content: Uint8Array): void {
  const absolute = isAbsolute(target) ? target : join(Deno.cwd(), target);
  const directory = dirname(absolute);
  io(() => Deno.mkdirSync(directory, { recursive: true }));
  const temporary = io(() =>
    Deno.makeTempFileSync({ dir: directory, prefix: "." + basename(absolute), suffix: ".tmp" })
  );
  try {
    io(() => Deno.writeFileSync(temporary, content));
    io(() => Deno.renameSync(temporary, absolute));
  } finally {
    try {
      Deno.removeSync(temporary);
    } catch {
      // gone after the rename, which is the usual case
    }
  }
}
