// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

const { adminFetch, session } = vi.hoisted(() => ({ adminFetch: vi.fn(), session: vi.fn() }))
vi.mock("@/lib/api", () => ({
  adminFetch,
  ApiCallError: class extends Error { constructor(public status: number, message: string) { super(message) } },
}))
vi.mock("@/lib/auth/session", () => ({ getAdminSession: session }))
vi.mock("next/navigation", () => ({
  redirect: (to: string) => { throw new Error(`redirect ${to}`) },
  notFound: () => { throw new Error("not found") },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }), usePathname: () => "/customers", useSearchParams: () => new URLSearchParams(),
}))

import { ApiCallError } from "@/lib/api"
import CustomerPage from "@/app/(dashboard)/customers/[id]/page"
import CustomersPage from "@/app/(dashboard)/customers/page"

const row = {
  id: "c1", email: "mary@example.test", firstName: null, lastName: null, fullName: "Mary Jane Watson", nameComplete: false,
  phone: "+254700000000", status: "SUSPENDED", suspendedAt: "2026-12-01T00:00:00.000Z", createdAt: "2026-01-01T00:00:00.000Z",
}
const detail = {
  ...row, emailVerified: true, updatedAt: row.createdAt, deletedAt: null, suspensionReason: "Repeated chargebacks", holdsBackNewAccounts: true,
  markets: [{ id: "m1", name: "Nairobi" }], savedAddressCount: 3, recreatedFrom: null, recreatedAs: [{ id: "c2", status: "SUSPENDED", createdAt: row.createdAt }],
  closure: null, capabilities: { canSuspend: false, canReinstate: true, canClose: true },
}
const history = {
  events: [{ id: "e1", action: "customer_account.suspended", actor: { type: "ADMIN", name: "Ada" }, fields: [], reason: "Repeated chargebacks", cause: null, createdAt: row.createdAt }],
  total: 1, page: 1, pageSize: 20, totalPages: 1,
}
const as = (tier: string, permissions = ["customers:profiles:read"]) => session.mockResolvedValue({ permissions, scope: { tier } })
const list = async (sp = {}) => renderToStaticMarkup(await CustomersPage({ searchParams: Promise.resolve(sp) }))
const one = async () => renderToStaticMarkup(await CustomerPage({ params: Promise.resolve({ id: "c1" }), searchParams: Promise.resolve({}) }))

beforeEach(() => {
  adminFetch.mockReset().mockImplementation(async (path: string) => {
    if (path.endsWith("/summary")) return { active: 41, suspended: 2, nameIncomplete: 7, joinedLast30Days: 5 }
    if (path.includes("/history")) return history
    if (path.includes("/accounts?")) return { customers: [row], total: 1, page: 1, pageSize: 20, totalPages: 1 }
    return detail
  })
})

describe("the customers pages", () => {
  it("are closed, before anything is asked for, to an admin without the permission", async () => {
    as("GLOBAL", [])
    await expect(list()).rejects.toThrow("redirect /overview")
    await expect(one()).rejects.toThrow("redirect /overview")
    expect(adminFetch).not.toHaveBeenCalled()
  })

  it("list who the server returned, with its figures", async () => {
    as("COUNTRY")
    const html = await list({ search: "mary", name: "incomplete" })
    expect(html).toContain("Mary Jane Watson")
    expect(html).toContain("name incomplete")
    expect(html).toContain("41")
    expect(adminFetch.mock.calls[0]![0]).toBe("/admin/v1/customers/accounts?search=mary&name=incomplete&page=1&pageSize=20")
  })

  it("ask for deleted accounts only for a global admin", async () => {
    as("COUNTRY")
    await list({ status: "DELETED" })
    expect(adminFetch.mock.calls[0]![0]).not.toContain("DELETED")
    adminFetch.mockClear()
    as("GLOBAL")
    await list({ status: "DELETED" })
    expect(adminFetch.mock.calls[0]![0]).toContain("status=DELETED")
  })

  it("say a failure is a failure, not an empty list", async () => {
    as("GLOBAL")
    adminFetch.mockRejectedValue(new Error("down"))
    const html = await list()
    expect(html).toContain("load customers")
    expect(html).not.toContain("No customers")
  })

  it("show one customer: the internal reason, the history and the server's action", async () => {
    as("GLOBAL")
    const html = await one()
    for (const text of ["Mary Jane Watson", "Repeated chargebacks", "the customer is not told it", "(not verified)", "Nairobi", "Came back as", "/customers/c2", "Ada", "Reinstate", "Close account"]) {
      expect(html).toContain(text)
    }
    expect(html).not.toContain(">Suspend<")
  })

  it("say how much of the customer's places they show, and nothing of an address", async () => {
    as("GLOBAL")
    expect(await one()).toMatch(/>Markets<\/dt><dd[^>]*>Nairobi<.*>Saved addresses<\/dt><dd[^>]*>3</)
    as("MARKET")
    expect(await one()).toMatch(/>Markets in your area<.*>Saved addresses in your area<\/dt><dd[^>]*>3</)
  })

  const closed = (closure: object, over: object = {}) => ({
    ...detail, email: null, fullName: null, phone: null, emailVerified: false, status: "DELETED", deletedAt: row.createdAt, suspendedAt: null, suspensionReason: null,
    holdsBackNewAccounts: false, markets: [], savedAddressCount: 0, recreatedAs: [], capabilities: { canSuspend: false, canReinstate: false, canClose: false },
    closure: { cause: "SUPPORT", closedBy: "Ada", reason: "Asked by phone", signIn: "REMOVED", ...closure }, ...over,
  })
  const shows = async (c: object) => {
    adminFetch.mockImplementation(async (path: string) => (path.includes("/history") ? history : c))
    return one()
  }

  it("show a closed account: who closed it, why, and how its sign-in stands", async () => {
    as("GLOBAL")
    const html = await shows(closed({}))
    for (const text of ["Deleted customer", "were erased", "Closed by support", "given by Ada", "Asked by phone", "Deleted at Clerk."]) expect(html).toContain(text)
    for (const text of ["null", "not verified", "First name", "Saved addresses", "name is incomplete", "Close account"]) expect(html).not.toContain(text)
    expect(await shows(closed({ cause: "CUSTOMER", closedBy: null, reason: null, signIn: "PENDING" }))).toMatch(/Closed by the customer.*Not deleted at Clerk yet/)
    expect(await shows(closed({ signIn: "FAILED" }))).toContain("no longer retried")
    expect(await shows(closed({ cause: null, closedBy: null, reason: null, signIn: "UNKNOWN" }))).toMatch(/Closed, .*Not recorded/)
  })

  it("show what a suspension still does once the account is closed", async () => {
    as("GLOBAL")
    const html = await shows(closed({}, { suspensionReason: "Chargebacks", suspendedAt: row.createdAt, holdsBackNewAccounts: true,
      capabilities: { canSuspend: false, canReinstate: true, canClose: false } }))
    for (const text of ["Reason for the suspension", "Chargebacks", "email is kept only to hold back", "the email it had", "Lift email restriction"]) expect(html).toContain(text)
  })

  it("say when sign-ins wait to be deleted, and nothing when none do or it is not theirs to see", async () => {
    const waiting = async (n?: number, failed = 0) => {
      adminFetch.mockImplementation(async (path: string) => path.endsWith("/summary")
        ? { active: 1, suspended: 0, nameIncomplete: 0, joinedLast30Days: 0, ...(n === undefined ? {} : { signInRemovalsPending: n, signInRemovalsFailed: failed }) }
        : { customers: [{ ...row, email: null, fullName: null, phone: null, status: "DELETED" }], total: 1, page: 1, pageSize: 20, totalPages: 1 })
      return list()
    }
    as("GLOBAL")
    expect(await waiting(1)).toContain("1 closed account still has")
    expect(await waiting(3)).toContain("3 closed accounts still have")
    /* Given up on is not "retried automatically". */
    const failed = await waiting(0, 2)
    expect(failed).toContain("2 closed accounts&#x27; sign-ins could not be deleted at Clerk and are no longer retried")
    expect(failed).not.toContain("retried automatically")
    const both = await waiting(3, 1)
    expect(both).toContain("3 closed accounts still have")
    expect(both).toContain("1 closed account&#x27;s sign-in could not be deleted")
    for (const html of [await waiting(0), await waiting()]) {
      expect(html).not.toContain("at Clerk")
      expect(html).toContain("Deleted customer")
      expect(html).toContain("Details erased")
    }
  })

  it("answer not found for a customer the server does not show", async () => {
    as("MARKET")
    adminFetch.mockRejectedValue(new (ApiCallError as unknown as new (s: number, m: string) => Error)(404, "Customer not found"))
    await expect(one()).rejects.toThrow("not found")
  })
})
