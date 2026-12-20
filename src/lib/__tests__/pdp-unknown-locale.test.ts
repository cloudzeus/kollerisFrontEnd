import { beforeEach, describe, expect, it, vi } from "vitest";

const findFirst = vi.hoisted(() => vi.fn());
vi.mock("next-intl/server", () => ({ getTranslations: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { product: { findFirst } } }));

import { getProductBySlug } from "@/lib/catalog/pdp";
import type { Locale } from "@/i18n/routing";

describe("getProductBySlug με άγνωστη γλώσσα", () => {
  beforeEach(() => findFirst.mockReset().mockResolvedValue(null));

  // `/api/proion/<slug>` φτάνει στο `[locale]` ως locale = "api".
  it.each(["api", "feeds", "wp-login.php"])("«%s»: null, χωρίς query", async (locale) => {
    expect(await getProductBySlug("x", locale as Locale)).toBeNull();
    expect(findFirst).not.toHaveBeenCalled();
  });

  it.each(["el", "en", "it"] as const)("«%s»: ρωτά κανονικά τη βάση", async (locale) => {
    await getProductBySlug("x", locale);
    expect(findFirst).toHaveBeenCalledOnce();
  });
});
