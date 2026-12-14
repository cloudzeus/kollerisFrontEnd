import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/catalog/queries", () => ({
  getCatalogueStats: async () => ({ products: 1, inStock: 1, brands: 1, categories: 1, subcategories: 1 }),
}));

import { GET } from "@/app/llms.txt/route";

afterEach(() => vi.unstubAllEnvs());

describe("llms.txt agent API section", () => {
  it("is left out while the API has no keys and answers 503", async () => {
    vi.stubEnv("ACP_API_KEYS", "");
    const text = await (await GET()).text();
    expect(text).not.toContain("/api/acp/");
    expect(text).toContain("## Catalogue");
  });

  it("is listed once keys are configured", async () => {
    vi.stubEnv("ACP_API_KEYS", "k1:tester");
    const text = await (await GET()).text();
    expect(text).toContain("/api/acp/products");
    expect(text).toContain("/api/acp/basket");
  });
});
