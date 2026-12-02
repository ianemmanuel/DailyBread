import { describe, it, expect } from "vitest"
import { buildMerchantSessionResponse } from "./merchant.session.service"
import type { MerchantContext } from "@repo/types/backend"

/*
 * buildMerchantSessionResponse is a pure transform — no DB. goLiveStatus is
 * deliberately null here; the session controller attaches the authoritative
 * getMerchantGoLiveStatus result for an ACTIVE merchant (needs a DB call, kept
 * out of the pure transform — same pattern as the admin session).
 */

const baseUser: MerchantContext["user"] = {
  id: "vu-1", email: "v@example.com", isActive: true, isBanned: false, banReason: null, bannedAt: null,
}

describe("buildMerchantSessionResponse", () => {
  it("passes lifecycle fields straight through and defaults goLiveStatus to null", () => {
    const ctx: MerchantContext = { user: baseUser, application: null, account: null, state: "NOT_STARTED" }
    expect(buildMerchantSessionResponse(ctx)).toEqual({
      state        : "NOT_STARTED",
      merchantUser   : baseUser,
      application  : null,
      merchantAccount: null,
      goLiveStatus : null,
    })
  })

  it("carries an ACTIVE account through with goLiveStatus still null (controller fills it)", () => {
    const account = {
      id: "va-1", status: "ACTIVE" as const, countryId: "c1", merchantTypeId: "vt1",
      legalBusinessName: "Acme", suspensionReason: null, suspendedAt: null, suspensionUntil: null,
    }
    const res = buildMerchantSessionResponse({ user: baseUser, application: null, account, state: "ACTIVE" })
    expect(res.merchantAccount).toBe(account)
    expect(res.state).toBe("ACTIVE")
    expect(res.goLiveStatus).toBeNull()
  })
})
