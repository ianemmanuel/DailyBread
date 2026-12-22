import { describe, expect, it, vi } from "vitest"

vi.mock("@repo/db", () => ({ prisma: {} }))
const { assertDocumentDecidable } = await import("./admin.applicationDocument.guard")

const code = (fn: () => void) => { try { fn(); return "OK" } catch (e) { return (e as { code?: string }).code } }
const held = { status: "UNDER_REVIEW", assignedReviewerId: "me" }

describe("who may decide an application's document", () => {
  it("only the reviewer holding a case under review", () => {
    expect(code(() => assertDocumentDecidable(held, "me", true))).toBe("OK")
    expect(code(() => assertDocumentDecidable(held, "other", true))).toBe("NOT_ASSIGNED_REVIEWER")
    expect(code(() => assertDocumentDecidable({ ...held, assignedReviewerId: null }, "me", true))).toBe("NOT_CLAIMED")
    expect(code(() => assertDocumentDecidable(held, "me", false))).toBe("FORBIDDEN")
    expect(code(() => assertDocumentDecidable(undefined, "me", true))).toBe("NOT_FOUND")
  })
  it.each(["DRAFT", "SUBMITTED", "NEEDS_REVISION", "APPROVED", "REJECTED", "WITHDRAWN"])("never while %s", (status) => {
    expect(code(() => assertDocumentDecidable({ ...held, status }, "me", true))).toBe("APPLICATION_NOT_UNDER_REVIEW")
  })
})
