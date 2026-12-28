import { describe, expect, it, vi } from "vitest"
import { combo, KES, item } from "@/test/menu-fixtures"
import { definitionKey, definitionOf, NOT_OFFERED, offeringChanges, offeringDraft, saveOnLatest, slotDrafts, slotsOf, withOwn } from "./item-form"

const conflict = Object.assign(new Error("changed"), { code: "CATALOGUE_CHANGED" })

describe("saveOnLatest", () => {
  it("retries once on the current version when nobody edited the item", async () => {
    const save = vi.fn().mockRejectedValueOnce(conflict).mockResolvedValueOnce("saved")
    // Its review moved because a group was fixed, and it was reordered.
    const now = { ...item, updatedAt: "2026-12-02T08:00:00.000Z", reviewStatus: "FLAGGED" as const, position: 4 }
    await expect(saveOnLatest(item, save, async () => now)).resolves.toBe("saved")
    expect(save.mock.calls).toEqual([[item.updatedAt], [now.updatedAt]])
  })

  it("never overwrites somebody else's edit: the refusal is thrown on", async () => {
    const save = vi.fn().mockRejectedValue(conflict)
    await expect(saveOnLatest(item, save, async () => ({ ...item, basePriceMinor: 1, updatedAt: "later" }))).rejects.toBe(conflict)
    expect(save).toHaveBeenCalledTimes(1)
  })

  it("does not retry another refusal", async () => {
    const other = Object.assign(new Error("no"), { code: "INVALID_PRICE" })
    const latest = vi.fn()
    await expect(saveOnLatest(item, () => Promise.reject(other), latest)).rejects.toBe(other)
    expect(latest).not.toHaveBeenCalled()
  })
})

describe("an item's definition", () => {
  it("keeps not declared and none apart", () => {
    expect(definitionOf({ ...item, allergens: null }).allergens).toBeNull()
    expect(definitionOf({ ...item, allergens: [] }).allergens).toEqual([])
    expect(definitionKey({ ...item, allergens: null })).not.toBe(definitionKey({ ...item, allergens: [] }))
  })
  it("is not changed by what a save does not send", () => {
    expect(definitionKey({ ...item, status: "ARCHIVED", offerings: [], updatedAt: "x" })).toBe(definitionKey(item))
  })
})

describe("where it is sold", () => {
  const both = ["o1", "o2"]
  const change = (draft: ReturnType<typeof offeringDraft>) => offeringChanges(item, draft, both, KES)

  it("sends nothing while nothing changed", () => {
    expect(change(offeringDraft(item, KES))).toEqual({ changes: [] })
  })
  it("sends only the outlets that changed, with what was seen there", () => {
    expect(change({ ...offeringDraft(item, KES), o2: { offered: true, mode: "PERCENTAGE", value: "12.5", less: true } })).toEqual({
      changes: [{ outletId: "o2", offered: true, price: { mode: "PERCENTAGE", bps: -1250 }, expected: { offered: false, price: null } }],
    })
  })
  it("goes back to the item's price", () => {
    expect(change({ o1: { ...NOT_OFFERED, offered: true } })).toEqual({
      changes: [{ outletId: "o1", offered: true, price: { mode: "INHERITED" }, expected: { offered: true, price: { mode: "EXACT", amountMinor: 130000 } } }],
    })
  })
  it("names the outlet whose price is no amount", () => {
    for (const value of ["", "abc", "0"]) expect(change({ o1: { offered: true, mode: "EXACT", value, less: false } }), value).toEqual({ invalidOutletId: "o1" })
  })
})

describe("a combo's parts", () => {
  it("go back as they came, each keeping its id", () => {
    expect(slotsOf(slotDrafts(combo, KES), KES)).toEqual({ slots: definitionOf(combo).slots })
  })
  it("are refused without a name, or with an upcharge that is no amount", () => {
    const [part] = slotDrafts(combo, KES)
    const upcharge = (typed: string) => slotsOf([{ ...part!, items: [{ ...part!.items[0]!, upcharge: typed }] }], KES)
    expect(slotsOf([{ ...part!, name: " " }], KES)).toHaveProperty("problem")
    expect(upcharge("abc")).toHaveProperty("problem")
    expect(upcharge("")).toMatchObject({ slots: [{ items: [{ upchargeMinor: 0 }] }] })
  })
})

it("a tag withdrawn since is still shown on the item that has it, once", () => {
  const thai = { id: "thai", name: "Thai" }, old = { id: "old", name: "Old" }
  expect(withOwn([thai], [thai, old])).toEqual([thai, old])
  expect(withOwn([thai])).toEqual([thai])
})
