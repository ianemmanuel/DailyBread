import { beforeEach, describe, expect, it, vi } from "vitest"
import type { NextFunction, Request, RequestHandler, Response } from "express"

/*
 * What a merchant's browser receives from its payout routes, through the real
 * controllers and services. The mocked reads answer as Prisma does: every
 * column of the row, and the whole CountryPaymentMethod it includes.
 */

const db = vi.hoisted(() => {
  // Adding an account encrypts its number: throwaway keys, so no .env is needed.
  process.env.PAYOUT_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString("base64")
  process.env.PAYOUT_BLIND_INDEX_KEY = Buffer.alloc(32, 2).toString("base64")
  const cipher = (of: string) => ["enc:v1", "iv", "tag", of].join(".")
  const METHOD = {
    id: "cpm-1", countryId: "ke", direction: "OUTBOUND", status: "ACTIVE",
    countryProviderAccountId: "secret-provider-account", ourAccountDetails: { paybill: "secret-paybill" }, verificationConfig: { key: "secret-config" },
    paymentMethod: { name: "M-Pesa", type: "MOBILE_MONEY", logoUrl: null, code: "MPESA" },
  }
  const ROW = {
    id: "acc-1", merchantId: "m-1", countryPaymentMethodId: "cpm-1", isDefault: false, isActive: true, deletedAt: null as Date | null,
    accountHolderName: "Jane Wanjiku", bankName: null, branchName: null, mobileNetwork: "SAFARICOM", paypalEmail: null, stripeAccountId: null,
    mobileNumber: cipher("mobile"), mobileNumberHash: "secret-hash", maskedDetails: { mobileNumber: "••••5678" },
    nameMatchScore: 0.1, riskFlags: ["DUPLICATE_IDENTIFIER"], verificationStatus: "VERIFIED", verificationMethod: "MANUAL",
    verificationFailureCode: "DUPLICATE_ACCOUNT", failureReason: null, verificationRef: "secret-ref", verificationMeta: { outcome: "secret-outcome" },
    verifiedAt: null, verifiedBy: "secret-admin-1", reviewedById: "secret-admin-2", reviewedAt: null, assignedReviewerId: "secret-admin-3", assignedAt: null,
    escalatedByAdminId: "secret-admin-4", escalatedAt: null, escalationReason: "secret-escalation-reason", claimedFromEscalation: true,
    deactivatedAt: null, deactivatedById: "secret-admin-5", deactivationReason: "secret-deactivation-reason",
    createdAt: new Date(0), updatedAt: new Date(0), countryPaymentMethod: METHOD,
  }
  const account = {
    findUnique: vi.fn(async (): Promise<typeof ROW | null> => ROW), findMany: async () => [ROW], findFirst: async () => ({ id: "acc-2" }),
    count: async () => 0, update: vi.fn(async () => ROW), updateMany: vi.fn(async () => ({ count: 1 })),
    create: async ({ data }: { data: object }) => ({ ...ROW, ...data }),
  }
  const prisma: Record<string, unknown> = {
    merchantPayoutAccount: account,
    merchantUser: { findUnique: async () => ({ id: "u-1" }) },
    merchantAccount: {
      findFirst: async () => ({ id: "m-1" }),
      findUnique: async () => ({ id: "m-1", countryId: "ke", status: "ACTIVE", legalBusinessName: "Jane Foods", ownerFirstName: "Jane", ownerLastName: "Wanjiku", country: { name: "Kenya" } }),
    },
    countryPaymentMethod: { findUnique: async () => METHOD },
    countryFinancialConfig: { findUnique: async () => null },
    documentTypeConfig: { findFirst: async () => null },
    merchantNotification: { create: async () => ({}) },
  }
  prisma.$transaction = async (work: unknown) => typeof work === "function" ? work(prisma) : Promise.all(work as Promise<unknown>[])
  return { ROW, account, prisma }
})

vi.mock("@repo/db", async (orig) => ({ ...(await orig<object>()), prisma: db.prisma }))
vi.mock("@/services/audit", () => ({ auditService: { log: vi.fn() } }))
vi.mock("@/lib/payout-verification/admin-review-notify", () => ({ notifyAdminsPayoutAccountNeedsReview: vi.fn() }))

import {
  handleAddPayoutAccount, handleGetPayoutAccount, handleListPayoutAccounts, handleRemovePayoutAccount, handleSetDefaultPayoutAccount,
} from "../controllers/merchant.payout.controller"

async function call(handler: RequestHandler, body: object = {}) {
  let raw = "", refused: unknown = null
  const res = { status: () => res, json: (b: unknown) => { raw = JSON.stringify(b); return res } } as unknown as Response
  const req = { params: { id: "acc-1" }, body, merchant: { user: { id: "u-1" }, account: { id: "m-1" } } } as unknown as Request
  await handler(req, res, ((err: unknown) => { refused = err }) as NextFunction)
  return { raw, refused, data: raw ? JSON.parse(raw).data : undefined }
}

const FIELDS = [
  "accountHolderName", "bankName", "branchName", "countryPaymentMethod", "countryPaymentMethodId", "createdAt", "failureReason", "id", "isActive",
  "isDefault", "masked", "merchantId", "mobileNetwork", "paypalEmail", "stripeAccountId", "updatedAt", "verificationStatus", "verifiedAt",
]

describe("a merchant's payout accounts", () => {
  beforeEach(() => { vi.clearAllMocks(); db.account.findUnique.mockResolvedValue(db.ROW) })

  it.each([
    ["add",  handleAddPayoutAccount, { countryPaymentMethodId: "cpm-1", accountHolderName: "Jane Wanjiku", mobileNetwork: "SAFARICOM", mobileNumber: "+254712345678" }],
    ["get",  handleGetPayoutAccount, {}],
    ["list", handleListPayoutAccounts, {}],
  ] as const)("%s: masked, with nothing internal", async (_name, handler, body) => {
    const { raw, refused, data } = await call(handler as RequestHandler, body)
    expect(refused).toBeNull()
    const account = Array.isArray(data) ? data[0] : data
    expect(Object.keys(account).sort()).toEqual(FIELDS)
    expect(account.countryPaymentMethod).toEqual({ paymentMethod: { name: "M-Pesa", type: "MOBILE_MONEY", logoUrl: null, code: "MPESA" } })
    expect(raw).not.toMatch(/enc:v1|secret-|DUPLICATE|254712345678|escalat|riskFlags/)
  })

  it.each([
    ["get", handleGetPayoutAccount], ["remove", handleRemovePayoutAccount], ["set default", handleSetDefaultPayoutAccount],
  ] as const)("%s: another merchant's account answers exactly as a missing or removed one", async (_name, handler) => {
    const answers = []
    for (const row of [null, { ...db.ROW, deletedAt: new Date(0) }, { ...db.ROW, merchantId: "m-2" }, { ...db.ROW, merchantId: "m-2", isActive: false }]) {
      db.account.findUnique.mockResolvedValue(row)
      const { raw, refused } = await call(handler as RequestHandler)
      const e = refused as { statusCode: number; code: string; message: string }
      answers.push([raw, e.statusCode, e.code, e.message])
    }
    expect(new Set(answers.map((a) => JSON.stringify(a)))).toEqual(new Set([JSON.stringify(["", 404, "NOT_FOUND", "Payout account not found"])]))
    expect(db.account.update).not.toHaveBeenCalled()
    expect(db.account.updateMany).not.toHaveBeenCalled()
  })
})
