import { describe, it, expect } from "vitest"
import { ApiError } from "@/middleware/error"
import { assertOwnedStagedKey } from "./images.rules"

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
