import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import type { PriceRule } from "@/lib/queries/menu"
import { KES } from "@/test/menu-fixtures"
import { describePrice, listPrice, priceDraft, priceRule, samePrice } from "./pricing"

/** The cases both backends are held to. */
const cases = JSON.parse(readFileSync(new URL("../../../backend/src/modules/meals/lib/testdata/prices.json", import.meta.url), "utf8")) as
  { name: string; basePriceMinor: number; rule: PriceRule; listPriceMinor: number | null }[]

describe("how an outlet prices an item", () => {
  it.each(cases)("$name", ({ basePriceMinor, rule, listPriceMinor }) => {
    expect(listPrice(basePriceMinor, rule)).toBe(listPriceMinor)
    // What is shown of a rule is typed back as the same rule.
    expect(samePrice(priceRule(priceDraft(rule, KES), KES)!, rule)).toBe(true)
  })

  it.each(["", "abc", "0", "-5", "1.234"])("a percentage of %j is none", (value) => {
    expect(priceRule({ mode: "PERCENTAGE", value, less: false }, KES)).toBeNull()
  })
  it("cannot take everything off, and may more than double", () => {
    expect(priceRule({ mode: "PERCENTAGE", value: "100", less: true }, KES)).toBeNull()
    expect(priceRule({ mode: "PERCENTAGE", value: "150", less: false }, KES)).toEqual({ mode: "PERCENTAGE", bps: 15000 })
  })
  it("reads back in words", () => {
    expect(describePrice({ mode: "PERCENTAGE", bps: -1250 }, KES)).toBe("12.5% less than the main price")
  })
})
