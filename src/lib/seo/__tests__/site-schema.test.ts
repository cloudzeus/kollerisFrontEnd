import { describe, expect, it } from "vitest";
import { featuredProductsJsonLd, siteJsonLd } from "@/lib/seo/structured-data";

const card = {
  name: "Tool",
  sku: "X1",
  slug: "tool-x1",
  image: null,
  brandName: null,
  grossPrice: 10,
};

function availabilityOf(extra: { inStock: boolean; supplierAvailable?: boolean | null }) {
  const ld = featuredProductsJsonLd([{ ...card, ...extra }], "el");
  return ld!.itemListElement[0].item.offers.availability;
}

describe("homepage product list availability", () => {
  it("matches the product page: stock and supplier items are in stock", () => {
    expect(availabilityOf({ inStock: true })).toBe("https://schema.org/InStock");
    expect(availabilityOf({ inStock: false, supplierAvailable: true })).toBe(
      "https://schema.org/InStock",
    );
  });

  it("keeps on-request items out of stock, as the feed does", () => {
    expect(availabilityOf({ inStock: false, supplierAvailable: false })).toBe(
      "https://schema.org/OutOfStock",
    );
    expect(availabilityOf({ inStock: false })).toBe("https://schema.org/OutOfStock");
  });
});

describe("shop entity", () => {
  it("names a logo on the shop's own origin", () => {
    const shop = siteJsonLd("el")["@graph"][0] as { logo?: string };
    expect(shop.logo).toMatch(/^https?:\/\/[^/]+\/brand\/kolleris-lockup-on-white\.svg$/);
  });
});
