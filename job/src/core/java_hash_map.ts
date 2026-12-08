// The order in which a java.util.HashMap hands out its entries. Where Java iterates a HashMap and the order reaches a
// file, the file of this port has the same order. The table has 16 buckets and doubles while the entries exceed three
// quarters of it; a key goes to the bucket of its spread hash, the entries of one bucket keep the order in which they
// were put. (A bucket of many entries that Java turns into a tree is not modelled.)

/** String.hashCode. */
export function stringHashCode(text: string): number {
  let hash = 0;
  for (let index = 0; index < text.length; index++) hash = (Math.imul(hash, 31) + text.charCodeAt(index)) | 0;
  return hash;
}

/** The positions of the keys in the order of HashMap iteration; `hashes` are the hash codes in the order of the puts. */
export function hashMapOrderOfHashes(hashes: readonly number[]): number[] {
  let buckets = 16;
  while (hashes.length > buckets * 0.75) buckets *= 2;
  const bucketOf = (hash: number) => (hash ^ (hash >>> 16)) & (buckets - 1);
  // the sort is stable: entries of one bucket stay in the order of the put
  return hashes.map((hash, index) => ({ bucket: bucketOf(hash), index }))
    .sort((a, b) => a.bucket - b.bucket || a.index - b.index).map((item) => item.index);
}

/** The keys in the order of HashMap iteration; `keys` is in the order the entries were put. */
export function hashMapOrder(keys: readonly string[]): string[] {
  return hashMapOrderOfHashes(keys.map(stringHashCode)).map((index) => keys[index]);
}

/** `Map.hashCode` of a map of strings: the sum of `key.hashCode() ^ value.hashCode()` over its entries. */
export function stringMapHashCode(map: Readonly<Record<string, string>>): number {
  let hash = 0;
  for (const [name, value] of Object.entries(map)) hash = (hash + (stringHashCode(name) ^ stringHashCode(value))) | 0;
  return hash;
}

/** `hashCode` of a Java record from the hash codes of its components: `31 * h + c`, starting at 0. */
export function recordHashCode(...components: readonly number[]): number {
  let hash = 0;
  for (const component of components) hash = (Math.imul(hash, 31) + component) | 0;
  return hash;
}
