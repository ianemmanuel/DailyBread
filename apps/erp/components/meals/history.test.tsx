// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { cleanup, render } from "@/test/dom"
import { HistoryEvents } from "./HistoryEvents"
import { actionText, actorText, changeLines, valueText } from "./history-words"
import type { HistoryEvent } from "@/types"

const KES = { code: "KES", symbol: "KSh", minorUnitDigits: 2 }, JPY = { code: "JPY", symbol: "¥", minorUnitDigits: 0 }
const none = { code: null, label: null, merchantMessage: null, isOther: false, internalNote: null, legacyText: null }
const event = (more: Partial<HistoryEvent>): HistoryEvent => ({
  id: "e1", action: "menu_item.updated", about: { type: "MenuItem", id: "i1", name: "Stew" }, outlet: null, actor: { type: "MERCHANT", name: "Asha" },
  changes: null, reason: none, scheduledChangeId: null, createdAt: "2026-12-01T08:05:00.000Z", ...more,
})

afterEach(cleanup)

describe("what changed", () => {
  it("writes money in the merchant's currency, on its own scale", () => {
    const changes = { before: { basePriceMinor: 45000 }, after: { basePriceMinor: 50000 } }
    const [line] = changeLines(changes, KES)
    expect(line).toMatchObject({ field: "Price" })
    expect(line!.before).toContain("450.00")
    expect(line!.after).toContain("500.00")
    expect(changeLines(changes, JPY)[0]!.after).toContain("50,000")
  })

  it("tells a new thing from an empty one", () => {
    expect(changeLines({ after: { name: "Stew", description: null } }, KES)).toEqual([{ field: "Name", before: null, after: "Stew" }])
    expect(changeLines({ before: { description: "Hot" }, after: { description: null } }, KES)).toEqual([{ field: "Description", before: "Hot", after: "None" }])
  })

  it("says that photos changed even when there are as many", () => {
    expect(changeLines({ before: { images: ["a"] }, after: { images: ["b"] } }, KES)[0]!.after).toBe("1 photo, changed")
  })

  it("never shows another row's id", () => {
    expect(changeLines({ before: { sectionId: "s1" }, after: { sectionId: "s2" } }, KES)).toEqual([])
    expect(changeLines({ before: ["s1"], after: ["s2"] } as never, KES)).toEqual([{ field: "Order", before: null, after: "Changed" }])
  })

  it("reads lists, price rules and codes", () => {
    expect(valueText("allergens", [{ id: "m", name: "Milk", presence: "MAY_CONTAIN" }], KES)).toBe("Milk (may contain)")
    expect(valueText("price", { mode: "INHERITED" }, KES)).toBe("The item's price")
    expect(valueText("price", { mode: "PERCENTAGE", bps: -1000 }, KES)).toBe("10% less than the item's price")
    expect(valueText("status", "MANUALLY_REJECTED", KES)).toBe("Manually rejected")
  })
})

it("an action nobody wrote words for is still shown", () => {
  expect(actionText("meal.somethingOld_done")).toBe("Meal something old done")
})

it("a scheduled change is the system's, as the merchant asked", () => {
  expect(actorText(event({ actor: { type: "SYSTEM", name: null }, scheduledChangeId: "c1" }))).toBe("The system, as the merchant scheduled")
  expect(actorText(event({ actor: { type: "ADMIN", name: null } }))).toBe("An admin")
})

it("a shared group's change names the group in the item's history", () => {
  const subject = { id: "i1", name: "Stew", outlet: null, status: "ACTIVE", removedAt: null, merchant: { id: "m", legalBusinessName: "M", countryId: "ke" }, createdAt: "", updatedAt: "" }
  const events = [
    event({ id: "e1", action: "modifier_group.updated", about: { type: "ModifierGroup", id: "g1", name: "Size" } }),
    event({ id: "e2", action: "menu_item.sent_back", actor: { type: "ADMIN", name: "Bo" }, reason: { ...none, label: "Unclear name", merchantMessage: "Say what it is.", internalNote: "Second time" } }),
  ]
  const text = render(<HistoryEvents history={{ subject, currency: KES, events, total: 2, page: 1, pageSize: 20, totalPages: 1 }} />).textContent!
  expect(text).toContain("Option group edited: Size")
  expect(text).toContain("Bo (admin)")
  expect(text).toContain("Reason: Unclear name")
  expect(text).toContain("Internal note: Second time")
})
