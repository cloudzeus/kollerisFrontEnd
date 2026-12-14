import { isFromSupplier } from "@/lib/catalog/availability";
import { absoluteUrl, siteOrigin } from "@/lib/seo/urls";
import type { Locale } from "@/i18n/routing";

/**
 * Structured data for the whole site.
 *
 * The product schema on the product page already tells a machine what one item
 * is. What was missing is what the *shop* is: who runs it, where it is, how to
 * search it. A search engine builds a knowledge panel from that, and a language
 * model answering "where can I buy Milwaukee tools in Piraeus" has nothing to
 * quote without it.
 *
 * Written from the same constants the pages use rather than restated, so the
 * phone number in a knowledge panel cannot drift from the one in the footer.
 */

/** The shop. Kept here because three surfaces need the same facts. */
export const SHOP = {
  name: "Kolleris",
  /**
   * Η επωνυμία όπως είναι εγγεγραμμένη — η ίδια που τυπώνει το υποσέλιδο και
   * κάθε παραστατικό. Έλεγε «ΚΟΛΛΕΡΗΣ», δηλαδή το JSON-LD δήλωνε άλλη
   * επωνυμία από αυτή που διαβάζει ο επισκέπτης.
   */
  legalName: "ΑΦΟΙ ΚΟΛΛΕΡΗ ΙΚΕ",
  /** ΑΦΜ και ΓΕΜΗ: υποσέλιδο και JSON-LD από μία πηγή. */
  vat: "099095556",
  gemi: "44598907000",
  phone: "+302104111355",
  /** Το ίδιο νούμερο όπως τυπώνεται· το `phone` είναι το E.164 για το tel:. */
  phoneDisplay: "+30 210 411 13 55",
  email: "info@kolleris.com",
  street: "Κ. Μαυρομιχάλη 4",
  city: "Πειραιάς",
  postcode: "18545",
  country: "GR",
  lat: 37.949726,
  lon: 23.642506,
  // 1978 everywhere a visitor can see it — the footer, /etaireia, /brands, the
  // copywriter's own prompt. This said 1980, which is the one number a machine
  // reads for business identity, disagreeing with the seven a person reads.
  founded: "1978",
  /**
   * `sameAs` — the standard Schema.org way to say "this business and that
   * social profile are the same entity". The same four accounts as the
   * footer and Merchant Center's own "social profiles" panel, kept in one
   * place so the three cannot drift.
   */
  sameAs: [
    "https://www.facebook.com/kolleristools/",
    "https://www.instagram.com/kolleris_tools/",
    "https://www.tiktok.com/@kolleris_tools_official",
    "https://gr.linkedin.com/company/kolleris-bros-ike",
  ],
} as const;

/**
 * Organisation and site.
 *
 * `LocalBusiness` rather than plain `Organization`: there is a counter, an
 * address and opening hours, and "collect in two hours from Piraeus" is the
 * thing worth surfacing. A `SearchAction` lets a search engine offer the site's
 * own search box, and tells an agent the URL shape for a query rather than
 * leaving it to guess.
 */
export function siteJsonLd(locale: Locale) {
  const origin = siteOrigin();

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "HardwareStore",
        "@id": `${origin}/#shop`,
        name: SHOP.name,
        legalName: SHOP.legalName,
        url: absoluteUrl("/", locale),
        logo: `${origin}/brand/kolleris-lockup-on-white.svg`,
        telephone: SHOP.phone,
        email: SHOP.email,
        vatID: SHOP.vat,
        taxID: SHOP.vat,
        foundingDate: SHOP.founded,
        sameAs: SHOP.sameAs,
        priceRange: "€€",
        currenciesAccepted: "EUR",
        address: {
          "@type": "PostalAddress",
          streetAddress: SHOP.street,
          addressLocality: SHOP.city,
          postalCode: SHOP.postcode,
          addressCountry: SHOP.country,
        },
        geo: {
          "@type": "GeoCoordinates",
          latitude: SHOP.lat,
          longitude: SHOP.lon,
        },
        openingHoursSpecification: [
          {
            "@type": "OpeningHoursSpecification",
            dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
            opens: "08:00",
            closes: "16:30",
          },
        ],
      },
      {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        url: absoluteUrl("/", locale),
        name: SHOP.name,
        publisher: { "@id": `${origin}/#shop` },
        inLanguage: locale,
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${absoluteUrl("/anazitisi", locale)}?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };
}

/**
 * Μια σελίδα-λίστα, δηλωμένη ως λίστα.
 *
 * ── Τι έλειπε ──────────────────────────────────────────────────────────────
 *
 * Μετρημένο σε 16 σελίδες: μόνο η κατηγορία και το προϊόν είχαν δικό τους
 * structured data. Οι μάρκες, οι προσφορές, οι νέες αφίξεις, ο πλήρης
 * κατάλογος και το blog έδιναν μόνο το καθολικό `HardwareStore` + `WebSite` —
 * δηλαδή έλεγαν ποιο είναι το κατάστημα και τίποτα για το τι δείχνει η
 * σελίδα. Για μια μηχανή, «η σελίδα των μαρκών» ήταν κείμενο χωρίς δομή.
 *
 * ── Γιατί έχει σημασία πέρα από το SEO ─────────────────────────────────────
 *
 * Ένα γλωσσικό μοντέλο που ρωτιέται «ποιες μάρκες έχει ο Κολλέρης» πρέπει να
 * παραθέσει κάτι. Με `ItemList` παίρνει δεκαοκτώ ονόματα με τις διευθύνσεις
 * τους· χωρίς αυτό, μαντεύει από το κείμενο ή δεν απαντά.
 *
 * ── Θέσεις, όχι μόνο ονόματα ───────────────────────────────────────────────
 *
 * Το `position` δεν είναι διακοσμητικό: δηλώνει ότι η σειρά έχει νόημα — και
 * εδώ έχει, γιατί οι λίστες είναι ταξινομημένες κατά πλήθος κωδικών ή κατά
 * ημερομηνία. Χωρίς αυτό η λίστα διαβάζεται ως σύνολο χωρίς σειρά.
 */
export function collectionJsonLd(
  input: {
    name: string;
    description?: string;
    path: string;
    items: Array<{ name: string; path: string }>;
  },
  locale: Locale,
) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: input.name,
    ...(input.description ? { description: input.description } : {}),
    url: absoluteUrl(input.path, locale),
    isPartOf: { "@id": `${siteOrigin()}/#website` },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: input.items.length,
      itemListElement: input.items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        url: absoluteUrl(item.path, locale),
      })),
    },
  };
}

/**
 * Μια σελίδα που ΛΕΕΙ κάτι, δηλωμένη ως τέτοια.
 *
 * `AboutPage` και `ContactPage` δεν είναι διακόσμηση: λένε σε μια μηχανή ότι
 * ΕΔΩ βρίσκεται η ταυτότητα και τα στοιχεία επικοινωνίας της επιχείρησης.
 * Χωρίς αυτά, ένα μοντέλο που ρωτιέται «πότε ιδρύθηκε ο Κολλέρης» ή «πού
 * είναι το κατάστημα» πρέπει να βγάλει άκρη από τρέχον κείμενο σελίδας.
 *
 * Το `mainEntity` δείχνει πίσω στο ίδιο `#shop` που δηλώνει το `siteJsonLd`,
 * αντί να ξαναγράφει τα στοιχεία: δύο αντίγραφα της διεύθυνσης αποκλίνουν την
 * πρώτη φορά που αλλάζει το ένα.
 */
export function infoPageJsonLd(
  type: "AboutPage" | "ContactPage",
  input: { name: string; description?: string; path: string },
  locale: Locale,
) {
  return {
    "@context": "https://schema.org",
    "@type": type,
    name: input.name,
    ...(input.description ? { description: input.description } : {}),
    url: absoluteUrl(input.path, locale),
    isPartOf: { "@id": `${siteOrigin()}/#website` },
    mainEntity: { "@id": `${siteOrigin()}/#shop` },
  };
}

/**
 * Το blog ως blog, και τα άρθρα του ως αναρτήσεις.
 *
 * Ένα `Blog` με `blogPost` δίνει σε μια μηχανή ημερομηνίες και τίτλους — δηλαδή
 * το ένα πράγμα που κάνει ένα άρθρο παραθέσιμο: πότε γράφτηκε. Χωρίς αυτό ένα
 * μοντέλο δεν ξεχωρίζει έναν οδηγό του 2026 από έναν του 2019.
 */
export function blogJsonLd(
  input: {
    name: string;
    description?: string;
    path: string;
    posts: Array<{
      title: string;
      path: string;
      publishedAt?: Date | string | null;
    }>;
  },
  locale: Locale,
) {
  return {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: input.name,
    ...(input.description ? { description: input.description } : {}),
    url: absoluteUrl(input.path, locale),
    isPartOf: { "@id": `${siteOrigin()}/#website` },
    publisher: { "@id": `${siteOrigin()}/#shop` },
    blogPost: input.posts.map((post) => ({
      "@type": "BlogPosting",
      headline: post.title,
      url: absoluteUrl(post.path, locale),
      ...(post.publishedAt
        ? {
            datePublished: new Date(post.publishedAt)
              .toISOString()
              .slice(0, 10),
          }
        : {}),
      publisher: { "@id": `${siteOrigin()}/#shop` },
    })),
  };
}

/** Ο άνθρωπος που υπογράφει τους οδηγούς. Ένα όνομα με ρόλο είναι ό,τι ξεχωρίζει έναν οδηγό από κείμενο χωρίς ιδιοκτήτη. */
export const GUIDE_AUTHOR: Record<Locale, { name: string; jobTitle: string }> = {
  el: { name: "Δημήτρης Κολλέρης", jobTitle: "Ιδιοκτήτης" },
  en: { name: "Dimitris Kolleris", jobTitle: "Owner" },
  it: { name: "Dimitris Kolleris", jobTitle: "Titolare" },
};

/** Ένα άρθρο: ποιος το γράφει, πότε γράφτηκε και πότε άλλαξε. */
export function articleJsonLd(
  post: { title: string; description?: string | null; path: string; image?: string | null; publishedAt: string; updatedAt?: string | null },
  locale: Locale,
) {
  const origin = siteOrigin();
  const day = (d: string) => new Date(d).toISOString().slice(0, 10);
  const url = absoluteUrl(post.path, locale);
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    ...(post.description ? { description: post.description } : {}),
    ...(post.image ? { image: post.image } : {}),
    url,
    mainEntityOfPage: url,
    inLanguage: locale,
    datePublished: day(post.publishedAt),
    dateModified: day(post.updatedAt || post.publishedAt),
    author: {
      "@type": "Person",
      "@id": `${origin}/#dimitris-kolleris`,
      ...GUIDE_AUTHOR[locale],
      worksFor: { "@id": `${origin}/#shop` },
      url: absoluteUrl("/etaireia", locale),
    },
    publisher: { "@id": `${origin}/#shop` },
    isPartOf: { "@id": `${origin}/#website` },
  };
}

/**
 * Μια μάρκα ως οντότητα, και η σελίδα της ως λίστα των προϊόντων της.
 *
 * ── Γιατί `Brand` και όχι μόνο `CollectionPage` ────────────────────────────
 *
 * «BOSCH» είναι οντότητα που η μηχανή ήδη γνωρίζει. Το `Brand` με `sameAs`
 * προς τον επίσημο ιστότοπο του κατασκευαστή συνδέει ΑΥΤΗ τη σελίδα με ΕΚΕΙΝΗ
 * την οντότητα — αυτό είναι η διαφορά ανάμεσα στο «μια σελίδα που αναφέρει τη
 * λέξη Bosch» και «ο διανομέας της Bosch στον Πειραιά».
 */
export function brandPageJsonLd(
  input: {
    name: string;
    description?: string;
    slug: string;
    logo?: string | null;
    website?: string | null;
    products: Array<{ name: string; slug: string }>;
  },
  locale: Locale,
) {
  const path = `/brands/${input.slug}`;
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: input.name,
    ...(input.description ? { description: input.description } : {}),
    url: absoluteUrl(path, locale),
    isPartOf: { "@id": `${siteOrigin()}/#website` },
    about: {
      "@type": "Brand",
      name: input.name,
      ...(input.logo ? { logo: input.logo } : {}),
      ...(input.website ? { sameAs: [input.website] } : {}),
    },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: input.products.length,
      itemListElement: input.products.map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: product.name,
        url: absoluteUrl(`/proion/${product.slug}`, locale),
      })),
    },
  };
}

/**
 * A trail a machine can follow.
 *
 * The storefront shows breadcrumbs as text; this is the same trail said in a
 * way a crawler uses to draw the path under a search result, instead of the
 * bare URL it falls back to.
 */
export function breadcrumbJsonLd(
  trail: Array<{ name: string; path: string }>,
  locale: Locale,
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((step, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: step.name,
      item: absoluteUrl(step.path, locale),
    })),
  };
}

/**
 * The homepage's featured products as data: the price is the one the card shows.
 * No `aggregateRating`, because no reviews exist per product.
 */
export function featuredProductsJsonLd(
  products: Array<{
    name: string;
    sku: string;
    slug: string;
    image: string | null;
    brandName: string | null;
    grossPrice: number;
    inStock: boolean;
    supplierAvailable?: boolean | null;
  }>,
  locale: Locale,
) {
  if (products.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: products.map((product, index) => {
      const url = absoluteUrl(`/proion/${product.slug}`, locale);
      return {
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "Product",
          name: product.name,
          sku: product.sku,
          url,
          ...(product.image ? { image: product.image } : {}),
          ...(product.brandName ? { brand: { "@type": "Brand", name: product.brandName } } : {}),
          offers: {
            "@type": "Offer",
            url,
            price: product.grossPrice.toFixed(2),
            priceCurrency: "EUR",
            itemCondition: "https://schema.org/NewCondition",
            // Same rule as the product page and the Merchant feed: a supplier
            // item is buyable, so the list must not call it out of stock.
            availability:
              product.inStock || isFromSupplier(product)
                ? "https://schema.org/InStock"
                : "https://schema.org/OutOfStock",
          },
        },
      };
    }),
  };
}

/**
 * Πόσα χρόνια δουλεύει η επιχείρηση, σήμερα.
 *
 * ── Γιατί δεν γράφεται νούμερο ─────────────────────────────────────────────
 *
 * Το κατάστημα έγραφε «46 χρόνια» σε οκτώ σημεία και σε τρεις γλώσσες —
 * αρχική, blog, σελίδα προϊόντος, επικοινωνία, εταιρεία, φίλτρα. Το 2026 ο
 * σωστός αριθμός είναι 48: το κείμενο γράφτηκε το 2024 και γέρασε σιωπηλά,
 * παντού ταυτόχρονα. Η επόμενη Πρωτοχρονιά θα το ξαναχαλούσε.
 *
 * Το `founded` είναι ήδη γραμμένο μία φορά, στο `SHOP`, και το διαβάζει και το
 * structured data — οπότε ο αριθμός που λέει η σελίδα και ο αριθμός που
 * διαβάζει η μηχανή δεν μπορούν πια να διαφωνήσουν.
 */
export function yearsInBusiness(now: Date = new Date()): number {
  return now.getFullYear() - Number(SHOP.founded);
}
