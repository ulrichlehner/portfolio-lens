// Port of io.portfoliolens.Version: the version of the running build. A build that is not a release reports `dev`; the
// release build replaces it (`deno compile` with the version of the tag).

/** The version, or `dev` for a build outside a release. */
export const VERSION = "dev";

/** The user agent of every outgoing request: a product name, no personal data. */
export function userAgent(): string {
  return "PortfolioLens/" + VERSION;
}
