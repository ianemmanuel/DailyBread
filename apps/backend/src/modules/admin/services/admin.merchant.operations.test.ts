import { describe, expect, it, vi } from "vitest"
import { AdminPermissions } from "@repo/types/enums"

/* What GET /merchants/accounts/:id/operations answers, by permission and scope. */

const { findUnique } = vi.hoisted(() => {
  const account = {
    id: "acc-1", merchantId: "m-1", isDefault: true, isActive: true, accountHolderName: "Jane", bankName: "Test Bank", branchName: null, mobileNetwork: null,
    paypalEmail: null, stripeAccountId: null, accountNumber: ["enc:v1", "x"].join("."), accountNumberHash: "secret-hash", mobileNumberHash: null,
    maskedDetails: { accountNumber: "••••7890" }, riskFlags: ["DUPLICATE_IDENTIFIER"], nameMatchScore: 0.2, verificationStatus: "REQUIRES_REVIEW",
    verificationMethod: "FORMAT_CHECKS", verificationFailureCode: "DUPLICATE_ACCOUNT", failureReason: null, verificationRef: "secret-ref",
    verificationMeta: { outcome: "secret-outcome" }, reviewedById: "secret-admin", assignedReviewerId: "secret-admin", escalatedByAdminId: "secret-admin",
    escalationReason: "secret-escalation", deactivationReason: "secret-deactivation", verifiedAt: null, createdAt: new Date(0),
    countryPaymentMethod: { ourAccountDetails: { paybill: "secret-paybill" }, paymentMethod: { name: "Bank", type: "BANK", code: "BANK" } },
  }
  return { findUnique: vi.fn(async (): Promise<object | null> => ({ countryId: "ke", status: "ACTIVE", deletedAt: null, payoutAccounts: [account] })) }
})
vi.mock("@repo/db", async (orig) => ({
  ...(await orig<object>()),
  prisma: { merchantAccount: { findUnique }, merchantPayoutAccount: { findMany: async () => [{ id: "acc-1", accountNumberHash: "secret-hash", mobileNumberHash: null }], count: async () => 2 } },
}))

import { getMerchantAccountOperations } from "./admin.merchant.service"

const KE = { isGlobal: false, countryIds: ["ke"] } as unknown as Parameters<typeof getMerchantAccountOperations>[1]
const UG = { isGlobal: false, countryIds: ["ug"] } as unknown as typeof KE

describe("a merchant's Finance slice in the ERP", () => {
  it("shows a reader the accounts without any risk signal", async () => {
    const out = await getMerchantAccountOperations("m-1", KE, [AdminPermissions.MERCHANTS_ACCOUNTS_READ])
    expect(out.payoutAccounts[0]).toMatchObject({ id: "acc-1", masked: { accountNumber: "••••7890" }, duplicateElsewhere: 0 })
    expect(JSON.stringify(out)).not.toMatch(/enc:v1|secret-|DUPLICATE|riskFlags|nameMatchScore/)
  })

  it("adds the risk signals for who decides on accounts, and still nothing internal", async () => {
    const out = await getMerchantAccountOperations("m-1", KE, [AdminPermissions.MERCHANTS_ACCOUNTS_READ, AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_MANAGE])
    expect(out.payoutAccounts[0]).toMatchObject({ riskFlags: ["DUPLICATE_IDENTIFIER"], nameMatchScore: 0.2, duplicateElsewhere: 2 })
    expect(JSON.stringify(out)).not.toMatch(/enc:v1|secret-/)
  })

  it("answers a merchant out of scope as a missing one", async () => {
    const refusals = [await getMerchantAccountOperations("m-1", UG).catch((e) => e)]
    findUnique.mockResolvedValueOnce(null)
    refusals.push(await getMerchantAccountOperations("m-1", KE).catch((e) => e))
    for (const e of refusals) expect(e).toMatchObject({ statusCode: 404, code: "NOT_FOUND", message: "Merchant account not found" })
  })
})
