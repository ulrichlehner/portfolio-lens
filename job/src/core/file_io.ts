// The file failures of the Java code as errors of this port: every failure of a file call is an IoError (Java's checked
// and security exceptions), a missing file or path a NoSuchFile (java.nio.file.NoSuchFileException).
import { IoError } from "../http/io_error.ts";

/** java.nio.file.NoSuchFileException: the file or a part of its path is not there. */
export class NoSuchFile extends IoError {
  constructor() {
    super("no such file");
    this.name = "NoSuchFile";
  }
}

/** Runs a file call; every failure is an IoError, a missing file a NoSuchFile. */
export function io<T>(call: () => T): T {
  try {
    return call();
  } catch (e) {
    if (e instanceof IoError) throw e;
    if (e instanceof Deno.errors.NotFound) throw new NoSuchFile();
    throw new IoError("file operation failed");
  }
}

/** Files.isRegularFile. */
export function isFile(path: string): boolean {
  try {
    return Deno.statSync(path).isFile;
  } catch {
    return false;
  }
}
