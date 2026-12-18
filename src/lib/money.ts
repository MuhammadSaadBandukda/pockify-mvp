/**
 * Integer PKR currency utilities.
 * Never use floating-point arithmetic for prices, shipping fees, or order totals.
 */

export function formatPkr(amountPkr: number): string {
  const safeInt = Math.trunc(amountPkr);
  return `PKR ${safeInt.toLocaleString("en-PK")}`;
}

/**
 * Returns the authoritative selling price in PKR.
 * Per MVP spec: compareAtPricePkr is the optional sale price when strictly < regular price.
 */
export function getEffectivePricePkr(
  regularPricePkr: number,
  compareAtPricePkr?: number | null
): number {
  if (
    typeof compareAtPricePkr === "number" &&
    Number.isInteger(compareAtPricePkr) &&
    compareAtPricePkr > 0 &&
    compareAtPricePkr < regularPricePkr
  ) {
    return compareAtPricePkr;
  }
  return regularPricePkr;
}
