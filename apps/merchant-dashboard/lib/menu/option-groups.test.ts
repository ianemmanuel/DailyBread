import { describe, expect, it } from "vitest"
import { KES, size, toppings } from "@/test/menu-fixtures"
import { choiceState, describeDelta, draftOf, emptyGroup, groupPayload, joinDelta, ruleLabel, ruleSentence, splitDelta, type DraftGroup } from "./option-groups"

const own = (name: string, more = {}) => ({ key: name, name, kind: "none" as const, amount: "", isAvailable: true, ...more })
const draft = (more: Partial<DraftGroup>): DraftGroup => ({ ...emptyGroup("MODIFIER"), name: "Side", own: [own("Rice"), own("Chips")], ...more })
const payload = (d: DraftGroup) => { const r = groupPayload(d, KES); if ("problem" in r) throw new Error(r.problem); return r.payload }
const problem = (d: DraftGroup) => { const r = groupPayload(d, KES); return "problem" in r ? r.problem : null }

describe("a group's save", () => {
  it("sends back what was read: choices keep their ids and signed prices", () => {
    expect(payload(draftOf(size, KES))).toEqual({
      name: "Size", description: null, kind: "VARIANT", minSelect: 1, maxSelect: 1,
      choices: [{ id: "c1", name: "Regular", priceMinor: 0 }, { id: "c2", name: "Large", priceMinor: 5000 }],
    })
  })

  it("add-ons go by add-on, each with the group's own price or none", () => {
    expect(payload(draftOf(toppings, KES)).choices).toEqual([
      { addOnId: "a1", groupPriceMinor: 8000 }, { addOnId: "a2", groupPriceMinor: null },
    ])
  })

  it("an add-on can be free in one group: zero is a price, empty is none", () => {
    const d = draftOf(toppings, KES)
    expect(payload({ ...d, addOns: d.addOns.map((a) => ({ ...a, amount: "0" })) }).choices[0]).toEqual({ addOnId: "a1", groupPriceMinor: 0 })
  })

  it("the kind decides the rule, whatever was typed before it was chosen", () => {
    expect(payload(draft({ kind: "VARIANT", minSelect: 0, maxSelect: 2 }))).toMatchObject({ minSelect: 1, maxSelect: 1 })
    expect(payload({ ...draftOf(toppings, KES), minSelect: 1 })).toMatchObject({ minSelect: 0, maxSelect: 2 })
  })

  it("empty rows are left out", () => {
    expect(payload(draft({ own: [own("Rice"), own("  ")] })).choices).toEqual([{ name: "Rice", priceMinor: 0 }])
  })

  it.each([
    ["no name", draft({ name: " " }), /name/],
    ["no choice", draft({ own: [own("")] }), /at least one choice/],
    ["no add-on", emptyGroupNamed("ADD_ON"), /at least one add-on/],
    ["the same choice twice", draft({ own: [own("Rice"), own("rice ")] }), /appears twice/],
    ["an extra without an amount", draft({ own: [own("Rice", { kind: "extra" })] }), /how much/],
    ["more picks than choices", draft({ maxSelect: 3 }), /can't pick 3 from 2/],
    ["fewest above most", draft({ minSelect: 2, maxSelect: 1 }), /fewest/],
    ["too few left to pick", draft({ minSelect: 2, maxSelect: 2, own: [own("Rice"), own("Chips", { isAvailable: false })] }), /sold out/],
  ])("says so before the save: %s", (_, d, words) => expect(problem(d)).toMatch(words))
})

function emptyGroupNamed(kind: "ADD_ON"): DraftGroup { return { ...emptyGroup(kind), name: "Extras" } }

describe("price differences", () => {
  it("round-trip through a kind and a positive amount", () => {
    for (const minor of [0, 5000, -5000]) {
      const { kind, amount } = splitDelta(minor, KES)
      expect(joinDelta(kind, amount, KES)).toBe(minor)
    }
  })
  it("respect a currency without decimals", () => {
    expect(joinDelta("extra", "500", { code: "UGX", symbol: "USh", minorUnitDigits: 0 })).toBe(500)
  })
  it("are said in words", () => {
    expect(describeDelta(0, KES)).toBe("No extra charge")
    expect(describeDelta(5000, KES)).toMatch(/^\+.*50\.00 extra$/)
    expect(describeDelta(-5000, KES)).toMatch(/50\.00 less$/)
  })
})

it("words the rule", () => {
  expect(ruleLabel(1, 1)).toBe("Required · pick 1")
  expect(ruleLabel(0, 3)).toBe("Optional · up to 3")
  expect(ruleSentence(2, 2)).toBe("A customer must pick exactly 2.")
  expect(ruleSentence(1, 3)).toBe("A customer must pick at least 1, up to 3.")
})

it("says why a choice is not offered: an add-on's review before sold out", () => {
  expect(size.choices.map(choiceState)).toEqual([null, null])
  expect(toppings.choices.map(choiceState)).toEqual([null, "under review"])
  expect(choiceState({ ...size.choices[0]!, isAvailable: false })).toBe("sold out")
})
