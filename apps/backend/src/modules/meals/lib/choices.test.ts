import { describe, it, expect } from "vitest"
import { canBeChosen, customerGroups as groupsAt, presentChoice as choiceAt, type SoldOutHere } from "./choices"

type Link = Parameters<typeof groupsAt>[0][number]
type Row = Parameters<typeof choiceAt>[0]

const out = (optionIds: string[] = [], addOnIds: string[] = []): SoldOutHere =>
  ({ optionIds: new Set(optionIds), addOnIds: new Set(addOnIds) })
const presentChoice = (row: Row, here = out()) => choiceAt(row, here)
const customerGroups = (links: Link[], here = out()) => groupsAt(links, here)

const addOn = (o: Partial<NonNullable<Row["addOn"]>> = {}): NonNullable<Row["addOn"]> =>
  ({ id: "bacon", name: "Bacon", priceMinor: 100, isAvailable: true, archivedAt: null, reviewStatus: "AUTO_APPROVED", ...o })
const own = (o: Partial<Row> = {}): Row =>
  ({ id: "c", name: "Large", priceDeltaMinor: 200, isAvailable: true, addOn: null, ...o })
const extra = (id: string, a = addOn(), o: Partial<Row> = {}): Row =>
  ({ id, name: null, priceDeltaMinor: null, isAvailable: true, addOn: a, ...o })
const group = (options: Row[], o: Partial<Link["group"]> = {}): Link => ({
  group: {
    id: "g", name: "Extras", description: null, kind: "ADD_ON", minSelect: 0, maxSelect: 3,
    deletedAt: null, reviewStatus: "AUTO_APPROVED", options, ...o,
  },
})

describe("presentChoice", () => {
  it("a choice of the group's own is as written, an adjustment of zero included", () => {
    expect(presentChoice(own())).toEqual({ id: "c", name: "Large", priceDeltaMinor: 200, isAvailable: true })
    expect(presentChoice(own({ priceDeltaMinor: 0 }))?.priceDeltaMinor).toBe(0)
  })
  it("an add-on's choice takes the add-on's name and price, or this group's own price, free included", () => {
    expect(presentChoice(extra("a"))).toEqual({ id: "a", name: "Bacon", priceDeltaMinor: 100, isAvailable: true })
    expect(presentChoice(extra("a", addOn(), { priceDeltaMinor: 70 }))?.priceDeltaMinor).toBe(70)
    expect(presentChoice(extra("a", addOn(), { priceDeltaMinor: 0 }))?.priceDeltaMinor).toBe(0)
  })
  it("sold out if either the choice or the add-on is", () => {
    expect(presentChoice(extra("a", addOn({ isAvailable: false })))?.isAvailable).toBe(false)
    expect(presentChoice(extra("a", addOn(), { isAvailable: false }))?.isAvailable).toBe(false)
  })
  it("sold out at one outlet: that choice, or that add-on in every group", () => {
    expect(presentChoice(own(), out(["c"]))?.isAvailable).toBe(false)
    expect(presentChoice(own(), out(["another"]))?.isAvailable).toBe(true)
    expect(presentChoice(extra("a"), out([], ["bacon"]))?.isAvailable).toBe(false)
    expect(presentChoice(extra("a"), out([], ["ham"]))?.isAvailable).toBe(true)
  })
  it("is dropped when the add-on is archived or not past review", () => {
    expect(presentChoice(extra("a", addOn({ archivedAt: new Date() })))).toBeNull()
    expect(presentChoice(extra("a", addOn({ reviewStatus: "FLAGGED" })))).toBeNull()
    expect(presentChoice(extra("a", addOn({ reviewStatus: "MANUALLY_REJECTED" })))).toBeNull()
    expect(presentChoice(extra("a", addOn({ reviewStatus: "MANUALLY_APPROVED" })))).not.toBeNull()
  })
})

describe("customerGroups", () => {
  const gone = addOn({ archivedAt: new Date() })
  it("caps how many may be picked to what is left", () => {
    expect(customerGroups([group([extra("a"), extra("b"), extra("x", gone)])])[0]).toMatchObject({ maxSelect: 2, minSelect: 0 })
    expect(customerGroups([group([extra("a"), extra("b")], { maxSelect: 1 })])[0]!.maxSelect).toBe(1)
  })
  it("drops an add-on group with nothing left", () => {
    expect(customerGroups([group([extra("x", gone)])])).toEqual([])
  })
  it("leaves the rule of any other group alone", () => {
    expect(customerGroups([group([own()], { kind: "VARIANT", minSelect: 1, maxSelect: 1 })])[0]).toMatchObject({ minSelect: 1, maxSelect: 1 })
  })
  it("drops deleted groups and those not past review", () => {
    expect(customerGroups([group([own()], { deletedAt: new Date() }), group([own()], { reviewStatus: "FLAGGED" })])).toEqual([])
  })
})

describe("canBeChosen", () => {
  const size = group([own({ id: "s" }), own({ id: "l" })], { kind: "VARIANT", minSelect: 1, maxSelect: 1 })
  it("needs enough left in every group customers must choose from", () => {
    expect(canBeChosen(customerGroups([size], out(["s"])))).toBe(true)
    expect(canBeChosen(customerGroups([size], out(["s", "l"])))).toBe(false)
  })
  it("never needs an add-on", () => {
    expect(canBeChosen(customerGroups([group([extra("a")])], out([], ["bacon"])))).toBe(true)
  })
})
