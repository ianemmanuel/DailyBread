/*
 * What a tax rate may be, for the ERP's tax settings. Rates are BASIS POINTS,
 * integers: 1600 is 16%. What a rate does to a price is the Go backend's alone
 * (its internal/modules/tax).
 */

/** A statutory rate above this is a typo, not a jurisdiction. Purely a
 *  boundary guard, not a claim about any real tax system. */
export const MAX_TAX_RATE_BPS = 10_000

export function assertValidTaxRateBps(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new Error("A tax rate must be a whole number of basis points")
  }
  if (value < 0 || value > MAX_TAX_RATE_BPS) {
    throw new Error("A tax rate must be between 0 and 10000 basis points")
  }
  return value
}
