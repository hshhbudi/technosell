/**
 * خصم الوكلاء (reseller discount).
 *
 * لكل حساب عميل/وكيل نسبة خصم يحددها المالك (0–50%). تُطبق على سعر
 * المتجر في الـAPI وفي الموقع للعميل المسجل، والسعر النهائي يُحسب دائمًا
 * في الخادم — الواجهة تعرض فقط.
 *
 * التقريب: لأقرب سنت (round half up)، وبحد أدنى سنت واحد لأي سعر موجب،
 * حتى لا يصبح الطلب مجانيًا بالتقريب.
 */

export const MAX_DISCOUNT_PERCENT = 50;

export function isValidDiscountPercent(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= MAX_DISCOUNT_PERCENT
  );
}

/** نسبة آمنة من أي مصدر: غير الصالحة تصبح 0 (لا خصم). */
export function normalizeDiscountPercent(value: unknown): number {
  return isValidDiscountPercent(value) ? value : 0;
}

export interface DiscountedPrice {
  originalCents: number;
  discountPercent: number;
  discountCents: number;
  finalCents: number;
}

export function applyDiscount(
  originalCents: number,
  discountPercent: number
): DiscountedPrice {
  const percent = normalizeDiscountPercent(discountPercent);
  const original = Math.max(0, Math.round(originalCents));
  if (percent === 0 || original === 0) {
    return {
      originalCents: original,
      discountPercent: percent,
      discountCents: 0,
      finalCents: original,
    };
  }
  const finalCents = Math.max(
    1,
    Math.round((original * (100 - percent)) / 100)
  );
  return {
    originalCents: original,
    discountPercent: percent,
    discountCents: original - finalCents,
    finalCents,
  };
}
