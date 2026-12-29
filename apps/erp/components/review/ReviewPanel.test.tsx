// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { button, cleanup, click, render } from "@/test/dom"
import type { ReviewCase } from "@/types/review.types"
import { ReviewPanel } from "./ReviewPanel"

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/queries/reasons", () => ({ useReasonChoices: () => ({ data: undefined, error: null, isLoading: false }) }))

const none = {
  canClaim: false, canStartReview: false, canApprove: false, canReject: false, canRequestRevision: false,
  canReassign: false, canEscalate: false, canFlagRisk: false, canOverride: false, approvalStep: "FINAL" as const, blocked: "",
}

function show(can: Partial<ReviewCase["capabilities"]>, patch: Partial<ReviewCase> = {}) {
  const review = {
    assignedReviewerId: null, escalatedByAdminId: null, riskReasons: [], findings: [], currentSubmissionId: "s1",
    ...patch, capabilities: { ...none, ...can },
  } as unknown as ReviewCase
  return render(<ReviewPanel kind="outlet" id="a1" review={review} requirements={[]} countryId="ke" currentAdminId="me" />)
}

const fetchMock = vi.fn()
beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({ message: "Application approved" }) })
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("ReviewPanel", () => {
  it("shows only what the backend allows", () => {
    show({ canClaim: true, blocked: "NOT_CLAIMED" })
    expect(button("Claim application")).not.toBeNull()
    for (const name of ["Approve", "Reject", "Request revision", "Escalate"]) expect(button(name)).toBeNull()
  })

  it("explains why the escalator can no longer act", () => {
    expect(show({ blocked: "ESCALATED_BY_YOU" }).textContent).toContain("You escalated this application")
  })

  it("blocks an approval that a finding forbids", () => {
    show({ canApprove: true }, { findings: [{ code: "DOCUMENT_x", message: "Not approved", overridable: false }] })
    expect(button("Approve")!.disabled).toBe(true)
  })

  it("names the first of two approvals a recommendation", () => {
    show({ canApprove: true, approvalStep: "RECOMMEND" })
    expect(button("Recommend approval")).not.toBeNull()
  })

  it("approves the submission that was on screen", async () => {
    show({ canApprove: true })
    await click(button("Approve"))
    await click([...document.querySelectorAll("[role=alertdialog] button")].at(-1) ?? null)
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("/api/merchants/outlet-applications/a1/approve")
    expect(JSON.parse(init.body)).toEqual({ submissionId: "s1", overrides: [] })
    expect(refresh).toHaveBeenCalled()
  })
})
