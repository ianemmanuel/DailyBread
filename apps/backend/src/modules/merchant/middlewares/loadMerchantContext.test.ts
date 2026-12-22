import { beforeEach, describe, expect, it, vi } from "vitest"

/*
 * The merchant a login acts for is its ACTIVE membership (merchant PLAN 1.3),
 * never MerchantAccount.userId: a removed applicant must lose access, and an
 * invited member must reach the merchant that invited them.
 */
const findUnique = vi.fn()
const findApplication = vi.fn()
vi.mock("@repo/db", () => ({
  prisma: { merchantUser: { findUnique: (...a: unknown[]) => findUnique(...a) }, merchantApplication: { findFirst: (...a: unknown[]) => findApplication(...a) } },
  MerchantApplicationStatus: { APPROVED: "APPROVED" },
}))
vi.mock("@/lib/pino/logger", () => {
  const silent: any = { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }
  silent.child = () => silent
  return { logger: silent }
})

const { loadMerchantContext } = await import("./loadMerchantContext")

const account = (id: string, status = "ACTIVE") => ({
  id, status, countryId: "c", merchantTypeId: "t", legalBusinessName: "X", suspensionReason: null, suspendedAt: null, suspensionUntil: null,
})
const user = (over: Record<string, unknown>) => ({
  id: "u1", email: "u@example.test", isActive: true, isDeleted: false, isBanned: false, banReason: null, bannedAt: null,
  memberships: [], merchantAccount: null, ...over,
})

async function run() {
  const req: any = { merchantClerkUserId: "user_x" }
  let err: unknown
  await loadMerchantContext(req, {} as any, (e?: unknown) => { err = e })
  return { ctx: req.merchant, err }
}

beforeEach(() => { findUnique.mockReset(); findApplication.mockReset().mockResolvedValue(null) })

describe("loadMerchantContext resolves the merchant through membership", () => {
  it("an invited, restricted manager acts for the inviting merchant with its scope", async () => {
    findUnique.mockResolvedValue(user({
      memberships: [{ id: "m1", role: "OUTLET_MANAGER", outletScope: "RESTRICTED", outlets: [{ outletId: "o1" }], merchant: account("acc-1") }],
    }))
    const { ctx } = await run()
    expect(ctx.account.id).toBe("acc-1")
    expect(ctx.state).toBe("ACTIVE")
    expect(ctx.member).toMatchObject({ id: "m1", role: "OUTLET_MANAGER", outletScope: "RESTRICTED", outletIds: ["o1"] })
    expect(ctx.member.permissions).not.toContain("members.manage")
  })

  it("a removed applicant no longer acts for the account it applied for", async () => {
    findUnique.mockResolvedValue(user({
      merchantAccount: { ...account("acc-1"), members: [{ merchantUserId: "u1" }] }, // its (REMOVED) row exists
    }))
    const { ctx } = await run()
    expect(ctx.account).toBeNull()
    expect(ctx.member).toBeNull()
  })

  it("an applied-for account without a membership gives nothing: approval creates both", async () => {
    findUnique.mockResolvedValue(user({ merchantAccount: { ...account("acc-1"), members: [] } }))
    const { ctx } = await run()
    expect(ctx.account).toBeNull()
    expect(ctx.member).toBeNull()
  })

  it("reads the newest application, and a withdrawn one as WITHDRAWN", async () => {
    findUnique.mockResolvedValue(user({}))
    findApplication.mockResolvedValue({ id: "a2", status: "WITHDRAWN", submittedAt: null, reviewedAt: null, approvedAt: null })
    const { ctx } = await run()
    expect(ctx.state).toBe("WITHDRAWN")
    expect(findApplication.mock.calls[0]![0].orderBy).toEqual({ createdAt: "desc" })
  })

  it("an overturned ban leaves nothing in progress: they may apply again", async () => {
    findUnique.mockResolvedValue(user({}))
    const approved = { id: "a1", status: "APPROVED", submittedAt: null, reviewedAt: null, approvedAt: null }
    findApplication.mockResolvedValue({ ...approved, merchantAccount: { identityReleasedAt: new Date() } })
    expect((await run()).ctx).toMatchObject({ state: "NOT_STARTED", application: null, account: null })
    // Any other merchant they no longer act for stays as it was, and the relation never leaks.
    findApplication.mockResolvedValue({ ...approved, merchantAccount: { identityReleasedAt: null } })
    const { ctx } = await run()
    expect(ctx.state).toBe("PENDING_REVIEW")
    expect(ctx.application).not.toHaveProperty("merchantAccount")
  })

  it("a banned merchant reads as BANNED", async () => {
    findUnique.mockResolvedValue(user({
      memberships: [{ id: "m1", role: "MERCHANT_ADMIN", outletScope: "ALL", outlets: [], merchant: account("acc-1", "BANNED") }],
    }))
    const { ctx } = await run()
    expect(ctx.state).toBe("BANNED")
  })

  it("asks only for ACTIVE memberships of live merchants", async () => {
    findUnique.mockResolvedValue(user({}))
    await run()
    const select = findUnique.mock.calls[0]![0].select
    expect(select.memberships.where).toEqual({ status: "ACTIVE", merchant: { deletedAt: null } })
  })
})
