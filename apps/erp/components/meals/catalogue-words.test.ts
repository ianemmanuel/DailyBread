import { expect, it } from "vitest"
import { allergenText, changeText, localTimeText, priceRuleText, ruleText, scheduleText } from "./catalogue-words"

it("never shows not declared as none, or the reverse", () => {
  expect(allergenText(null)).toBe("Not declared by the merchant")
  expect(allergenText([])).toBe("None, the merchant says")
  expect(allergenText([
    { id: "1", name: "Milk", presence: "CONTAINS" }, { id: "2", name: "Nuts", presence: "MAY_CONTAIN" }, { id: "3", name: "Egg", presence: "CONTAINS" },
  ])).toBe("Contains Milk, Egg. May contain Nuts")
})

it("says how many a customer picks", () => {
  expect(ruleText({ required: true, minSelect: 2, maxSelect: 2 })).toBe("must choose 2")
  expect(ruleText({ required: true, minSelect: 1, maxSelect: 3 })).toBe("must choose 1 to 3")
  expect(ruleText({ required: false, minSelect: 0, maxSelect: 3 })).toBe("optional · up to 3")
})

const YEN = { code: "JPY", symbol: "¥", minorUnitDigits: 0 }

it("says how an outlet prices an item, and nothing when it doesn't", () => {
  expect(priceRuleText({ mode: "INHERITED" }, YEN)).toBeNull()
  expect(priceRuleText({ mode: "PERCENTAGE", bps: -1250 }, YEN)).toBe("12.5% less than the item's price")
  expect(priceRuleText({ mode: "FIXED", amountMinor: 200 }, YEN)).toMatch(/200 more than the item's price/)
})

it("says what a scheduled change does, on the clock it was set on", () => {
  expect(changeText({ kind: "MENU_RETIRE", price: null }, YEN)).toBe("Retire the menu")
  expect(changeText({ kind: "OFFERING_PRICE", price: { mode: "INHERITED" } }, YEN)).toBe("Price at this outlet becomes the item's price")
  expect(changeText({ kind: "ITEM_PRICE", price: { mode: "EXACT", amountMinor: 500 } }, YEN)).toMatch(/^Item price becomes .*500$/)
  expect(localTimeText({ localTime: "2027-01-02T09:00", timezone: "Africa/Addis_Ababa" })).toBe("Sat, 2 Jan 2027, 09:00 (Africa/Addis Ababa time)")
})

it("says when a menu is served", () => {
  const lunch = { openTime: "11:00", closeTime: "15:00" }
  expect(scheduleText({ alwaysOn: true, windows: [], dates: [] })).toBe("Always")
  expect(scheduleText({ alwaysOn: false, windows: [{ dayOfWeek: "MONDAY", ...lunch }, { dayOfWeek: "TUESDAY", ...lunch }, { dayOfWeek: "SATURDAY", openTime: "22:00", closeTime: "02:00" }], dates: [{ date: "2026-12-25", hours: [] }] }))
    .toBe("Mon, Tue 11:00–15:00; Sat 22:00–02:00 the next day. Special dates: 2026-12-25 not served")
})
