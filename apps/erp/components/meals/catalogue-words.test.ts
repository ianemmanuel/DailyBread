import { expect, it } from "vitest"
import { allergenText, ruleText } from "./catalogue-words"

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
