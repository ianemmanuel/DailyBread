import { describe, expect, it } from "vitest"
import { MAX_PRICED_ITEMS, menuItemIdsFrom } from "./menuPricing.service"

describe("menuItemIdsFrom", () => {
  it("reads one list or repeated parameters, once each", () => {
    expect(menuItemIdsFrom("a,b, a,")).toEqual(["a", "b"])
    expect(menuItemIdsFrom(["a", "b,c"])).toEqual(["a", "b", "c"])
  })
  it("absent or empty asks for the tax settings alone", () => {
    expect(menuItemIdsFrom(undefined)).toEqual([])
    expect(menuItemIdsFrom("")).toEqual([])
  })
  it("refuses anything else, and more than a page", () => {
    expect(() => menuItemIdsFrom({ a: "b" })).toThrow(expect.objectContaining({ code: "INVALID_FIELD" }))
    const many = Array.from({ length: MAX_PRICED_ITEMS + 1 }, (_, i) => `i${i}`).join(",")
    expect(() => menuItemIdsFrom(many)).toThrow(expect.objectContaining({ code: "TOO_MANY_ITEMS" }))
  })
})
