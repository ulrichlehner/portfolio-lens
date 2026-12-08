// The failure of a request or a read that Java reports as an IOException: a network error, a timeout, an answer that
// cannot be used. Callers that catch IOException in Java catch this class, and only this class, in TypeScript.
export class IoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IoError";
  }
}

/** java.io.InterruptedIOException: a call that was waiting was stopped from outside, for example by `stop` of a service. */
export class InterruptedIoError extends IoError {
  constructor() {
    super("interrupted");
    this.name = "InterruptedIoError";
  }
}
