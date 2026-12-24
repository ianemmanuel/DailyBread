import { describe, expect, it, vi } from "vitest"
import { createOutletsClient, OutletsUnavailableError } from "./client"

// A fake secret built at run time (no secret-shaped literal in the repository).
const secret = "t".repeat(40)

const offered = {
  id: "o1", merchantId: "m1",
  market: { id: "a1", name: "Nairobi", slug: "nairobi-ke", timezone: "Africa/Nairobi", countryId: "c1" },
  acceptingOrders: true, opensAt: null, closesAt: "2026-12-24T17:00:00.000Z",
  profile: {
    displayName: "Brand", tagline: null, description: null, publicEmail: null, publicPhone: null,
    logoStorageKey: null, coverStorageKey: null, businessCategoryIds: [], cuisineIds: ["q1"],
  },
}

function client(respond: () => Promise<Response> | Response) {
  const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => respond())
  return { fetch, c: createOutletsClient({ baseUrl: "http://go.test/", secret, fetch: fetch as unknown as typeof globalThis.fetch }) }
}
const ok = (data: unknown) => new Response(JSON.stringify({ status: "success", message: "x", data }), { status: 200 })

describe("outlets client", () => {
  it("asks Go's customer route with the internal secret", async () => {
    const { c, fetch } = client(() => ok({ outlets: [offered], truncated: false }))
    const at = new Date("2026-12-24T12:00:00.000Z")
    expect(await c.offered({ outletIds: ["o1"], hours: true, at })).toEqual({ outlets: [offered], truncated: false })
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe("http://go.test/internal/v1/customer/outlets/trading")
    expect((init!.headers as Record<string, string>)["X-Internal-Secret"]).toBe(secret)
    expect(JSON.parse(init!.body as string)).toEqual({ outletIds: ["o1"], hours: true, at: "2026-12-24T12:00:00.000Z" })
  })

  it.each([
    ["not configured", "NOT_CONFIGURED", () => createOutletsClient({}).offered({ outletIds: [] })],
    ["a refusal", "HTTP_STATUS", () => client(() => new Response("{}", { status: 503 })).c.offered({ outletIds: [] })],
    ["the network", "NETWORK", () => client(() => Promise.reject(new TypeError("down"))).c.offered({ outletIds: [] })],
    ["a timeout", "TIMEOUT", () => client(() => Promise.reject(Object.assign(new Error("slow"), { name: "TimeoutError" }))).c.offered({ outletIds: [] })],
    ["another body", "MALFORMED_RESPONSE", () => client(() => ok({ outlets: [{ ...offered, acceptingOrders: undefined }], truncated: false })).c.offered({ outletIds: [] })],
    ["a field outside the contract", "MALFORMED_RESPONSE", () => client(() => ok({ outlets: [{ ...offered, reasons: [] }], truncated: false })).c.offered({ outletIds: [] })],
  ])("fails closed on %s", async (_name, reason, ask) => {
    const err = await ask().then(() => null, (e: unknown) => e)
    expect(err).toBeInstanceOf(OutletsUnavailableError)
    expect((err as OutletsUnavailableError).reason).toBe(reason)
  })
})
