import { describe, expect, it } from "vitest"
import { choicesFrom, optionsWith } from "./profile"

describe("an outlet's own lists", () => {
  it("states only what differs from the business profile", () => {
    expect(choicesFrom(["a", "b"], ["b", "c"])).toEqual([{ id: "c", mode: "ADD" }, { id: "a", mode: "EXCLUDE" }])
    expect(choicesFrom(["a"], ["a"])).toEqual([])
  })
  it("still offers what is in use but no longer available, by its name", () => {
    expect(optionsWith([{ id: "a", name: "Swahili" }], ["a", "z"], { z: "Coastal" })).toEqual([{ id: "z", name: "Coastal" }, { id: "a", name: "Swahili" }])
  })
})
