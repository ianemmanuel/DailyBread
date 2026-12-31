import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Request, Response } from "express"

const findUnique = vi.fn()
vi.mock("@repo/db", () => ({
  prisma: { consumerAccount: { findUnique } },
  ConsumerStatus: { ACTIVE: "ACTIVE", SUSPENDED: "SUSPENDED", DELETED: "DELETED" },
}))
vi.mock("@/env", () => ({ env: { CUSTOMER_SUPPORT_EMAIL: "help@example.test" } }))
vi.mock("@/lib/pino/logger", () => ({ logger: { child: () => ({ warn: vi.fn() }) } }))

const { loadCustomerContext, suspendedMessage } = await import("./loadCustomerContext")

/** What the chain in front of every customer route Express still serves answers. */
async function load(row: unknown) {
  findUnique.mockResolvedValue(row)
  const req = { customerClerkUserId: "user_1" } as unknown as Request & { customer?: unknown }
  const next = vi.fn()
  await loadCustomerContext(req, {} as Response, next)
  return { customer: req.customer, error: next.mock.calls[0]![0] as { statusCode: number; code: string; message: string } | undefined }
}

describe("loadCustomerContext", () => {
  beforeEach(() => findUnique.mockReset())

  it("lets an active customer through, as an id only", async () => {
    expect(await load({ id: "c", status: "ACTIVE", deletedAt: null })).toEqual({ customer: { id: "c" }, error: undefined })
  })

  it("refuses a suspended customer without ever reading why", async () => {
    const { customer, error } = await load({ id: "c", status: "SUSPENDED", deletedAt: null, suspensionReason: "Chargebacks" })
    expect(customer).toBeUndefined()
    expect(error).toMatchObject({ statusCode: 403, code: "CUSTOMER_SUSPENDED" })
    expect(error!.message).toBe("Your DailyBread account is suspended. If you think this is a mistake, contact help@example.test.")
    expect(findUnique.mock.calls[0]![0].select).toEqual({ id: true, status: true, deletedAt: true })
  })

  it("does not call a deleted account suspended", async () => {
    for (const row of [{ id: "c", status: "DELETED", deletedAt: null }, { id: "c", status: "ACTIVE", deletedAt: new Date() }]) {
      const { error } = await load(row)
      expect(error).toMatchObject({ statusCode: 403, code: "CUSTOMER_DELETED" })
      expect(error!.message).not.toMatch(/suspend/i)
    }
  })

  it("asks a customer whose account is not there yet to try again", async () => {
    expect((await load(null)).error).toMatchObject({ statusCode: 503, code: "CUSTOMER_ACCOUNT_PENDING" })
  })

  it("still says who to ask when no address is set", () => {
    expect(suspendedMessage(undefined)).toContain("contact DailyBread support.")
  })
})
