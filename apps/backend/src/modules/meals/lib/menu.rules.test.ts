import { describe, it, expect } from "vitest"
import { effectiveListPriceMinor } from "./menu.rules"

describe("effectiveListPriceMinor", () => {
  it("uses the catalog price when the outlet set none", () => {
    expect(effectiveListPriceMinor(10000, null)).toBe(10000)
    expect(effectiveListPriceMinor(10000, undefined)).toBe(10000)
  })

  it("uses the outlet's own price when it set one, higher or lower", () => {
    expect(effectiveListPriceMinor(10000, 12000)).toBe(12000)
    expect(effectiveListPriceMinor(10000, 8000)).toBe(8000)
  })
})
