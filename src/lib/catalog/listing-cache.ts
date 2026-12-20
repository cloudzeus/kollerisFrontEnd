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
  /* Πίσω στις 300, με μέτρηση αυτή τη φορά.

     Το ανεβάσαμε στις 1000 με την υπόθεση ότι ένας crawler που περπατά
     σελιδοποίηση σπαταλά τις θέσεις. Τα νούμερα της 20/12/2026 την έκοψαν:
     `[health]` έδειξε 85 εγγραφές / 85 αστοχίες, 245 / 246 — ένα προς ένα,
     και `0 evicted`. Δηλαδή ούτε οι 300 θέσεις δεν γέμισαν ποτέ, και κανένα
     κλειδί δεν ζητήθηκε δεύτερη φορά μέσα στα πέντε λεπτά.

     Με μοναδικά κλειδιά το μεγαλύτερο όριο είναι καθαρή ζημιά: το TtlCache
     πετάει ληγμένη εγγραφή μόνο όταν ΞΑΝΑΖΗΤΗΘΕΙ το ίδιο κλειδί, που εδώ δεν
     συμβαίνει ποτέ, οπότε το cache γεμίζει μέχρι το όριο με νεκρά δεδομένα και
     τα κρατά. 300 θέσεις = περίπου 30 MB στη χειρότερη· 1000 = τριπλάσιο βάρος
     για μηδέν hit.

     Το cache μένει γιατί εξυπηρετεί τον αληθινό κόσμο, που όντως ξαναζητά την
     ίδια σελίδα, και γιατί το single-flight μοιράζει μία φόρτωση σε ταυτόχρονα
     αιτήματα. Αν κάποτε το `evicted` αρχίσει να τρέχει, ΤΟΤΕ συζητάμε νούμερο. */
  holder[KEY] ??= new TtlCache<Listing>({ maxEntries: 300, ttlMs: 300_000 });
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
