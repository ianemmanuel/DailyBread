// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { button, cleanup, click, render, type } from "@/test/dom"
import type { MerchantAppeal } from "@/types"
import { MerchantAppealActions } from "./MerchantAppealActions"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const fetchMock = vi.fn()
beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({}) })
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

async function resolve(decider: string | null, needsJustification: boolean) {
  render(<MerchantAppealActions appeal={{
    id: "p1", subjectType: "ACCOUNT_BAN", subjectName: "Foods Ltd", status: "UNDER_REVIEW", assignedReviewerId: "me", originalDecisionByAdminId: decider,
    capabilities: { canClaim: false, canEscalate: false, canReassign: false, canResolve: true, canOverturn: true, needsJustification },
  } as unknown as MerchantAppeal} />)
  await click(button("Resolve"))
}
const confirm = () => [...document.querySelectorAll<HTMLButtonElement>("[role=alertdialog] button")].at(-1)!

describe("resolving an appeal", () => {
  it("asks for a justification when nobody is on record as the decider", async () => {
    await resolve(null, true)
    expect(document.body.textContent).toContain("There is no record of who took the decision under appeal.")
    expect(confirm().disabled).toBe(true)
    await type(document.querySelector("#appeal-why"), "I have no part in this merchant's history.")
    await click(confirm())
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toMatchObject({ outcome: "UPHELD", sameReviewerJustification: "I have no part in this merchant's history." })
  })

  it("names the resolver's own decision when that is why", async () => {
    await resolve("me", true)
    expect(document.body.textContent).toContain("You took the decision under appeal.")
  })

  it("asks for nothing when someone else decided", async () => {
    await resolve("other", false)
    expect(document.querySelector("#appeal-why")).toBeNull()
    expect(confirm().disabled).toBe(false)
  })
})
