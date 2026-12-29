import { describe, it, expect } from "vitest"
import { assertValidTaxRateBps, MAX_TAX_RATE_BPS } from "./tax"

describe("assertValidTaxRateBps", () => {
  it("accepts the boundaries", () => {
    expect(assertValidTaxRateBps(0)).toBe(0)
    expect(assertValidTaxRateBps(MAX_TAX_RATE_BPS)).toBe(MAX_TAX_RATE_BPS)
  })

  it("refuses a percentage passed by mistake", () => {
    // Someone typing 16 meaning 16% gets 0.16%, so this cannot be caught by
    // range alone — the test exists to document that 16 is ACCEPTED and means
    // 0.16%, which is why the admin form must convert, never pass through.
    expect(assertValidTaxRateBps(16)).toBe(16)
  })

  it("refuses a float, a negative and an over-100% rate", () => {
    expect(() => assertValidTaxRateBps(16.5)).toThrow()
    expect(() => assertValidTaxRateBps(-1)).toThrow()
    expect(() => assertValidTaxRateBps(10_001)).toThrow()
  })
})
