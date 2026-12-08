// The failure of a request or a read that Java reports as an IOException: a network error, a timeout, an answer that
// cannot be used. Callers that catch IOException in Java catch this class, and only this class, in TypeScript.
export class IoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IoError";
  }
}
