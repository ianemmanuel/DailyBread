import { describe, it, expect } from "vitest"
import { ApiError } from "@/errors/ApiError"
import { assertOwnedKey, payoutProofKeyPrefix } from "./ownedKeys"

/*
 * Pure — no DB. assertOwnedKey is the boundary between "a key this server
 * presigned for you" and a read-anything primitive on the private bucket, so
 * each case asserts the REASON it was refused.
 */

const prefix = payoutProofKeyPrefix("bank-account", "merchant-1")

function codeOf(fn: () => unknown): string {
  try { fn(); return "NO_ERROR" } catch (err) { return err instanceof ApiError ? err.code ?? "NO_CODE" : "NOT_API_ERROR" }
}

describe("payout proof keys", () => {
  it("accepts this merchant's proof for this method", () => {
    expect(assertOwnedKey(`${prefix}p.pdf`, prefix)).toBe(`${prefix}p.pdf`)
  })

  it("refuses another merchant's proof, another method's folder and other private areas", () => {
    expect(codeOf(() => assertOwnedKey(`${payoutProofKeyPrefix("bank-account", "merchant-2")}p.pdf`, prefix))).toBe("FORBIDDEN")
    expect(codeOf(() => assertOwnedKey(`${payoutProofKeyPrefix("mobile-money", "merchant-1")}p.pdf`, prefix))).toBe("FORBIDDEN")
    expect(codeOf(() => assertOwnedKey("evidence/merchants/merchant-1/abc", prefix))).toBe("FORBIDDEN")
  })

  it("refuses a prefix collision (merchant-1 vs merchant-10)", () => {
    expect(codeOf(() => assertOwnedKey(`${payoutProofKeyPrefix("bank-account", "merchant-10")}p.pdf`, prefix))).toBe("FORBIDDEN")
  })

  it("refuses the bare prefix and nested paths", () => {
    expect(codeOf(() => assertOwnedKey(prefix, prefix))).toBe("FORBIDDEN")
    expect(codeOf(() => assertOwnedKey(`${prefix}nested/p.pdf`, prefix))).toBe("FORBIDDEN")
  })

  it("refuses traversal and malformed input before ownership is considered", () => {
    expect(codeOf(() => assertOwnedKey(`${prefix}../merchant-2/x.pdf`, prefix))).toBe("INVALID_STORAGE_KEY")
    expect(codeOf(() => assertOwnedKey("payout-docs//merchant-1/x.pdf", prefix))).toBe("INVALID_STORAGE_KEY")
    for (const bad of ["", undefined, { key: prefix }]) {
      expect(codeOf(() => assertOwnedKey(bad, prefix))).toBe("MISSING_FIELDS")
    }
  })
})
