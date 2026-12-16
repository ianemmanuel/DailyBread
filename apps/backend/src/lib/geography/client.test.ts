import { describe, expect, it, vi } from "vitest"
import { createGeographyClient, GeographyUnavailableError, type GeographyUnavailableCause } from "./client"

// A fake secret built at run time (no secret-shaped literal in the repository).
const secret  = "t".repeat(40)
const baseUrl = "http://go.test/"

const placement = {
  countryId: "c1", marketplaceAreaId: "a1", areaPublicName: "Area", areaSlug: "area", timezone: "Africa/Nairobi",
  operationalZoneId: "z1", zonePublicName: "Zone", zoneState: "ACTIVE",
}
const nowhere = {
  countryId: null, marketplaceAreaId: null, areaPublicName: null, areaSlug: null, timezone: null,
  operationalZoneId: null, zonePublicName: null, zoneState: null,
}
const cap = (effective: boolean) => ({
  configured: true, activated: true, restricted: !effective, effective, reasons: effective ? [] : ["LOCATION_RESTRICTED"],
})
const allowed = { allowed: true, reasons: [] }
const ok = (data: unknown) => new Response(JSON.stringify({ status: "success", data }), { status: 200 })

function client(respond: (url: string, init: RequestInit) => Promise<Response> | Response, timeoutMs?: number) {
  const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => respond(String(url), init!))
  return { fetch, c: createGeographyClient({ baseUrl, secret, fetch: fetch as unknown as typeof globalThis.fetch, timeoutMs }) }
}

async function unavailable(p: Promise<unknown>, reason: GeographyUnavailableCause) {
  const err = await p.then(() => null, (e: unknown) => e)
  expect(err).toBeInstanceOf(GeographyUnavailableError)
  expect((err as GeographyUnavailableError).reason).toBe(reason)
  return err as GeographyUnavailableError
}

const point = { latitude: -1.28, longitude: 36.82 }

describe("geography client: requests", () => {
  it("posts the contract body with the internal secret to Go's internal route", async () => {
    const { c, fetch } = client(() => ok({ ...allowed, placement }))
    const at = new Date("2026-12-20T12:00:00.000Z")
    const res = await c.registrationEligibility({ countryId: "c1", point: { ...point, extra: 1 } as typeof point, at })
    expect(res).toEqual({ ...allowed, placement })
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe("http://go.test/internal/v1/geography/registration-eligibility")
    expect(init!.method).toBe("POST")
    expect((init!.headers as Record<string, string>)["X-Internal-Secret"]).toBe(secret)
    expect(init!.headers).not.toHaveProperty("Authorization")
    // Go refuses unknown keys: only the two coordinates are sent.
    expect(JSON.parse(init!.body as string)).toEqual({ countryId: "c1", point, at: "2026-12-20T12:00:00.000Z" })
  })

  it("omits `at` when not given (Go uses now)", async () => {
    const { c, fetch } = client(() => ok({ results: [{ placement: nowhere, capabilities: caps(false), destinationEligibility: null }] }))
    await c.pointPolicy({ points: [point] })
    expect(JSON.parse(fetch.mock.calls[0]![1]!.body as string)).toEqual({ points: [point] })
  })

  it("returns point policy and delivery results in input order", async () => {
    const pp = client(() => ok({ results: [
      { placement: nowhere, capabilities: caps(false), destinationEligibility: null },
      { placement, capabilities: caps(true), destinationEligibility: allowed },
    ] }))
    const r = await pp.c.pointPolicy({ points: [point, point] })
    expect(r.map((x) => x.placement.marketplaceAreaId)).toEqual([null, "a1"])

    const refused = { allowed: false, reasons: ["OUTSIDE_MARKETPLACE_AREA"] }
    const dp = client(() => ok({ results: [
      { ref: "o1", destination: allowed, platformDelivery: allowed, merchantDelivery: allowed, pickup: allowed },
      { ref: "o2", destination: refused, platformDelivery: refused, merchantDelivery: refused, pickup: refused },
    ] }))
    const d = await dp.c.deliveryPolicy({ destination: point, outlets: [{ ref: "o1", point }, { ref: "o2", point }] })
    expect(d.map((x) => [x.ref, x.pickup.allowed])).toEqual([["o1", true], ["o2", false]])
  })

  it("reads one market by slug, or null (slice 10)", async () => {
    const market = {
      city    : { id: "a1", name: "Nairobi", slug: "nairobi-ke", timezone: "Africa/Nairobi" },
      country : { id: "c1", name: "Kenya", slug: "kenya", code: "KE" },
      areas   : ["Westlands"],
      viewport: { center: { latitude: -1.28, longitude: 36.82 }, bounds: { north: -1, south: -1.5, east: 37, west: 36.5 } },
    }
    const found = client(() => ok({ market }))
    expect(await found.c.market({ slug: "nairobi-ke" })).toEqual(market)
    const [url, init] = found.fetch.mock.calls[0]!
    expect(url).toBe("http://go.test/internal/v1/geography/market")
    expect(JSON.parse(init!.body as string)).toEqual({ slug: "nairobi-ke" })

    expect(await client(() => ok({ market: null })).c.market({ slug: "nope" })).toBeNull()
    await unavailable(client(() => ok({ market: { ...market, boundary: {} } })).c.market({ slug: "x" }), "MALFORMED_RESPONSE")
  })

  it("reads every listed market (the ConsumerMarket migration)", async () => {
    const listed = [{ id: "a1", slug: "nairobi-central", name: "Nairobi Central", countryId: "c1" }]
    const found = client(() => ok({ markets: listed }))
    expect(await found.c.markets()).toEqual(listed)
    const [url, init] = found.fetch.mock.calls[0]!
    expect(url).toBe("http://go.test/internal/v1/geography/markets")
    expect(JSON.parse(init!.body as string)).toEqual({})

    expect(await client(() => ok({ markets: [] })).c.markets()).toEqual([])
    /* Strict: a City-shaped or extended answer is outside the contract. */
    await unavailable(client(() => ok({ markets: [{ ...listed[0], cityId: "x" }] })).c.markets(), "MALFORMED_RESPONSE")
    await unavailable(client(() => ok({ markets: null })).c.markets(), "MALFORMED_RESPONSE")
  })
})

describe("geography client: fails closed", () => {
  it("refuses to call without configuration", async () => {
    for (const config of [{ baseUrl }, { secret }, { baseUrl: "", secret }]) {
      const fetch = vi.fn()
      const c = createGeographyClient({ ...config, fetch })
      await unavailable(c.registrationEligibility({ countryId: "c1", point }), "NOT_CONFIGURED")
      expect(fetch).not.toHaveBeenCalled()
    }
  })

  it("times out after the deadline", async () => {
    const { c } = client((_url, init) => new Promise((_resolve, reject) => {
      init.signal!.addEventListener("abort", () => reject(init.signal!.reason))
    }), 20)
    await unavailable(c.pointPolicy({ points: [point] }), "TIMEOUT")
  })

  it("defaults to a 2 second deadline", async () => {
    const spy = vi.spyOn(AbortSignal, "timeout")
    const { c } = client(() => ok({ ...allowed, placement }))
    await c.registrationEligibility({ countryId: "c1", point })
    expect(spy).toHaveBeenCalledWith(2_000)
    spy.mockRestore()
  })

  it("reports a network error, never retrying", async () => {
    const { c, fetch } = client(() => { throw new TypeError("fetch failed") })
    await unavailable(c.pointPolicy({ points: [point] }), "NETWORK")
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("reports every non-2xx answer, including Go's validation errors and 401", async () => {
    for (const status of [400, 401, 404, 429, 500, 502, 503]) {
      const { c } = client(() => new Response(JSON.stringify({ status: "error", message: "x", code: "VALIDATION_ERROR" }), { status }))
      const err = await unavailable(c.registrationEligibility({ countryId: "c1", point }), "HTTP_STATUS")
      expect(err.status).toBe(status)
    }
  })

  it("rejects a body outside the contract", async () => {
    const bad: unknown[] = [
      "not json",
      { status: "error", data: { ...allowed, placement } },
      { status: "success", data: { allowed: true, placement } },
      // allowed with a reason, or refused without one
      { status: "success", data: { allowed: true, reasons: ["LOCATION_RESTRICTED"], placement } },
      { status: "success", data: { allowed: false, reasons: [], placement } },
      // an unknown reason code
      { status: "success", data: { allowed: false, reasons: ["MAYBE"], placement } },
      // an unknown field
      { status: "success", data: { ...allowed, placement, extra: 1 } },
      { status: "success", data: { ...allowed, placement: { ...placement, zoneState: "OPEN" } } },
    ]
    for (const body of bad) {
      const { c } = client(() => new Response(typeof body === "string" ? body : JSON.stringify(body), { status: 200 }))
      await unavailable(c.registrationEligibility({ countryId: "c1", point }), "MALFORMED_RESPONSE")
    }
  })

  it("rejects a capability whose reasons disagree with effective (slice 9)", async () => {
    const wrong = [
      { ...cap(true), reasons: ["ARRANGEMENT_NOT_AVAILABLE"] },
      { ...cap(false), reasons: [] },
      { configured: true, activated: true, restricted: false, effective: true },
    ]
    for (const bad of wrong) {
      const { c } = client(() => ok({ results: [
        { placement, capabilities: { ...caps(true), ordering: bad }, destinationEligibility: allowed },
      ] }))
      await unavailable(c.pointPolicy({ points: [point] }), "MALFORMED_RESPONSE")
    }
  })

  it("rejects a batch that does not line up with its inputs", async () => {
    const one = client(() => ok({ results: [{ placement, capabilities: caps(true), destinationEligibility: allowed }] }))
    await unavailable(one.c.pointPolicy({ points: [point, point] }), "MALFORMED_RESPONSE")

    const swapped = client(() => ok({ results: [
      { ref: "o2", destination: allowed, platformDelivery: allowed, merchantDelivery: allowed, pickup: allowed },
      { ref: "o1", destination: allowed, platformDelivery: allowed, merchantDelivery: allowed, pickup: allowed },
    ] }))
    await unavailable(swapped.c.deliveryPolicy({ destination: point, outlets: [{ ref: "o1", point }, { ref: "o2", point }] }), "MALFORMED_RESPONSE")
  })

  it("never puts the secret in an error", async () => {
    for (const respond of [() => { throw new TypeError("fetch failed") }, () => new Response("", { status: 500 }), () => new Response("{}", { status: 200 })]) {
      const { c } = client(respond)
      const err = await c.pointPolicy({ points: [point] }).catch((e: unknown) => e)
      expect(JSON.stringify(err) + String((err as Error).message) + String((err as Error).stack)).not.toContain(secret)
    }
  })
})

function caps(effective: boolean) {
  return {
    registration: cap(effective), ordering: cap(effective), platformDelivery: cap(effective),
    merchantDelivery: cap(effective), pickup: cap(effective), mealPlans: cap(effective),
  }
}
