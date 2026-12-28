/*
 * How one outlet sells a dish: at which price, and whether it is sold out.
 * The Go backend writes these columns and decides what they may hold (its
 * docs/catalogue.md); this only reads them, exactly as it does. The price cases
 * both backends must agree on are testdata/prices.json, the same file there.
 */

/** How an outlet prices a dish. At most one is set; none is the dish's own price. */
export interface OutletPriceRule {
  /** A price of the outlet's own. */
  priceMinorOverride  : number | null
  /** So much more, or less, than the dish's price. */
  priceAdjustmentMinor: number | null
  /** The same, in basis points of it. */
  priceAdjustmentBps  : number | null
}

/** The Prisma select behind OutletPriceRule. */
export const OUTLET_PRICE_SELECT = { priceMinorOverride: true, priceAdjustmentMinor: true, priceAdjustmentBps: true } as const

const WHOLE_BPS = 10_000

/**
 * What a dish is listed at, at one outlet, before any offer or tax. A
 * percentage is rounded half up to the smallest unit of the currency.
 *
 * The ONE implementation here. Offers, tax and the cart all start from this
 * figure, so a second copy is exactly how two screens end up quoting the same
 * dish at two prices.
 */
export function effectiveListPriceMinor(basePriceMinor: number, rule: OutletPriceRule): number {
  if (rule.priceMinorOverride !== null) return rule.priceMinorOverride
  if (rule.priceAdjustmentMinor !== null) return basePriceMinor + rule.priceAdjustmentMinor
  if (rule.priceAdjustmentBps !== null) {
    // Whole numbers until the one division, so no unit is lost on a large price.
    return Math.floor((basePriceMinor * (WHOLE_BPS + rule.priceAdjustmentBps) + WHOLE_BPS / 2) / WHOLE_BPS)
  }
  return basePriceMinor
}

/** Whether an outlet has a dish: not sold out, or its time to be back has come
 *  (nothing runs to switch it back on). */
export function isInStock(meal: { isAvailable: boolean; soldOutUntil: Date | null }, now: Date): boolean {
  return meal.isAvailable || (meal.soldOutUntil !== null && meal.soldOutUntil <= now)
}

/** The same, as a filter. */
export function inStockWhere(now: Date) {
  return { OR: [{ isAvailable: true }, { soldOutUntil: { lte: now } }] }
}
