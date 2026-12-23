// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { button, cleanup, click, jsonResponse, render, type } from "@/test/dom"
import { DocumentActivateButton } from "./DocumentActivateButton"
import { ImpactNotice } from "./RequirementImpact"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const impact = {
  merchants: 1, outlets: 2, loosensLaw: false, tightens: true, legalPolicy: false,
  effectiveFrom: "2027-01-20T09:00:00.000Z", earliestEffectiveFrom: "2027-01-20T09:00:00.000Z", justificationLength: 20,
}
const why = "The county still asks for this permit"
const fetchMock = vi.fn()
let refuse = false
let preview = impact
beforeEach(() => {
  refuse = false; preview = impact
  fetchMock.mockReset().mockImplementation(async (url: string) =>
    url.endsWith("?preview=true") ? jsonResponse(200, { data: preview })
      : refuse ? jsonResponse(409, { message: "The numbers changed", code: "IMPACT_NOT_ACKNOWLEDGED" })
        : jsonResponse(200, { data: {} }))
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
const activated = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/activate")).map(([, init]) => JSON.parse(init.body))

describe("activating a document type", () => {
  it("is done at once when it stops nobody", async () => {
    preview = { ...impact, merchants: 0, outlets: 0, tightens: false }
    render(<DocumentActivateButton documentTypeId="t1" />)
    await click(button("Activate"))
    expect(activated()).toEqual([{}])
  })

  it("shows whom it reaches first, and sends the reason and the numbers", async () => {
    render(<DocumentActivateButton documentTypeId="t1" />)
    await click(button("Activate"))
    expect(activated()).toHaveLength(0)
    expect(document.body.textContent).toContain("It reaches 1 merchant and 2 outlets")
    await type(document.querySelector("#activate-why"), why)
    await click(button("Activate with notice"))
    expect(document.body.textContent).toContain("Confirm whom this reaches first")
    await click(document.querySelector("[role=dialog] [role=checkbox]"))
    await click(button("Activate with notice"))
    expect(activated()).toEqual([{ reason: why, acknowledgedImpact: { merchants: 1, outlets: 2 } }])
  })
})

it("says when the chosen day is too soon", () => {
  render(<ImpactNotice impact={{ ...impact, effectiveFrom: "2027-01-08T09:00:00.000Z" }} seen={false} onSeen={() => {}} />)
  expect(document.body.textContent).toContain("It cannot take effect before")
})
