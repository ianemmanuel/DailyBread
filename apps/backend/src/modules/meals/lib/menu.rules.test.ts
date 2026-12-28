import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import { effectiveListPriceMinor, isInStock, type OutletPriceRule } from "./menu.rules"

interface Case {
  name: string; basePriceMinor: number; listPriceMinor: number | null
  rule: { mode: "INHERITED" | "EXACT" | "FIXED" | "PERCENTAGE"; amountMinor: number | null; bps: number | null }
}
const cases = JSON.parse(readFileSync(new URL("./testdata/prices.json", import.meta.url), "utf8")) as Case[]

const columns = ({ mode, amountMinor, bps }: Case["rule"]): OutletPriceRule => ({
  priceMinorOverride  : mode === "EXACT" ? amountMinor : null,
  priceAdjustmentMinor: mode === "FIXED" ? amountMinor : null,
  priceAdjustmentBps  : mode === "PERCENTAGE" ? bps : null,
})

describe("effectiveListPriceMinor, on the cases it shares with the Go backend", () => {
  // null is a price Go refuses to save, so there is nothing to agree on.
  const priced = cases.filter((c) => c.listPriceMinor !== null)
  it("has them", () => expect(priced.length).toBeGreaterThan(10))
  it.each(priced)("$name", (c) => {
    expect(effectiveListPriceMinor(c.basePriceMinor, columns(c.rule))).toBe(c.listPriceMinor)
  })
})

describe("isInStock", () => {
  const now = new Date("2027-01-01T12:00:00Z")
  const at = (iso: string) => new Date(iso)
  it("is sold out until someone says, or until its time", () => {
    expect(isInStock({ isAvailable: true, soldOutUntil: null }, now)).toBe(true)
    expect(isInStock({ isAvailable: false, soldOutUntil: null }, now)).toBe(false)
    expect(isInStock({ isAvailable: false, soldOutUntil: at("2027-01-01T12:00:01Z") }, now)).toBe(false)
    expect(isInStock({ isAvailable: false, soldOutUntil: at("2027-01-01T12:00:00Z") }, now)).toBe(true)
  })
})
