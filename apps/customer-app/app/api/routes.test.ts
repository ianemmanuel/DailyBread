import { beforeEach, describe, expect, it, vi } from "vitest"
import type { NextRequest } from "next/server"

const { backendFetch, findMarketCity } = vi.hoisted(() => ({ backendFetch: vi.fn(), findMarketCity: vi.fn() }))
vi.mock("@/lib/api/server", () => ({
  backendFetch,
  isSignedIn: async () => true,
  BackendApiError: class extends Error {
    constructor(public status: number, message: string, public code: string, public errors?: unknown) { super(message) }
  },
}))
vi.mock("@/lib/data/markets", () => ({ findMarketCity }))

import { BackendApiError } from "@/lib/api/server"
import { POST as createAddress } from "@/app/api/account/addresses/route"
import { DELETE as deleteAddress, PUT as updateAddress } from "@/app/api/account/addresses/[addressId]/route"
import { DELETE as removeCity, PUT as chooseCity } from "@/app/api/account/markets/[slug]/route"
import { POST as close } from "@/app/api/account/close/route"
import { POST as visit } from "@/app/api/markets/visit/route"

/* What this app sends the Go backend, which its docs/customer/customer.md describes. */

const req = (body?: unknown, cookie?: string) => ({
  json: async () => { if (body === undefined) throw new Error("no body"); return body },
  cookies: { get: () => (cookie ? { value: cookie } : undefined) },
}) as unknown as NextRequest
const at = <T,>(params: T) => ({ params: Promise.resolve(params) })
const sent = () => {
  const [path, init] = backendFetch.mock.calls[0] as [string, RequestInit]
  return { path, method: init.method, body: init.body === undefined ? undefined : JSON.parse(init.body as string) as unknown }
}

const written = {
  label: "Home", addressLine1: "Rhapta Road", addressLine2: null, city: "Nairobi", postalCode: null,
  deliveryInstructions: "Green gate", latitude: -1.26, longitude: 36.8,
}

beforeEach(() => {
  backendFetch.mockReset().mockResolvedValue({ id: "a1" })
  findMarketCity.mockReset().mockResolvedValue({ city: { slug: "nairobi-ke", name: "Nairobi" } })
})

describe("addresses", () => {
  it("are created with their delivery instructions, and nothing that was not asked for", async () => {
    await createAddress(req({ ...written, countryId: "c1", consumerAccountId: "someone" }))
    expect(sent()).toEqual({ path: "/api/customer/v1/addresses", method: "POST", body: { ...written, isDefault: false } })
  })

  it("are changed with the version they were opened at", async () => {
    await updateAddress(req({ ...written, expectedUpdatedAt: "2027-01-01T00:00:00.000Z", isDefault: true }), at({ addressId: "a/1" }))
    expect(sent()).toEqual({
      path: "/api/customer/v1/addresses/a%2F1", method: "PUT",
      body: { ...written, expectedUpdatedAt: "2027-01-01T00:00:00.000Z" },
    })
  })

  it("pass a refusal on with its code", async () => {
    const Refused = BackendApiError as unknown as new (s: number, m: string, c: string) => Error
    backendFetch.mockRejectedValue(new Refused(409, "changed", "ADDRESS_CHANGED"))
    const res = await updateAddress(req(written), at({ addressId: "a1" }))
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ status: "error", code: "ADDRESS_CHANGED" })
  })

  it("are forgotten on this device when they are deleted", async () => {
    const cookie = JSON.stringify({ v: 2, markets: {
      "nairobi-ke": { mode: "deliver", target: { kind: "address", addressId: "a1" }, at: 1 },
      "mombasa-ke": { mode: "deliver", target: { kind: "address", addressId: "a2" }, at: 1 },
    } })
    const res = await deleteAddress(req(undefined, cookie), at({ addressId: "a1" }))
    const left = JSON.parse((res as unknown as { cookies: { get(n: string): { value: string } } }).cookies.get("db_delivery").value) as { markets: object }
    expect(Object.keys(left.markets)).toEqual(["mombasa-ke"])
  })
})

describe("closing the account", () => {
  const Refused = BackendApiError as unknown as new (s: number, m: string, c: string) => Error
  const forgets = (res: Response) => res.headers.getSetCookie().filter((c) => /^(db_delivery|db_market)=;.*Max-Age=0/i.test(c)).length

  it("is asked for only with what was confirmed, and forgets this device's choices", async () => {
    const res = await close(req({ acknowledged: true, id: "someone" }))
    expect(sent()).toEqual({ path: "/api/customer/v1/me/close", method: "POST", body: { acknowledged: true } })
    expect(res.status).toBe(200)
    expect(forgets(res)).toBe(2)
    backendFetch.mockClear()
    for (const body of [undefined, {}, { acknowledged: "yes" }]) await close(req(body))
    expect(backendFetch.mock.calls.map(([, init]) => (init as RequestInit).body)).toEqual(Array(3).fill('{"acknowledged":false}'))
  })

  it("is done when it was closed already", async () => {
    backendFetch.mockRejectedValue(new Refused(403, "closed", "CUSTOMER_DELETED"))
    const res = await close(req({ acknowledged: true }))
    expect(res.status).toBe(200)
    expect(forgets(res)).toBe(2)
  })

  it.each([[403, "REAUTHENTICATION_REQUIRED"], [403, "CUSTOMER_SUSPENDED"], [503, "UNKNOWN_ERROR"]])("passes a refusal on and forgets nothing (%s %s)", async (status, code) => {
    backendFetch.mockRejectedValue(new Refused(status, "no", code))
    const res = await close(req({ acknowledged: true }))
    expect(res.status).toBe(status)
    expect(await res.json()).toMatchObject({ status: "error", code })
    expect(forgets(res)).toBe(0)
  })
})

describe("cities", () => {
  it("being looked at are remembered on this device, and the account is not told", async () => {
    const res = await visit(req({ citySlug: "nairobi-ke" }))
    expect(res.status).toBe(200)
    expect(res.headers.get("set-cookie")).toContain("db_market=")
    expect(backendFetch).not.toHaveBeenCalled()
  })

  it("are refused when they are not ones we list", async () => {
    findMarketCity.mockResolvedValue(null)
    expect((await visit(req({ citySlug: "atlantis" }))).status).toBe(404)
    expect((await visit(req())).status).toBe(400)
    expect((await chooseCity(req({}), at({ slug: "../me" }))).status).toBe(400)
    expect(backendFetch).not.toHaveBeenCalled()
  })

  it("are chosen, made the default and removed only by their own calls", async () => {
    await chooseCity(req({ isDefault: false }), at({ slug: "nairobi-ke" }))
    expect(sent()).toEqual({ path: "/api/customer/v1/markets/nairobi-ke", method: "PUT", body: { isDefault: false } })
    backendFetch.mockClear()
    await chooseCity(req({ isDefault: true }), at({ slug: "nairobi-ke" }))
    expect(sent().body).toEqual({ isDefault: true })
    backendFetch.mockClear()
    await removeCity(req(), at({ slug: "nairobi-ke" }))
    expect(sent()).toEqual({ path: "/api/customer/v1/markets/nairobi-ke", method: "DELETE", body: undefined })
  })
})
