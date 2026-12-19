import { describe, expect, it } from "vitest"

import { defaultReachFor, reachesFor } from "./reaches"

describe("hero promotion reaches by tier", () => {
  it("offers a global admin every reach, widest first", () => {
    expect(reachesFor("GLOBAL")).toEqual(["GLOBAL", "COUNTRY", "MARKET"])
    expect(defaultReachFor("GLOBAL")).toBe("GLOBAL")
  })

  it("offers a country admin their country or one of its markets", () => {
    expect(reachesFor("COUNTRY")).toEqual(["COUNTRY", "MARKET"])
    expect(defaultReachFor("COUNTRY")).toBe("COUNTRY")
  })

  it("offers a market admin its own market only — never a country or global reach", () => {
    expect(reachesFor("MARKET")).toEqual(["MARKET"])
    expect(defaultReachFor("MARKET")).toBe("MARKET")
  })

  it("offers no scope, or a retired tier, nothing", () => {
    expect(reachesFor("NONE")).toEqual([])
    expect(reachesFor("CITY" as never)).toEqual([])
  })
})
