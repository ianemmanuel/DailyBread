// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import type { GeographyCheckResult } from "@repo/types/admin-app"
import { cleanup, render } from "@/test/dom"
import { CheckResultPanel } from "./CheckResultPanel"

afterEach(cleanup)

const no = { effective: false }
const yes = { effective: true }
const base = {
  at: "2026-12-20T12:00:00.000Z",
  outcome: {
    registration: { allowed: false, reasons: [] },
    destinationEligibility: null,
    capabilities: { registration: no, ordering: no, platformDelivery: no, merchantDelivery: no, pickup: no, mealPlans: no },
  },
} satisfies Partial<GeographyCheckResult>

const placed: GeographyCheckResult = {
  at: base.at,
  country: { id: "c1", name: "Kenya", code: "KE", status: "ACTIVE", readyForMerchantOnboarding: true, readyForCustomerOperations: false },
  area: { id: "a1", name: "Nairobi West", publicName: "Nairobi", state: "AUTHORIZED", timezone: "Africa/Nairobi",
    outletRegistrationEnabled: true, externalPlatformDeliveryEnabled: true, externalMerchantDeliveryEnabled: false },
  outcome: {
    registration: { allowed: true, reasons: [] },
    destinationEligibility: { allowed: false, reasons: ["COUNTRY_NOT_OPEN", "LOCATION_RESTRICTED"] },
    capabilities: { registration: yes, ordering: no, platformDelivery: no, merchantDelivery: no, pickup: no, mealPlans: no },
  },
}

describe("CheckResultPanel", () => {
  it("shows the empty result as nothing covering the point, with nothing allowed", () => {
    const host = render(<CheckResultPanel result={{ ...base, country: null, area: null, zone: null, restrictions: [] }} />)
    expect(host.textContent).toContain("No marketplace area you can see covers this point")
    expect(host.textContent).toContain("Outlet registration: not allowed")
    expect(host.querySelectorAll('[aria-label="yes"]').length).toBe(0)
  })

  it("shows the server's decisions and reasons", () => {
    const host = render(<CheckResultPanel result={placed} />)
    expect(host.textContent).toContain("Nairobi West")
    expect(host.textContent).toContain("not ready for customers")
    expect(host.textContent).toContain("Outlet registration: allowed")
    expect(host.textContent).toContain("As a delivery destination: not allowed")
    expect(host.textContent).toContain("The country is not open for this")
    expect(host.textContent).toContain("A restriction applies here")
  })

  it("omits the sections the admin may not read", () => {
    const host = render(<CheckResultPanel result={placed} />)
    expect(host.textContent).not.toContain("Restrictions applying here")
    expect(host.textContent).not.toContain("operational zone")
  })

  it("shows the zone and restrictions when present", () => {
    const host = render(<CheckResultPanel result={{
      ...placed,
      zone: { id: "z1", name: "CBD", publicName: "CBD", state: "ACTIVE", orderingEnabled: true, platformDeliveryEnabled: true,
        merchantDeliveryEnabled: true, pickupEnabled: true, mealPlansEnabled: false },
      restrictions: [{ id: "r1", targetKind: "BOUNDARY", targetId: null, category: "SECURITY", reason: "Road closure",
        effects: { blocksRegistration: false, blocksOrdering: true, blocksPlatformDelivery: false, blocksMerchantDelivery: false, blocksPickup: false },
        startsAt: "2026-12-20T10:00:00.000Z", endsAt: null }],
    }} />)
    expect(host.textContent).toContain("Zone CBD")
    expect(host.textContent).toContain("Road closure")
    expect(host.textContent).toContain("until lifted")
    expect(host.querySelector('a[href="/geography/restrictions/r1"]')).not.toBeNull()
  })
})
