// Port of io.portfoliolens.job.ExitStatus: exit statuses of the CLI, following the BSD sysexits convention.
import type { PpException } from "../source/pp_exception.ts";

/** Success, a skipped run, or another run is active. */
export const OK = 0;
/** Wrong command-line usage or configuration. */
export const CONFIG = 64;
/** Portfolio Performance is not reachable, rejects the token, or is incompatible. */
export const UNAVAILABLE = 69;
/** An unexpected internal error. */
export const SOFTWARE = 70;
/** The output or cache directory cannot be written. */
export const CANT_CREATE = 73;
/**
 * Portfolio Performance answers, but the file to read is not open or not enabled for the REST API. A temporary state: a
 * host may wait and retry without a time limit.
 */
export const TEMPFAIL = 75;

/** The exit status for a failure to read from Portfolio Performance. */
export function of(e: PpException): number {
  return e.kind === "FILE_NOT_OPEN" ? TEMPFAIL : UNAVAILABLE;
}
