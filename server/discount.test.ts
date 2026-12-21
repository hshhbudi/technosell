import { describe, expect, it } from "vitest";
import {
  applyDiscount,
  isValidDiscountPercent,
  normalizeDiscountPercent,
} from "@shared/discount";
import { publicProduct, setResellerDiscount } from "./resellerApi";
import type { SupplierProduct } from "../drizzle/schema";

describe("reseller discount math", () => {
  it("0% leaves the price unchanged", () => {
    expect(applyDiscount(4320, 0)).toEqual({
      originalCents: 4320,
      discountPercent: 0,
      discountCents: 0,
      finalCents: 4320,
    });
  });

  it("applies percent with round-half-up to the nearest cent", () => {
    // 4320 * 95% = 4104 exactly
    expect(applyDiscount(4320, 5).finalCents).toBe(4104);
    expect(applyDiscount(4320, 5).discountCents).toBe(216);
    // 999 * 90% = 899.1 -> 899
    expect(applyDiscount(999, 10).finalCents).toBe(899);
    // 1050 * 95% = 997.5 -> 998 (half up)
    expect(applyDiscount(1050, 5).finalCents).toBe(998);
    // 50% of 1 cent never becomes free
    expect(applyDiscount(1, 50).finalCents).toBe(1);
    expect(applyDiscount(10000, 50).finalCents).toBe(5000);
  });

  it("rejects invalid percents and normalizes them to 0", () => {
    for (const bad of [-1, 51, 100, 2.5, NaN, "5", null, undefined]) {
      expect(isValidDiscountPercent(bad)).toBe(false);
      expect(normalizeDiscountPercent(bad)).toBe(0);
      expect(applyDiscount(1000, bad as number).finalCents).toBe(1000);
    }
    for (const good of [0, 1, 5, 50]) {
      expect(isValidDiscountPercent(good)).toBe(true);
    }
  });

  it("setResellerDiscount rejects invalid percent before touching DB", async () => {
    await expect(setResellerDiscount(7, 51)).rejects.toThrow();
    await expect(setResellerDiscount(7, -5)).rejects.toThrow();
    await expect(setResellerDiscount(7, 2.5)).rejects.toThrow();
  });

  it("publicProduct shows discounted price plus original", () => {
    const p = {
      id: 42, name: "3850 UC", category: "شحن ألعاب", subcategory: "PUBG",
      storeSection: "الألعاب", sellingPriceCents: 4320, quantity: 3850,
      quantityValues: null, points: null, available: true, approved: true,
      enabled: true, imageUrl: null,
    } as unknown as SupplierProduct;
    const discounted = publicProduct(p, 5);
    expect(discounted.priceCents).toBe(4104);
    expect(discounted.originalPriceCents).toBe(4320);
    expect(discounted.discountPercent).toBe(5);
    const normal = publicProduct(p, 0);
    expect(normal.priceCents).toBe(4320);
    expect(normal.discountPercent).toBe(0);
  });
});
