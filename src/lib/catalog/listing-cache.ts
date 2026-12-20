import { TtlCache, type CacheStats } from "@/lib/server/ttl-cache";
import type { ProductCardData } from "@/lib/catalog/queries";

/**
 * The in-process cache of listing grids (see `getPlpData` in `plp.ts` for
 * why it exists and why it is not `unstable_cache`).
 *
 * Its own module, with no database import, so whatever changes the catalogue
 * can clear it without pulling in the listing code: the HDCtool feed after it
 * applies a delivery, and the campaign editor after it saves or deletes an
 * offer (a campaign decides what "Σε προσφορά" and an offer listing contain).
 * The TTL stays as the backstop for anything that changes without telling.
 *
 * On `globalThis`: each route is its own bundle, and the webhook route must
 * clear the same cache the listing pages read.
 */

export type Listing = { products: ProductCardData[]; total: number };

const KEY = Symbol.for("kolleris.listingCache");
type Holder = { [KEY]?: TtlCache<Listing> };

export function listingCache(): TtlCache<Listing> {
  const holder = globalThis as Holder;
  /* 1000, not the 300 it started at: the key holds the page as well as the
     facets, so a crawler walking 50 pages of 20 combinations needs 1000 slots
     before it stops evicting entries a person would have reused. The price is
     heap — about 100 MB at the worst case of 96 products in every entry, a
     tenth of what the container has — and `[health]` now prints the evictions
     so the number can be judged on evidence instead of raised again on a
     hunch. */
  holder[KEY] ??= new TtlCache<Listing>({ maxEntries: 1000, ttlMs: 300_000 });
  return holder[KEY];
}

export function clearListingCache(reason: string): void {
  const cache = (globalThis as Holder)[KEY];
  if (!cache) return;
  const entries = cache.size;
  cache.clear();
  console.log(`[listing-cache] cleared ${entries} entr${entries === 1 ? "y" : "ies"}: ${reason}`);
}

/** For `[health]`: is the cache being used, and is `maxEntries` too small? */
export function listingCacheStats(): CacheStats | null {
  return (globalThis as Holder)[KEY]?.stats ?? null;
}
