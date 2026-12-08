// java.io.DataOutputStream and DataInputStream over a byte array, for the cache files that Java writes with them:
// big-endian integers, one-byte booleans and `writeUTF` text (modified UTF-8 with a two-byte length: U+0000 is two bytes
// and a character beyond the basic plane is two three-byte surrogates). A read beyond the end is an IoError (Java's
// EOFException), as is text that is not well formed (UTFDataFormatException).
import { IoError } from "../http/io_error.ts";

const bad = () => new IoError("unusable stream");

/** DataOutputStream over a growing buffer. */
export class DataOut {
  #chunks: Uint8Array[] = [];
  size = 0;

  int(value: number): void {
    const bytes = new Uint8Array(4);
    new DataView(bytes.buffer).setInt32(0, value);
    this.raw(bytes);
  }

  boolean(value: boolean): void {
    this.raw(Uint8Array.of(value ? 1 : 0));
  }

  /** writeUTF: an IoError where the text needs more than 65535 bytes. */
  utf(value: string): void {
    const bytes: number[] = [];
    for (let index = 0; index < value.length; index++) {
      const c = value.charCodeAt(index);
      if (c >= 0x0001 && c <= 0x007f) bytes.push(c);
      else if (c > 0x07ff) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      else bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    }
    if (bytes.length > 65535) throw bad();
    this.raw(Uint8Array.of(bytes.length >> 8, bytes.length & 0xff, ...bytes));
  }

  raw(bytes: Uint8Array): void {
    this.#chunks.push(bytes);
    this.size += bytes.length;
  }

  bytes(): Uint8Array {
    const all = new Uint8Array(this.size);
    let at = 0;
    for (const chunk of this.#chunks) {
      all.set(chunk, at);
      at += chunk.length;
    }
    return all;
  }
}

/** DataInputStream over a byte array. */
export class DataIn {
  #at = 0;
  constructor(readonly bytes: Uint8Array) {}

  #byte(): number {
    if (this.#at >= this.bytes.length) throw bad();
    return this.bytes[this.#at++];
  }

  int(): number {
    if (this.#at + 4 > this.bytes.length) throw bad();
    const value = new DataView(this.bytes.buffer, this.bytes.byteOffset + this.#at, 4).getInt32(0);
    this.#at += 4;
    return value;
  }

  boolean(): boolean {
    return this.#byte() !== 0;
  }

  /** readUTF. */
  utf(): string {
    const size = (this.#byte() << 8) | this.#byte();
    if (this.#at + size > this.bytes.length) throw bad();
    const end = this.#at + size;
    let text = "";
    while (this.#at < end) {
      const a = this.bytes[this.#at++];
      const kind = a >> 4;
      if (kind <= 7) text += String.fromCharCode(a);
      else if (kind === 12 || kind === 13) {
        if (this.#at >= end) throw bad();
        const b = this.bytes[this.#at++];
        if ((b & 0xc0) !== 0x80) throw bad();
        text += String.fromCharCode(((a & 0x1f) << 6) | (b & 0x3f));
      } else if (kind === 14) {
        if (this.#at + 1 >= end) throw bad();
        const b = this.bytes[this.#at++];
        const c = this.bytes[this.#at++];
        if ((b & 0xc0) !== 0x80 || (c & 0xc0) !== 0x80) throw bad();
        text += String.fromCharCode(((a & 0x0f) << 12) | ((b & 0x3f) << 6) | (c & 0x3f));
      } else throw bad();
    }
    return text;
  }

  available(): number {
    return this.bytes.length - this.#at;
  }
}
