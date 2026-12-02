import { describe, it, expect } from "vitest"
import { ApiError } from "@/errors/ApiError"
import { assertOwnedKey, merchantDocumentKeyPrefix, payoutProofKeyPrefix } from "./ownedKeys"

/*
 * Pure — no DB. assertOwnedKey is the boundary between "a key this server
 * presigned for you" and a read/delete-anything primitive on the private
 * bucket, so each case asserts the REASON it was refused.
 */

const ME = "user-1"
const OTHER = "user-2"
const docPrefix = merchantDocumentKeyPrefix(ME, "type-a")

function codeOf(fn: () => unknown): string {
  try { fn(); return "NO_ERROR" } catch (err) { return err instanceof ApiError ? err.code ?? "NO_CODE" : "NOT_API_ERROR" }
}

describe("merchant document keys", () => {
  it("accepts a key under the owner's own prefix", () => {
    expect(assertOwnedKey(`${docPrefix}abc.pdf`, docPrefix)).toBe(`${docPrefix}abc.pdf`)
  })

  it("refuses another owner's document, another folder, and other private areas", () => {
    expect(codeOf(() => assertOwnedKey(`${merchantDocumentKeyPrefix(OTHER, "type-a")}abc.pdf`, docPrefix))).toBe("FORBIDDEN")
    expect(codeOf(() => assertOwnedKey(`${merchantDocumentKeyPrefix(ME, "type-b")}abc.pdf`, docPrefix))).toBe("FORBIDDEN")
    expect(codeOf(() => assertOwnedKey(`${payoutProofKeyPrefix("bank-account", ME)}abc.pdf`, docPrefix))).toBe("FORBIDDEN")
    expect(codeOf(() => assertOwnedKey("vendors/user-1/documents/type-a/abc.pdf", docPrefix))).toBe("FORBIDDEN")
  })

  it("refuses a prefix collision (user-1 vs user-10)", () => {
    expect(codeOf(() => assertOwnedKey(`${merchantDocumentKeyPrefix("user-10", "type-a")}abc.pdf`, docPrefix))).toBe("FORBIDDEN")
  })

  it("refuses the bare prefix and nested paths", () => {
    expect(codeOf(() => assertOwnedKey(docPrefix, docPrefix))).toBe("FORBIDDEN")
    expect(codeOf(() => assertOwnedKey(`${docPrefix}nested/abc.pdf`, docPrefix))).toBe("FORBIDDEN")
  })

  it("refuses traversal and malformed input before ownership is considered", () => {
    expect(codeOf(() => assertOwnedKey(`${docPrefix}../../${OTHER}/x.pdf`, docPrefix))).toBe("INVALID_STORAGE_KEY")
    expect(codeOf(() => assertOwnedKey(`merchants//documents/x.pdf`, docPrefix))).toBe("INVALID_STORAGE_KEY")
    expect(codeOf(() => assertOwnedKey("", docPrefix))).toBe("MISSING_FIELDS")
    expect(codeOf(() => assertOwnedKey(undefined, docPrefix))).toBe("MISSING_FIELDS")
    expect(codeOf(() => assertOwnedKey({ key: docPrefix }, docPrefix))).toBe("MISSING_FIELDS")
  })
})

describe("payout proof keys", () => {
  const prefix = payoutProofKeyPrefix("bank-account", "merchant-1")

  it("accepts this merchant's proof for this method", () => {
    expect(codeOf(() => assertOwnedKey(`${prefix}p.pdf`, prefix))).toBe("NO_ERROR")
  })

  it("refuses another merchant's proof or another method's folder", () => {
    expect(codeOf(() => assertOwnedKey(`${payoutProofKeyPrefix("bank-account", "merchant-2")}p.pdf`, prefix))).toBe("FORBIDDEN")
    expect(codeOf(() => assertOwnedKey(`${payoutProofKeyPrefix("mobile-money", "merchant-1")}p.pdf`, prefix))).toBe("FORBIDDEN")
  })
})
