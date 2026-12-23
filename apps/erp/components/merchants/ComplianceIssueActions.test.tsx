// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { button, cleanup, click, render } from "@/test/dom"
import type { ComplianceIssueItem } from "@/types"
import { ComplianceIssueActions } from "./ComplianceIssueActions"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const fetchMock = vi.fn()
beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({ data: {} }) })
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const none = { canClaim: false, canEscalate: false, canReassign: false, canNotify: false, canWaive: false, canRevokeWaiver: false }
const show = (can: Partial<typeof none>) => render(<ComplianceIssueActions issue={{
  id: "c1", issueStatus: "MISSING", documentType: { id: "t1", name: "Food licence" }, merchant: { id: "m1", legalBusinessName: "Mama Oven" }, outlet: null, case: null,
  capabilities: { ...none, ...can },
} as unknown as ComplianceIssueItem} />)

describe("ComplianceIssueActions", () => {
  it("shows only what the server allows, and the history to everyone", () => {
    show({ canClaim: true })
    expect(button("Claim")).not.toBeNull()
    expect(button("History")).not.toBeNull()
    for (const name of ["Remind", "Waive", "Escalate", "Assign"]) expect(button(name)).toBeNull()
  })

  it("names the case, nothing else", async () => {
    show({ canClaim: true })
    await click(button("Claim"))
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("/api/merchants/compliance/cases/claim")
    expect(JSON.parse(init.body)).toEqual({ caseId: "c1" })
  })
})
