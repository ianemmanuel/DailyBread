import { describe, it, expect } from "vitest"
import {
  assertOwnedProfileMediaKey,
  normalizeSingleKey,
  currentProfileKeys,
} from "./merchant.profileMedia"

/*
 * Pure — no DB. These back the profile media presign / discard / save paths.
 *
 * assertOwnedProfileMediaKey is the security boundary of the whole feature:
 * the discard endpoint deletes whatever key it is handed, so if this function
 * is wrong that endpoint becomes a delete-anything primitive. Most of the
 * cases below exist to keep it honest.
 */

const MERCHANT = "merchant-1"
const OTHER  = "merchant-2"
const key = (kind: string, merchantId: string, file = "abc.png") => `profile-media/${kind}/${merchantId}/${file}`

describe("assertOwnedProfileMediaKey", () => {
  it("accepts this merchant's own key for every media kind", () => {
    for (const kind of ["logo", "cover"]) {
      expect(assertOwnedProfileMediaKey(key(kind, MERCHANT), MERCHANT)).toBe(key(kind, MERCHANT))
    }
  })

  it("refuses another merchant's key", () => {
    expect(() => assertOwnedProfileMediaKey(key("logo", OTHER), MERCHANT)).toThrow()
  })

  it("refuses keys outside the profile-media prefix", () => {
    // The three that matter: another merchant's payout evidence, an application
    // document, and the bucket root.
    expect(() => assertOwnedProfileMediaKey(`payout-docs/bank-account/${MERCHANT}/x.pdf`, MERCHANT)).toThrow()
    expect(() => assertOwnedProfileMediaKey(`merchants/${MERCHANT}/documents/t/x.pdf`, MERCHANT)).toThrow()
    expect(() => assertOwnedProfileMediaKey("x.png", MERCHANT)).toThrow()
  })

  it("refuses an unknown media kind", () => {
    expect(() => assertOwnedProfileMediaKey(key("documents", MERCHANT), MERCHANT)).toThrow()
    // "gallery" was a real kind until the profile gallery was removed. Keys
    // under that prefix must stop being accepted, or the discard endpoint
    // would still reach objects nothing references.
    expect(() => assertOwnedProfileMediaKey(key("gallery", MERCHANT), MERCHANT)).toThrow()
  })

  it("refuses path traversal and empty segments", () => {
    expect(() => assertOwnedProfileMediaKey(`profile-media/logo/${MERCHANT}/../../x.png`, MERCHANT)).toThrow()
    expect(() => assertOwnedProfileMediaKey(`profile-media//logo/${MERCHANT}/x.png`, MERCHANT)).toThrow()
    expect(() => assertOwnedProfileMediaKey(`profile-media/logo/${MERCHANT}/`, MERCHANT)).toThrow()
  })

  it("refuses extra path segments", () => {
    // A deeper path would let a key escape the one-file-per-prefix shape the
    // ownership check relies on.
    expect(() => assertOwnedProfileMediaKey(`profile-media/logo/${MERCHANT}/sub/x.png`, MERCHANT)).toThrow()
  })

  it("refuses a merchant id that merely starts with the caller's", () => {
    expect(() => assertOwnedProfileMediaKey(key("logo", `${MERCHANT}-extra`), MERCHANT)).toThrow()
  })

  it("refuses non-strings", () => {
    for (const bad of [undefined, null, 42, {}, []]) {
      expect(() => assertOwnedProfileMediaKey(bad, MERCHANT)).toThrow()
    }
  })
})

describe("normalizeSingleKey", () => {
  it("treats empty, null and undefined as cleared", () => {
    for (const empty of [undefined, null, ""]) {
      expect(normalizeSingleKey(empty, MERCHANT)).toBeNull()
    }
  })

  it("still enforces ownership on a supplied key", () => {
    expect(() => normalizeSingleKey(key("logo", OTHER), MERCHANT)).toThrow()
  })
})

describe("currentProfileKeys", () => {
  it("is empty for a merchant with no profile yet", () => {
    expect(currentProfileKeys(null).size).toBe(0)
  })

  it("collects logo and cover, skipping unset ones", () => {
    const keys = currentProfileKeys({
      logoStorageKey : key("logo", MERCHANT),
      coverStorageKey: null,
    })
    expect(keys.size).toBe(1)
    expect(keys.has(key("logo", MERCHANT))).toBe(true)
  })
})
