import { describe, expect, it } from "vitest"
import { presentPayoutAccount, presentPayoutAccountForAdmin, presentPayoutDecision } from "./merchant.payoutPresentation"

/*
 * Every column of MerchantPayoutAccount, with something in each, as Prisma
 * returns it with its payment method. Nothing here may reach a client unless a
 * presenter names it.
 */
const cipher = (of: string) => ["enc:v1", "iv", "tag", of].join(".")
const ROW = {
  id: "acc-1", merchantId: "m-1", countryPaymentMethodId: "cpm-1", isDefault: false, isActive: true,
  accountHolderName: "Jane Wanjiku", bankName: "Test Bank", branchName: "Westlands", mobileNetwork: null, paypalEmail: null, stripeAccountId: null,
  bankCode: cipher("bank"), branchCode: cipher("branch"), accountNumber: cipher("number"), swiftCode: cipher("swift"),
  iban: cipher("iban"), routingNumber: cipher("routing"), mobileNumber: cipher("mobile"),
  accountNumberHash: "secret-hash-1", mobileNumberHash: "secret-hash-2",
  maskedDetails: { accountNumber: "••••7890", note: "secret-mask-note" },
  nameMatchScore: 0.42, riskFlags: ["DUPLICATE_IDENTIFIER"],
  verificationStatus: "REQUIRES_REVIEW", verificationMethod: "FINANCE_BANK_RESOLUTION", verificationFailureCode: "DUPLICATE_ACCOUNT",
  failureReason: "Your payout account needs a manual review before it can be used.",
  verificationRef: "secret-provider-ref", verificationMeta: { outcome: "secret-provider-detail" },
  verifiedAt: null, verifiedBy: "secret-admin-1",
  reviewedById: "secret-admin-2", reviewedAt: "2026-12-01T00:00:00.000Z", assignedReviewerId: "secret-admin-3", assignedAt: "2026-12-01T00:00:00.000Z",
  escalatedByAdminId: "secret-admin-4", escalatedAt: "2026-12-01T00:00:00.000Z", escalationReason: "secret-escalation-reason", claimedFromEscalation: true,
  deactivatedAt: "2026-12-01T00:00:00.000Z", deactivatedById: "secret-admin-5", deactivationReason: "secret-deactivation-reason", deletedAt: null,
  createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
  aColumnAddedLater: "secret-new-column",
  countryPaymentMethod: {
    id: "cpm-1", countryProviderAccountId: "secret-provider-account", ourAccountDetails: { paybill: "secret-paybill" }, verificationConfig: { secret: "secret-config" },
    paymentMethod: { name: "Bank transfer", type: "BANK", logoUrl: null, code: "BANK" },
  },
}
const METHOD = { paymentMethod: ROW.countryPaymentMethod.paymentMethod }
const leaks = (out: unknown) => JSON.stringify(out).match(/enc:v1|secret-[\w-]+/g) ?? []

describe("presentPayoutAccount, the merchant's", () => {
  it("returns exactly these fields", () => {
    expect(presentPayoutAccount(ROW)).toEqual({
      id: "acc-1", merchantId: "m-1", countryPaymentMethodId: "cpm-1", isDefault: false, isActive: true,
      accountHolderName: "Jane Wanjiku", bankName: "Test Bank", branchName: "Westlands", mobileNetwork: null, paypalEmail: null, stripeAccountId: null,
      verificationStatus: "REQUIRES_REVIEW", failureReason: ROW.failureReason, verifiedAt: null, createdAt: ROW.createdAt, updatedAt: ROW.updatedAt,
      masked: { accountNumber: "••••7890" }, countryPaymentMethod: METHOD,
    })
  })

  it("lets nothing internal out, in any form", () => {
    const out = presentPayoutAccount(ROW)
    expect(leaks(out)).toEqual([])
    expect(JSON.stringify(out)).not.toMatch(/DUPLICATE|FINANCE_BANK|riskFlags|nameMatchScore|escalat|assigned|reviewed|deactivat/i)
  })

  it("answers null when no masked form was captured", () => {
    expect(presentPayoutAccount({ ...ROW, maskedDetails: null }).masked).toBeNull()
  })
})

describe("presentPayoutAccountForAdmin, the ERP merchant page's", () => {
  const BASE = [
    "accountHolderName", "bankName", "branchName", "countryPaymentMethod", "createdAt", "failureReason", "id", "isActive", "isDefault", "masked",
    "mobileNetwork", "paypalEmail", "stripeAccountId", "verificationMethod", "verificationStatus", "verifiedAt",
  ]

  it("gives a reader the account without its risk signals", () => {
    const out = presentPayoutAccountForAdmin(ROW, { includeRiskSignals: false })
    expect(Object.keys(out).sort()).toEqual(BASE)
    expect(leaks(out)).toEqual([])
  })

  it("adds the two risk signals for who decides, and nothing else", () => {
    const out = presentPayoutAccountForAdmin(ROW, { includeRiskSignals: true })
    expect(Object.keys(out).sort()).toEqual([...BASE, "nameMatchScore", "riskFlags"].sort())
    expect(out).toMatchObject({ riskFlags: ["DUPLICATE_IDENTIFIER"], nameMatchScore: 0.42 })
    expect(leaks(out)).toEqual([])
  })
})

describe("presentPayoutDecision", () => {
  it("says what was decided and why, and not by whom", () => {
    const out = presentPayoutDecision(ROW)
    expect(out).toMatchObject({ verificationFailureCode: "DUPLICATE_ACCOUNT", deactivationReason: ROW.deactivationReason })
    expect(leaks(out)).toEqual([ROW.deactivationReason])
  })
})
