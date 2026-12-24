import { expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import type { OutletReadinessPolicy } from "@repo/types/admin-app"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
import { ReadinessPolicies } from "./ReadinessPolicies"

const policy: OutletReadinessPolicy = {
  id: "p1", countryId: "ke", cityId: "nbo", merchantTypeId: null, operatingFormatId: "gone", activation: "MANUAL", finance: null, catalogue: null,
  inspection: "REQUIRED", reason: "Pilot", financeLegalBasis: null, endedAt: null, createdAt: "", updatedAt: "",
}
const html = (canManage: boolean, policies = [policy]) => renderToStaticMarkup(
  <ReadinessPolicies country={{ id: "ke", name: "Kenya" }} policies={policies} canManage={canManage}
    fallback={{ activation: "AUTOMATIC", finance: "ADVISORY", catalogue: "REQUIRED" }}
    choices={{ cities: [{ id: "nbo", name: "Nairobi" }], merchantTypes: [], operatingFormats: [] }} />)

it("says what a policy covers and states, and nothing it leaves unsaid", () => {
  const out = html(false)
  expect(out).toContain("Nairobi · Operating format no longer offered")
  expect(out).toContain("By an admin")
  expect(out.match(/Verified payout account/g)).toHaveLength(1) // the default's only
})
it("names the law behind a required payout account", () => {
  expect(html(false)).not.toContain("required by:")
  expect(html(false, [{ ...policy, finance: "REQUIRED", financeLegalBasis: "ZZ Payments Act 2020, s. 4" }])).toContain("ZZ Payments Act 2020, s. 4")
})
it("offers changes only to those who may make them", () => {
  expect(html(false)).not.toContain("New policy")
  expect(html(true)).toContain("New policy")
})
