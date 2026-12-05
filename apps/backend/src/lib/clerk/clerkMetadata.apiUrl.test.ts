import { beforeEach, describe, expect, it, vi } from "vitest"

/*
 * CLERK_API_URL is harness-only (Go backend cmd/dualrun, 8F plan §3.2): the
 * dual run points the Express backend's Clerk client at a recording fake.
 * Unset, the SDK keeps its default (the real Clerk); set, every Backend API
 * call — invitations, bans, deletions — goes to it.
 */
const created: Array<Record<string, unknown>> = []
vi.mock("@clerk/backend", () => ({
  createClerkClient: (opts: Record<string, unknown>) => {
    created.push(opts)
    return { users: { banUser: vi.fn().mockResolvedValue({}) } }
  },
}))
vi.mock("@repo/db", () => ({ MerchantApplicationStatus: {} }))
vi.mock("@/lib/pino/logger", () => {
  const silent: any = { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }
  silent.child = () => silent
  return { logger: silent }
})

const env: Record<string, string | undefined> = { CLERK_ADMIN_SECRET_KEY: "sk_test_admin" }
vi.mock("@/env", () => ({ env }))

beforeEach(() => {
  created.length = 0
  vi.resetModules()
})

describe("getClerkClient and CLERK_API_URL", () => {
  it("unset: no apiUrl, so the SDK talks to the real Clerk", async () => {
    env.CLERK_API_URL = undefined
    const { ClerkAdminStateService } = await import("./clerkMetadata")
    await ClerkAdminStateService.banUser("user_1")
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({ secretKey: "sk_test_admin" })
    expect(created[0].apiUrl).toBeUndefined()
  })

  it("set: the client is built against that URL", async () => {
    env.CLERK_API_URL = "http://127.0.0.1:8021"
    const { ClerkAdminStateService } = await import("./clerkMetadata")
    await ClerkAdminStateService.banUser("user_1")
    expect(created[0]).toMatchObject({ secretKey: "sk_test_admin", apiUrl: "http://127.0.0.1:8021" })
  })
})
