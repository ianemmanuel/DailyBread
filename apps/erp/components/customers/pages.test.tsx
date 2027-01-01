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
  capabilities: { canSuspend: false, canReinstate: true },
}
const history = {
  events: [{ id: "e1", action: "customer_account.suspended", actor: { type: "ADMIN", name: "Ada" }, fields: [], reason: "Repeated chargebacks", createdAt: row.createdAt }],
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
    for (const text of ["Mary Jane Watson", "Repeated chargebacks", "the customer is not told it", "(not verified)", "Nairobi", "Came back as", "/customers/c2", "Ada", "Reinstate"]) {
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

  it("answer not found for a customer the server does not show", async () => {
    as("MARKET")
    adminFetch.mockRejectedValue(new (ApiCallError as unknown as new (s: number, m: string) => Error)(404, "Customer not found"))
    await expect(one()).rejects.toThrow("not found")
  })
})
