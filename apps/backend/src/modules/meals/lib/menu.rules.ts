/**
 * What a dish is listed at, at one outlet, before any offer or tax: the
 * outlet's own price when it set one, otherwise the catalog price.
 *
 * The ONE implementation here. Offers, tax and the cart all start from this
 * figure, so a second copy is exactly how two screens end up quoting the same
 * dish at two prices.
 */
export function effectiveListPriceMinor(
  basePriceMinor    : number,
  priceMinorOverride: number | null | undefined,
): number {
  return priceMinorOverride ?? basePriceMinor
}
