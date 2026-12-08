// The order in which a java.util.HashMap with text keys hands out its entries. Where Java iterates a HashMap and the
// order reaches a file, the file of this port has the same order. The table has 16 buckets and doubles while the entries
// exceed three quarters of it; a key goes to the bucket of its spread hash, the entries of one bucket keep the order in
// which they were put. (A bucket of many entries that Java turns into a tree is not modelled.)

/** String.hashCode. */
function hashCode(text: string): number {
  let hash = 0;
  for (let index = 0; index < text.length; index++) hash = (Math.imul(hash, 31) + text.charCodeAt(index)) | 0;
  return hash;
}

/** The keys in the order of HashMap iteration; `keys` is in the order the entries were put. */
export function hashMapOrder(keys: readonly string[]): string[] {
  let buckets = 16;
  while (keys.length > buckets * 0.75) buckets *= 2;
  const bucketOf = (key: string) => {
    const hash = hashCode(key);
    return (hash ^ (hash >>> 16)) & (buckets - 1);
  };
  // the sort is stable: entries of one bucket stay in the order of the put
  return keys.map((key, index) => ({ key, bucket: bucketOf(key), index }))
    .sort((a, b) => a.bucket - b.bucket || a.index - b.index).map((item) => item.key);
}
