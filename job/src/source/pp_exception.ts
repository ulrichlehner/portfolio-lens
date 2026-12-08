// Port of io.portfoliolens.source.PpException: a failure to read from Portfolio Performance. The message is safe to
// print: it never contains the token, response bodies or portfolio data.

export type PpExceptionKind =
  /** No connection: PP not running or REST API disabled. */
  | "UNREACHABLE"
  /** The token was rejected (401). */
  | "UNAUTHORIZED"
  /** PP refused the request (403), for example a non-loopback Host header. */
  | "FORBIDDEN"
  /** Unknown file or unknown endpoint (404). */
  | "NOT_FOUND"
  /** The file is not open or not enabled in PP: 409 file-not-open, the configured file is missing, or no file. */
  | "FILE_NOT_OPEN"
  /** The alias matches several files (409 ambiguous-alias). */
  | "AMBIGUOUS_ALIAS"
  /** Several files are enabled and none is configured. */
  | "FILE_SELECTION"
  /** The API version is not 1.x. */
  | "INCOMPATIBLE"
  /** A response is not valid JSON or lacks a required field. */
  | "MALFORMED"
  /** Any other HTTP status. */
  | "HTTP_ERROR";

export class PpException extends Error {
  constructor(readonly kind: PpExceptionKind, message: string) {
    super(message);
    this.name = "PpException";
  }
}
