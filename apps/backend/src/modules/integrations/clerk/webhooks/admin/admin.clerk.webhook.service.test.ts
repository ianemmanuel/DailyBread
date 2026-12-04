import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Request } from "express"

/*
 * Admin activation through user.created binds a Clerk identity to an invited
 * AdminUser BY EMAIL, so Clerk must have verified that email (recon S-4).
 * Driven through the real handler; Prisma, Clerk and the audit service are
 * fakes that record what was asked of them.
 */

const h = vi.hoisted(() => ({
  event        : null as unknown,
  row          : null as Record<string, unknown> | null,
  updates      : [] as unknown[],
  deletedUsers : [] as string[],
  security     : [] as string[],
  logs         : [] as string[],
}))

vi.mock("@/env", () => ({ env: { CLERK_ADMIN_WEBHOOK_SECRET: "whsec_test" } }))

vi.mock("@repo/db", () => ({
  AdminUserStatus: { pending: "pending", invited: "invited", active: "active", suspended: "suspended", deactivated: "deactivated" },
  prisma: {
    adminUser: {
      findUnique: vi.fn(async () => h.row),
      updateMany: vi.fn(async (args: unknown) => { h.updates.push(args); return { count: 1 } }),
    },
  },
}))

vi.mock("@/lib/clerk", () => ({
  ClerkAdminStateService: { deleteUser: vi.fn(async (id: string) => { h.deletedUsers.push(id) }) },
}))

vi.mock("@/services/audit", () => ({
  auditService: {
    security: vi.fn((action: string) => { h.security.push(action) }),
    log     : vi.fn((entry: { action: string }) => { h.logs.push(entry.action) }),
  },
}))

vi.mock("../shared/clerk.webhook.utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../shared/clerk.webhook.utils")>()),
  verifyWebhookRequest: () => h.event,
}))

const { processAdminClerkWebhook } = await import("./admin.clerk.webhook.service")

function userCreated(verification: { status?: string } | null | undefined) {
  return {
    type: "user.created",
    data: {
      id                      : "user_clerk_1",
      primary_email_address_id: "idn_1",
      email_addresses         : [{ id: "idn_1", email_address: "Invitee@Example.test", verification }],
      first_name              : null,
      last_name               : null,
    },
  }
}

const run = () => processAdminClerkWebhook({} as Request)

beforeEach(() => {
  h.row = {
    id: "admin_1", email: "invitee@example.test", status: "invited",
    externalAuthId: null, invitationExpiresAt: new Date(Date.now() + 86_400_000),
  }
  h.updates = []; h.deletedUsers = []; h.security = []; h.logs = []
})

describe("admin user.created activation", () => {
  it("activates an invited admin whose email Clerk verified", async () => {
    h.event = userCreated({ status: "verified" })
    await run()

    expect(h.updates).toHaveLength(1)
    expect(h.updates[0]).toMatchObject({
      where: { id: "admin_1", status: "invited", externalAuthId: null },
      data : { externalAuthId: "user_clerk_1", status: "active" },
    })
    expect(h.logs).toEqual(["admin_user.activated"])
    expect(h.deletedUsers).toEqual([])
  })

  it.each([
    ["unverified", { status: "unverified" }],
    ["no verification block", undefined],
    ["a null verification block", null],
  ])("refuses an email with %s: no activation, Clerk user deleted, security audit", async (_label, verification) => {
    h.event = userCreated(verification)
    await run()

    expect(h.updates).toEqual([])
    expect(h.logs).toEqual([])
    expect(h.deletedUsers).toEqual(["user_clerk_1"])
    expect(h.security).toEqual(["security.unverified_email_activation_attempt"])
  })

  it("checks the PRIMARY email, not any verified one", async () => {
    const event = userCreated({ status: "unverified" })
    event.data.email_addresses.push({ id: "idn_2", email_address: "other@example.test", verification: { status: "verified" } })
    h.event = event
    await run()

    expect(h.updates).toEqual([])
    expect(h.security).toEqual(["security.unverified_email_activation_attempt"])
  })

  it("still refuses an unknown email first, as before", async () => {
    h.row = null
    h.event = userCreated({ status: "verified" })
    await run()

    expect(h.updates).toEqual([])
    expect(h.security).toEqual(["security.unauthorized_admin_signup"])
  })
})
