import { beforeEach, describe, expect, it, vi } from "vitest"
import type { NextFunction, Request, RequestHandler, Response } from "express"

/*
 * What the ERP's browser receives when an admin verifies, rejects or
 * deactivates a payout account, through the real controllers of both route
 * families. The mocked update answers as Prisma does: every column, unless a
 * `select` narrows it.
 */

const { ROW, update, find, findMerchant, hold, logged, audit } = vi.hoisted(() => {
  const cipher = (of: string) => ["enc:v1", "iv", "tag", of].join(".")
  const ROW = {
    id: "acc-1", merchantId: "m-1", countryPaymentMethodId: "cpm-1", isDefault: false, isActive: true, deletedAt: null,
    accountHolderName: "Holder", bankName: "Test Bank", branchName: null, mobileNetwork: null, paypalEmail: null, stripeAccountId: null,
    bankCode: cipher("bank"), branchCode: cipher("branch"), accountNumber: cipher("number"), swiftCode: cipher("swift"),
    iban: cipher("iban"), routingNumber: cipher("routing"), mobileNumber: cipher("mobile"),
    accountNumberHash: "lookup-hash-of-the-number", mobileNumberHash: "lookup-hash-of-the-mobile",
    maskedDetails: { accountNumber: "••••7890" }, nameMatchScore: 0.4, riskFlags: ["DUPLICATE_IDENTIFIER"],
    verificationStatus: "REQUIRES_REVIEW", verificationMethod: "FORMAT_CHECKS", verificationFailureCode: null, failureReason: null,
    verificationRef: "provider-reference", verificationMeta: { outcome: "provider-detail" },
    verifiedAt: null, verifiedBy: null, reviewedById: null, reviewedAt: null,
    deactivatedAt: null, deactivatedById: null, deactivationReason: null,
  }
  const update = vi.fn(async ({ data, select }: { data: object; select?: Record<string, boolean> }) => {
    const after = { ...ROW, ...data } as Record<string, unknown>
    return select ? Object.fromEntries(Object.keys(select).map((k) => [k, after[k]])) : after
  })
  const MERCHANT = { id: "m-1", countryId: "ke", legalBusinessName: "ZZ", payoutHoldStatus: "NONE", payoutHoldReason: null }
  return {
    ROW, update,
    find        : vi.fn(async (): Promise<object | null> => ({ ...ROW, merchant: MERCHANT })),
    findMerchant: vi.fn(async (): Promise<object | null> => MERCHANT),
    hold        : vi.fn(async () => ({ payoutHoldStatus: "HELD" })),
    logged      : [] as unknown[],
    audit       : vi.fn(),
  }
})

vi.mock("@repo/db", async (orig) => ({
  ...(await orig<object>()),
  prisma: {
    merchantPayoutAccount: {
      findUnique: find,
      count: async () => 0,
      update,
    },
    merchantAccount: { findUnique: findMerchant, findUniqueOrThrow: findMerchant, update: hold },
    adminUser: { findMany: async () => [] },
  },
}))
vi.mock("@/services/audit", () => ({ auditService: { log: audit } }))
vi.mock("@/lib/pino/logger", () => {
  const write = (...line: unknown[]) => { logged.push(line) }
  const logger = { info: write, warn: write, error: write, debug: write, child: () => logger }
  return { logger }
})
vi.mock("./admin.payoutReview.service", async (orig) => ({ ...(await orig<object>()), assertPayoutReviewClaimedByActor: async () => {} }))

import { AdminPermissions } from "@repo/types/enums"
import { requirePermission } from "@/modules/admin/middleware"
import {
  handlePlacePayoutHold, handleRejectPayoutAccount, handleReleasePayoutHold, handleVerifyPayoutAccount,
} from "../controllers/admin.merchant.payout.controller"
import {
  handleDeactivatePayoutAccount, handleFinanceRejectPayoutAccount, handleFinanceVerifyPayoutAccount, handleFlagPayoutAccount,
} from "../controllers/admin.finance.controller"

type Scope = { isGlobal: boolean; countryIds: string[] }
const GLOBAL: Scope = { isGlobal: true, countryIds: [] }

async function answer(handler: RequestHandler, scope = GLOBAL, reason = "Name does not match"): Promise<{ raw: string; data: Record<string, unknown> }> {
  let raw = ""
  const res = { status: () => res, json: (body: unknown) => { raw = JSON.stringify(body); return res } } as unknown as Response
  const req = {
    params: { id: "m-1", accountId: "acc-1" }, body: { reason },
    adminUser: { id: "admin-1" }, adminScope: scope,
  } as unknown as Request
  await handler(req, res, ((err: unknown) => { throw err }) as NextFunction)
  return { raw, data: JSON.parse(raw).data }
}

const FIELDS = [
  "deactivatedAt", "deactivationReason", "failureReason", "id", "isActive", "isDefault", "masked", "merchantId",
  "reviewedAt", "verificationFailureCode", "verificationStatus", "verifiedAt",
]

describe("an admin's payout account decision", () => {
  beforeEach(() => { vi.clearAllMocks(); logged.length = 0 })

  it.each([
    ["verify, merchant page", handleVerifyPayoutAccount,         { verificationStatus: "VERIFIED", isDefault: true }],
    ["verify, Finance",       handleFinanceVerifyPayoutAccount,  { verificationStatus: "VERIFIED", isDefault: true }],
    ["reject, merchant page", handleRejectPayoutAccount,         { verificationStatus: "FAILED", failureReason: "Name does not match" }],
    ["reject, Finance",       handleFinanceRejectPayoutAccount,  { verificationStatus: "FAILED", failureReason: "Name does not match" }],
    ["deactivate",            handleDeactivatePayoutAccount,     { isActive: false, deactivationReason: "Name does not match" }],
  ] as const)("%s: says what was decided, masked, and nothing more", async (_name, handler, decided) => {
    const { raw, data } = await answer(handler)
    expect(update).toHaveBeenCalledOnce()
    expect(data).toMatchObject({ id: "acc-1", masked: { accountNumber: "••••7890" }, ...decided })
    expect(Object.keys(data).sort()).toEqual(FIELDS)
    for (const secret of ["enc:v1", "lookup-hash", "provider-", "DUPLICATE_IDENTIFIER"]) expect(raw).not.toContain(secret)
  })
})

describe("who may reach a payout account", () => {
  beforeEach(() => { vi.clearAllMocks() })
  const KE: Scope = { isGlobal: false, countryIds: ["ke"] }, UG: Scope = { isGlobal: false, countryIds: ["ug"] }
  const refusal = async (handler: RequestHandler, scope: Scope) => {
    const e = await answer(handler, scope).then(() => { throw new Error("was answered") }, (err: unknown) => err as { statusCode: number; code: string; message: string })
    return [e.statusCode, e.code, e.message]
  }
  const NOT_FOUND = [404, "NOT_FOUND", "Payout account not found"]
  const at = (over: object) => find.mockResolvedValueOnce({ ...ROW, merchant: { id: "m-1", countryId: "ke", legalBusinessName: "ZZ" }, ...over })

  it.each([
    ["verify, merchant page", handleVerifyPayoutAccount], ["reject, merchant page", handleRejectPayoutAccount],
    ["verify, Finance", handleFinanceVerifyPayoutAccount], ["reject, Finance", handleFinanceRejectPayoutAccount],
    ["deactivate", handleDeactivatePayoutAccount], ["flag", handleFlagPayoutAccount],
  ] as const)("%s: missing, removed and out of scope are one answer", async (_name, handler) => {
    find.mockResolvedValueOnce(null)
    expect(await refusal(handler, KE)).toEqual(NOT_FOUND)
    at({ deletedAt: new Date(0) })
    expect(await refusal(handler, KE)).toEqual(NOT_FOUND)
    expect(await refusal(handler, UG)).toEqual(NOT_FOUND)
    expect(update).not.toHaveBeenCalled()
  })

  it.each([["verify", handleVerifyPayoutAccount], ["reject", handleRejectPayoutAccount]] as const)(
    "%s: another merchant's account is not found under this one, in or out of scope", async (_name, handler) => {
      for (const scope of [GLOBAL, KE, UG]) {
        at({ merchantId: "m-2" })
        expect(await refusal(handler, scope)).toEqual(NOT_FOUND)
      }
      expect(update).not.toHaveBeenCalled()
    })

  it.each([["place", handlePlacePayoutHold], ["release", handleReleasePayoutHold]] as const)(
    "%s a hold: a merchant out of scope is not found, whatever its hold", async (_name, handler) => {
      const missing = [404, "NOT_FOUND", "Merchant account not found"]
      findMerchant.mockResolvedValueOnce(null)
      expect(await refusal(handler, KE)).toEqual(missing)
      expect(await refusal(handler, UG)).toEqual(missing)
      findMerchant.mockResolvedValueOnce({ id: "m-1", countryId: "ke", payoutHoldStatus: "HELD" })
      expect(await refusal(handler, UG)).toEqual(missing)
      expect(hold).not.toHaveBeenCalled()
    })

  it("an admin in scope gets through", async () => {
    expect((await answer(handleVerifyPayoutAccount, KE)).data.id).toBe("acc-1")
  })

  it("an admin without the permission is refused before any account is looked up", () => {
    const next = vi.fn()
    const gate = requirePermission(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_MANAGE)
    gate({ adminPermissions: [AdminPermissions.MERCHANTS_ACCOUNTS_READ] } as unknown as Request, {} as Response, next)
    expect(next.mock.calls[0]![0]).toMatchObject({ statusCode: 403, code: "FORBIDDEN" })
    expect(find).not.toHaveBeenCalled()
  })
})

describe("an admin's reason", () => {
  beforeEach(() => { vi.clearAllMocks(); logged.length = 0 })
  const reason = "Statement shows account " + "0123456789" + " of someone else"

  it.each([
    ["reject",     handleRejectPayoutAccount],
    ["deactivate", handleDeactivatePayoutAccount],
    ["hold",       handlePlacePayoutHold],
    ["flag",       handleFlagPayoutAccount],
  ] as const)("%s: is audited, and never logged", async (_name, handler) => {
    await answer(handler, GLOBAL, reason)
    expect(logged).toHaveLength(1)
    expect(logged[0]).toMatchObject([{ merchantId: "m-1", actorId: "admin-1" }, expect.any(String)])
    expect(JSON.stringify(logged)).not.toContain("0123456789")
    expect(JSON.stringify(audit.mock.calls)).toContain(reason)
  })

  it("verify logs the decision alone", async () => {
    await answer(handleVerifyPayoutAccount, GLOBAL, reason)
    expect(logged).toHaveLength(1)
    expect(JSON.stringify(logged)).not.toContain("0123456789")
  })
})
