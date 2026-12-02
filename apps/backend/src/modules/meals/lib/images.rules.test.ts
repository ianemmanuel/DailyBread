import { describe, it, expect } from "vitest"
import { ApiError } from "@/middleware/error"
import {
  assertOwnedStagedKey,
  originalKeyForStaged,
  planMealImages,
  diffMealImages,
  MAX_MEAL_IMAGES,
} from "./images.rules"

const MERCHANT = "11111111-1111-1111-1111-111111111111"
const OTHER  = "22222222-2222-2222-2222-222222222222"
const staged   = (v: string, f = "abc.jpg") => `meal-uploads/${v}/${f}`
const original = (v: string, f = "abc.jpg") => `meal-images/${v}/${f}`

describe("assertOwnedStagedKey", () => {
  it("accepts this merchant's own staged upload", () => {
    expect(assertOwnedStagedKey(staged(MERCHANT), MERCHANT)).toBe(staged(MERCHANT))
  })

  it("refuses another merchant's staged upload", () => {
    expect(() => assertOwnedStagedKey(staged(OTHER), MERCHANT)).toThrow(ApiError)
  })

  /* A startsWith check would let `merchant-1-extra` match `merchant-1`. */
  it("refuses a prefix collision", () => {
    expect(() => assertOwnedStagedKey(`meal-uploads/${MERCHANT}-extra/a.jpg`, MERCHANT)).toThrow(ApiError)
  })

  it("refuses traversal and nested segments", () => {
    expect(() => assertOwnedStagedKey(`meal-uploads/${MERCHANT}/../x.jpg`, MERCHANT)).toThrow(ApiError)
    expect(() => assertOwnedStagedKey(`meal-uploads/${MERCHANT}/a/b.jpg`, MERCHANT)).toThrow(ApiError)
  })

  /* A SAVED photo is managed through its dish, never as a loose key. */
  it("refuses a permanent original, even this merchant's own", () => {
    expect(() => assertOwnedStagedKey(original(MERCHANT), MERCHANT)).toThrow(ApiError)
  })

  it("refuses keys from the profile, payout and document prefixes", () => {
    expect(() => assertOwnedStagedKey(`profile-media/logo/${MERCHANT}/a.jpg`, MERCHANT)).toThrow(ApiError)
    expect(() => assertOwnedStagedKey(`payout-docs/bank-account/${MERCHANT}/a.pdf`, MERCHANT)).toThrow(ApiError)
  })
})

describe("originalKeyForStaged", () => {
  it("keeps the file name and moves it to the permanent prefix", () => {
    expect(originalKeyForStaged(staged(MERCHANT, "x.png"), MERCHANT)).toBe(original(MERCHANT, "x.png"))
  })
})

describe("planMealImages", () => {
  it("treats no images as valid — a meal can be saved before its photo", () => {
    expect(planMealImages(undefined, MERCHANT, [])).toEqual([])
    expect(planMealImages([], MERCHANT, [])).toEqual([])
  })

  it("keeps the submitted order — the first is the main image", () => {
    const a = original(MERCHANT, "a.jpg")
    const b = staged(MERCHANT, "b.jpg")
    expect(planMealImages([b, a], MERCHANT, [a])).toEqual([
      { kind: "staged", stagedKey: b },
      { kind: "attached", originalKey: a },
    ])
  })

  /* A permanent original that is not THIS dish's — another dish's photo — is
   * not something a save may adopt. */
  it("refuses an original the dish does not already have", () => {
    expect(() => planMealImages([original(MERCHANT)], MERCHANT, [])).toThrow(ApiError)
  })

  it("refuses another merchant's upload", () => {
    expect(() => planMealImages([staged(OTHER)], MERCHANT, [])).toThrow(ApiError)
  })

  it("refuses more than the cap", () => {
    const many = Array.from({ length: MAX_MEAL_IMAGES + 1 }, (_, i) => staged(MERCHANT, `${i}.jpg`))
    expect(() => planMealImages(many, MERCHANT, [])).toThrow(ApiError)
  })

  it("refuses the same photo twice", () => {
    expect(() => planMealImages([staged(MERCHANT), staged(MERCHANT)], MERCHANT, [])).toThrow(ApiError)
  })

  it("refuses a non-list", () => {
    expect(() => planMealImages("nope", MERCHANT, [])).toThrow(ApiError)
  })
})

describe("diffMealImages", () => {
  const row = (id: string) => ({ id, originalKey: original(MERCHANT, `${id}.jpg`) })

  it("keeps, reorders, adds and removes in one pass", () => {
    const current = [row("a"), row("b"), row("c")]
    const plan = planMealImages(
      [original(MERCHANT, "c.jpg"), staged(MERCHANT, "new.jpg"), original(MERCHANT, "a.jpg")],
      MERCHANT, current.map((r) => r.originalKey),
    )
    const diff = diffMealImages(current, plan)
    expect(diff.keep.map((k) => [k.row.id, k.position])).toEqual([["c", 0], ["a", 2]])
    expect(diff.staged).toEqual([{ stagedKey: staged(MERCHANT, "new.jpg"), position: 1 }])
    expect(diff.removed.map((r) => r.id)).toEqual(["b"])
  })

  it("an unchanged gallery keeps everything and adds nothing", () => {
    const current = [row("a")]
    const diff = diffMealImages(current, planMealImages([original(MERCHANT, "a.jpg")], MERCHANT, [current[0]!.originalKey]))
    expect(diff).toEqual({ keep: [{ row: current[0], position: 0 }], staged: [], removed: [] })
  })
})
