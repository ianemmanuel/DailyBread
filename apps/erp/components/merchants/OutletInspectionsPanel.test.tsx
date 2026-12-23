// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { button, byText, cleanup, click, jsonResponse, keydown, render, type } from "@/test/dom"
import type { AdminOutletInspectionRow } from "@/types"
import { OutletInspectionsPanel } from "./OutletInspectionsPanel"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const fetchMock = vi.fn()
beforeEach(() => {
  // What jsdom lacks and Radix's select calls.
  Object.assign(Element.prototype, { scrollIntoView: vi.fn(), hasPointerCapture: () => false })
  fetchMock.mockReset().mockImplementation(async (url: string) => jsonResponse(200, {
    data: url.endsWith("/inspectors") ? [{ id: "ann", firstName: "Ann", lastName: "A" }, { id: "ben", firstName: "Ben", lastName: "B" }] : {},
  }))
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const none = { canStart: false, canReassign: true, canChangeInspector: false, canRecord: false, canCancel: false, othersVisit: true }
const show = (can: Partial<typeof none>) => render(<OutletInspectionsPanel outletId="o1" canInspect canWaive={false} inspectionRequired inspections={[{
  id: "i1", status: "SCHEDULED", inspectorAdminId: "ann", inspectorName: "Ann A", scheduledFor: "2027-01-04T00:00:00.000Z", failureReasons: [], photoCount: 0,
  capabilities: { ...none, ...can },
} as unknown as AdminOutletInspectionRow]} />)
const patched = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH").map(([, init]) => JSON.parse(init.body))
async function giveToBen() {
  await keydown(document.querySelector("#ins-inspector"), "Enter")
  await keydown(byText("Ben B", "[role=option]"), "Enter")
}

describe("changing another inspector's visit", () => {
  it("moves only its date without the permission to take it over", async () => {
    show({})
    await click(button("Change"))
    expect((document.querySelector("#ins-inspector") as HTMLButtonElement).disabled).toBe(true)
    expect(document.body.textContent).toContain("This is another inspector's visit")
    await type(document.querySelector("#ins-scheduledFor"), "2027-01-09")
    await click(button("Save"))
    expect(patched()).toEqual([{ inspectorAdminId: "ann", scheduledFor: "2027-01-09" }])
  })

  it("takes it over with the permission and a reason, never without one", async () => {
    show({ canChangeInspector: true })
    await click(button("Change"))
    expect(document.querySelector("#ins-reason")).toBeNull() // nothing taken yet
    await giveToBen()
    expect(button("Save")!.disabled).toBe(true)
    await type(document.querySelector("#ins-reason"), "on leave")
    expect(button("Save")!.disabled).toBe(true)
    await type(document.querySelector("#ins-reason"), "Ann is on leave this month")
    await click(button("Save"))
    expect(patched()).toEqual([{ inspectorAdminId: "ben", scheduledFor: "2027-01-04", reason: "Ann is on leave this month" }])
  })

  it("hands over one's own without being asked why", async () => {
    show({ canChangeInspector: true, othersVisit: false })
    await click(button("Change"))
    await giveToBen()
    expect(document.querySelector("#ins-reason")).toBeNull()
    await click(button("Save"))
    expect(patched()).toEqual([{ inspectorAdminId: "ben", scheduledFor: "2027-01-04" }])
  })
})
