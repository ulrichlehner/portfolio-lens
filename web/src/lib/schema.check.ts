// Type-level check that this page's PageData agrees with the types generated from the page data schema
// (job/src/data/page_data.ts): wherever both describe a field, the page's type must fit the schema's.
// svelte-check (npm run check) fails when they drift apart.

import type { PageData as SchemaPageData } from '../../../job/src/data/page_data';
import type { PageData } from './data';

// Each member of a union on the page's side must agree with the schema's object or array member. A field the page
// marks optional may still be required by the schema: the page only tolerates its absence.
type Agrees<W, G> = unknown extends G
  ? true
  : W extends readonly (infer WI)[]
    ? [Extract<G, readonly unknown[]>] extends [readonly (infer GI)[]]
      ? Agrees<WI, GI>
      : false
    : W extends object
      ? [Exclude<Extract<G, object>, readonly unknown[]>] extends [infer GO]
        ? [GO] extends [never]
          ? false
          : [{ [K in keyof W & keyof GO]-?: Agrees<Exclude<W[K], undefined>, GO[K]> }[keyof W & keyof GO]] extends [true]
            ? true
            : false
        : false
      : [W] extends [G]
        ? true
        : false;

type Expect<T extends true> = T;

export type PageDataAgreesWithSchema = Expect<Agrees<PageData, SchemaPageData>>;
