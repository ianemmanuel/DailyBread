import { describe, expect, it, vi } from "vitest"
import type { MerchantSessionData, MerchantSetupStatus } from "@repo/types/merchant-app"
import { setupBannerCopy } from "@/components/dashboard/layout/SetupBanner"

vi.mock("server-only", () => ({}))
vi.mock("next/navigation", () => ({ redirect: vi.fn() }))
vi.mock("@/lib/api/server", () => ({ backendFetch: vi.fn(), BackendApiError: class extends Error {} }))

import { isSellingReady } from "./merchant/guards"

const setup = (over: Partial<MerchantSetupStatus> = {}): MerchantSetupStatus => ({
  hasVerifiedPayoutAccount: true, payoutAccountState: "VERIFIED", hasProfile: true, isProfileReviewClear: true,
  hasActiveOutlet: true, operational: true, outstanding: [], ...over,
})
const session = (setupStatus: MerchantSetupStatus | null, state = "ACTIVE") => ({ state, setupStatus }) as MerchantSessionData

describe("isSellingReady", () => {
  it("is the server's answer", () => {
    expect(isSellingReady(session(setup()))).toBe(true)
    expect(isSellingReady(session(setup({ operational: false })))).toBe(false)
  })
  it("does not send a merchant back to setup because the answer could not be read", () => {
    expect(isSellingReady(session(null))).toBe(true)
  })
  it("is never true of a merchant that is not ACTIVE", () => {
    expect(isSellingReady(session(null, "SUSPENDED"))).toBe(false)
    expect(isSellingReady(null)).toBe(false)
  })
})

describe("the setup banner", () => {
  it("names what is outstanding", () => {
    const copy = setupBannerCopy(setup({ operational: false, outstanding: ["PROFILE", "OUTLET"] }), true)
    expect(copy?.message).toContain("your business profile and at least one active location")
    expect(copy?.href).toBe("/setup")
  })
  it("never gives a payout account as the reason customers can't order", () => {
    const unpaid = { hasVerifiedPayoutAccount: false, payoutAccountState: "NONE", operational: false } as const
    const copy = setupBannerCopy(setup({ ...unpaid, outstanding: ["VERIFIED_PAYOUT_ACCOUNT", "OUTLET"] }), true)
    expect(copy?.message).toContain("You still need at least one active location.")
    expect(copy?.message).not.toMatch(/payout/i)
    expect(setupBannerCopy(setup({ ...unpaid, outstanding: ["VERIFIED_PAYOUT_ACCOUNT"] }), true)?.href).toBe("/outlets")
  })
  it("points at the locations when setup is done and none may trade", () => {
    expect(setupBannerCopy(setup({ operational: false }), true)?.href).toBe("/outlets")
  })
  it("reminds whoever handles money, and nobody else, of a missing payout account", () => {
    const status = setup({ hasVerifiedPayoutAccount: false, payoutAccountState: "NONE", outstanding: ["VERIFIED_PAYOUT_ACCOUNT"] })
    expect(setupBannerCopy(status, true)?.href).toBe("/settings/payouts")
    expect(setupBannerCopy(status, false)).toBeNull()
    expect(setupBannerCopy(setup(), true)).toBeNull()
  })
})
