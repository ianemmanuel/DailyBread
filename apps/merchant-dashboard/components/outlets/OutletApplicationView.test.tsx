// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import type { OutletApplicationDetail } from "@repo/types/merchant-app"
import { OutletApplicationView } from "./OutletApplicationView"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))

const base: OutletApplicationDetail = {
  id: "a1", kind: "NEW_OUTLET", outletId: null, status: "DRAFT", submittedAt: null, createdAt: "2026-12-01T00:00:00.000Z",
  operatingFormatId: "f1", cityId: "c1", name: "Westlands", addressLine1: "1 Road", addressLine2: null, neighborhood: null, postalCode: null,
  latitude: -1.2, longitude: 36.8, phone: null, email: null, bio: null, deliveryRadius: null, deliveryFeeMinor: 15000, minimumOrderMinor: 0,
  city: { id: "c1", name: "Nairobi" }, operatingFormat: { id: "f1", name: "Restaurant", code: "RESTAURANT" },
  requirements: [], progress: { requiredTotal: 0, uploadedRequired: 0, uploadedTotal: 0, isComplete: true, percentage: 100 },
  missingFields: [], missingRequired: [], timeline: [], canEdit: true, canSubmit: true, canWithdraw: true,
}
const text = (patch: Partial<OutletApplicationDetail>) =>
  renderToStaticMarkup(<OutletApplicationView application={{ ...base, ...patch }} currency={{ code: "KES", symbol: "KSh", minorUnitDigits: 2 }} />)

describe("OutletApplicationView", () => {
  it("offers what the backend allows, and nothing while it is reviewed", () => {
    expect(text({})).toContain("Submit for review")
    const reviewed = text({ status: "UNDER_REVIEW", canEdit: false, canSubmit: false, canWithdraw: false })
    for (const label of ["Submit for review", "Withdraw application", "Edit details"]) expect(reviewed).not.toContain(label)
  })

  it("lists what is missing before a submission", () => {
    const html = text({ canSubmit: false, missingFields: [{ field: "location", message: "Map location is required" }], missingRequired: [{ documentTypeId: "d", name: "Health permit" }] })
    expect(html).toContain("Map location is required")
    expect(html).toContain("Health permit: upload a valid document")
  })

  it("shows each requested change with what it is about", () => {
    const html = text({
      status: "NEEDS_REVISION", canWithdraw: false,
      timeline: [{ event: "REVISION_REQUESTED", at: "2026-12-02T00:00:00.000Z", message: "Two things", items: [
        { target: "DOCUMENT", field: null, documentTypeId: "d", documentTypeName: "Health permit", message: "It is blurred" }] }],
    })
    expect(html).toContain("Health permit: </span>It is blurred")
    expect(html).toContain("Submit again")
  })

  it("keeps a zero amount apart from one that was not given", () => {
    expect(text({ minimumOrderMinor: null }).match(/Not given/g)!.length).toBe(text({}).match(/Not given/g)!.length + 1)
  })
})
