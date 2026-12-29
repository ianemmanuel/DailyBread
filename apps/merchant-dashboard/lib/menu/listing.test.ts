import { describe, expect, it } from "vitest"
import { customerState, whyHidden } from "./listing"

const on = { blockers: [], serving: { now: true, until: null, nextAt: null }, missing: [], isAvailable: true, soldOutUntil: null }
const zone = "Africa/Nairobi"

describe("what customers see of an item at an outlet", () => {
  it("names every reason it is hidden, and never drops one it does not know", () => {
    expect(whyHidden(["NOT_ON_MENU", "DISH_DRAFT"])).toEqual(["it is a draft: put it on the menu first", "it is on none of the menus published here"])
    expect(whyHidden(["SOMETHING_NEW"])).toEqual(["DailyBread is holding it back"])
  })

  it("tells hidden, shown and selling apart", () => {
    expect(customerState(on, zone)).toEqual({ kind: "selling", text: "Customers see it." })
    expect(customerState({ ...on, blockers: ["DISH_ARCHIVED"], serving: null }, zone).kind).toBe("hidden")
    expect(customerState({ ...on, isAvailable: false }, zone)).toEqual({ kind: "shown", text: "Customers see it as sold out." })
    expect(customerState({ ...on, missing: ["Size"] }, zone).kind).toBe("shown")
    const later = customerState({ ...on, serving: { now: false, until: null, nextAt: "2027-01-02T09:00:00.000Z" } }, zone)
    expect(later.kind).toBe("shown")
    expect(later.text).toContain("12:00")
  })
})
