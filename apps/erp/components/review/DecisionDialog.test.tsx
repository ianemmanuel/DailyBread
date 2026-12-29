// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { button, cleanup, jsonResponse, render } from "@/test/dom"
import { DecisionDialog } from "./DecisionDialog"

const fetchMock = vi.fn()
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

function show(kind: "merchant" | "outlet", action: "reject" | "needs-revision", countryId: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <DecisionDialog kind={kind} action={action} submissionId="s1" countryId={countryId} requirements={[]} pending={false}
        send={async () => null} onClose={() => {}} />
    </QueryClientProvider>,
  )
}

describe("the reasons a reviewer is offered", () => {
  it("are those of the applicant's country, for this decision", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { data: { reasons: [], canUseOther: false, canEscalate: true, canAddWords: true, otherMinLength: 20 } }))
    show("outlet", "needs-revision", "rwanda")
    await vi.waitFor(() => expect(document.body.textContent).toContain("escalate the application to a country admin"))
    const asked = new URL(fetchMock.mock.calls[0]![0], "http://erp")
    expect(asked.pathname).toBe("/api/action-reasons/choices")
    expect(Object.fromEntries(asked.searchParams)).toEqual({ action: "outlet_application.needs_revision", countryId: "rwanda" })
  })

  it("are never replaced by “Other” when they cannot be read", async () => {
    fetchMock.mockResolvedValue(jsonResponse(404, { message: "Country not found" }))
    show("merchant", "reject", "uganda")
    await vi.waitFor(() => expect(document.body.textContent).toContain("Country not found"))
    expect(button("Reject application")!.disabled).toBe(true)
  })
})
