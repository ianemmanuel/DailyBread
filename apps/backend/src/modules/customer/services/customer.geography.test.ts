import { beforeEach, describe, expect, it, vi } from "vitest"
import type { DeliveryPolicyResult, GeographyCapabilityState, PointPolicyResult } from "@/lib/geography/client"

/*
 * The customer module's adapter over Geography (geography slice 10). Pins:
 * lists go to Go in batches of at most 200, in order; "could not ask" is 503
 * GEOGRAPHY_UNAVAILABLE, never an empty or allowed answer; and the address
 * book's serviceability copies Geography's answer (the Go session builds the
 * same object, held equal by session-diff).
 */

const pointPolicy    = vi.fn<(input: { points: unknown[] }) => Promise<PointPolicyResult[]>>()
const deliveryPolicy = vi.fn<(input: { outlets: { ref: string }[] }) => Promise<DeliveryPolicyResult[]>>()
const market         = vi.fn()

vi.mock("@/lib/geography", async () => {
  const client = await vi.importActual<typeof import("@/lib/geography/client")>("@/lib/geography/client")
  return {
    GeographyUnavailableError: client.GeographyUnavailableError,
    GEOGRAPHY_MAX_BATCH      : client.GEOGRAPHY_MAX_BATCH,
    geography: { pointPolicy, deliveryPolicy, market },
  }
})

const g = await import("./customer.geography")
const { GeographyUnavailableError } = await import("@/lib/geography/client")
const { ApiError } = await import("@/errors/ApiError")

const placement = {
  countryId: "c1", marketplaceAreaId: "a1", areaPublicName: "Nairobi", areaSlug: "nairobi-ke", timezone: "Africa/Nairobi",
  operationalZoneId: "z1", zonePublicName: "Westlands", zoneState: "ACTIVE" as const,
}
const nowhere = {
  countryId: null, marketplaceAreaId: null, areaPublicName: null, areaSlug: null, timezone: null,
  operationalZoneId: null, zonePublicName: null, zoneState: null,
}
function cap(reasons: GeographyCapabilityState["reasons"] = []): GeographyCapabilityState {
  return { configured: true, activated: true, restricted: false, effective: reasons.length === 0, reasons }
}
function result(over: Partial<PointPolicyResult> = {}): PointPolicyResult {
  const c = cap()
  return {
    placement,
    capabilities: { registration: c, ordering: c, platformDelivery: c, merchantDelivery: c, pickup: c, mealPlans: c },
    destinationEligibility: { allowed: true, reasons: [] },
    ...over,
  }
}
const allowed = { allowed: true, reasons: [] }

beforeEach(() => {
  pointPolicy.mockReset(); deliveryPolicy.mockReset(); market.mockReset()
})

describe("batching", () => {
  it("splits at Geography's maximum and keeps input order", () => {
    expect(g.chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
    expect(g.chunks([], 2)).toEqual([])
  })

  it("evaluates every point, 200 per call, in order", async () => {
    pointPolicy.mockImplementation(async ({ points }) => points.map(() => result()))
    const points = Array.from({ length: 401 }, (_, i) => ({ latitude: i / 1000, longitude: 1 }))
    const out = await g.pointPolicies(points)
    expect(out).toHaveLength(401)
    expect(pointPolicy.mock.calls.map(([a]) => a.points.length)).toEqual([200, 200, 1])
    expect(pointPolicy.mock.calls[2]![0].points[0]).toEqual({ latitude: 0.4, longitude: 1 })
  })

  it("asks nothing for an empty list", async () => {
    expect(await g.pointPolicies([])).toEqual([])
    expect(await g.deliveryPolicies({ latitude: 0, longitude: 0 }, [])).toEqual([])
    expect(pointPolicy).not.toHaveBeenCalled()
    expect(deliveryPolicy).not.toHaveBeenCalled()
  })

  it("sends delivery policy in batches with outlet refs", async () => {
    deliveryPolicy.mockImplementation(async ({ outlets }) => outlets.map((o) => ({
      ref: o.ref, destination: allowed, platformDelivery: allowed, merchantDelivery: allowed, pickup: allowed,
    })))
    const outlets = Array.from({ length: 250 }, (_, i) => ({ id: `o${i}`, latitude: 0, longitude: 0, extra: 1 }))
    const out = await g.deliveryPolicies({ latitude: 1, longitude: 2 }, outlets)
    expect(out.map((r) => r.ref)).toEqual(outlets.map((o) => o.id))
    expect(deliveryPolicy.mock.calls.map(([a]) => a.outlets.length)).toEqual([200, 50])
    expect(deliveryPolicy.mock.calls[0]![0].outlets[0]).toEqual({ ref: "o0", point: { latitude: 0, longitude: 0 } })
  })
})

describe("fails closed", () => {
  it("turns Geography unavailable into 503 GEOGRAPHY_UNAVAILABLE", async () => {
    pointPolicy.mockRejectedValue(new GeographyUnavailableError("TIMEOUT", "timed out"))
    const err = await g.pointPolicies([{ latitude: 0, longitude: 0 }]).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as InstanceType<typeof ApiError>).statusCode).toBe(503)
    expect((err as InstanceType<typeof ApiError>).code).toBe("GEOGRAPHY_UNAVAILABLE")
  })

  it("fails the whole list when one batch fails", async () => {
    let n = 0
    pointPolicy.mockImplementation(async ({ points }) => {
      if (++n === 2) throw new GeographyUnavailableError("NETWORK", "down")
      return points.map(() => result())
    })
    const points = Array.from({ length: 300 }, () => ({ latitude: 0, longitude: 0 }))
    await expect(g.pointPolicies(points)).rejects.toMatchObject({ code: "GEOGRAPHY_UNAVAILABLE" })
  })

  it("lets any other error through untouched", async () => {
    market.mockRejectedValue(new Error("bug"))
    await expect(g.marketBySlug("x")).rejects.toThrow("bug")
  })
})

describe("toServiceability copies Geography's answer", () => {
  it("is ELIGIBLE with the active zone", () => {
    expect(g.toServiceability(result())).toEqual({
      status: "ELIGIBLE", isEligible: true, marketplaceAreaId: "a1", marketName: "Nairobi", zoneName: "Westlands", countryId: "c1",
    })
  })

  it("carries Geography's first reason, never a restriction's detail", () => {
    const s = g.toServiceability(result({ destinationEligibility: { allowed: false, reasons: ["LOCATION_RESTRICTED", "DESTINATION_NOT_OPEN"] } }))
    expect(s.status).toBe("LOCATION_RESTRICTED")
    expect(s.isEligible).toBe(false)
    expect(Object.keys(s)).toEqual(["status", "isEligible", "marketplaceAreaId", "marketName", "zoneName", "countryId"])
  })

  it("never names a zone that is not active", () => {
    expect(g.toServiceability(result({ placement: { ...placement, zoneState: "DRAFT" } })).zoneName).toBeNull()
    expect(g.toServiceability(result({ placement: { ...placement, operationalZoneId: null, zonePublicName: null, zoneState: null } })).zoneName).toBeNull()
  })

  it("is OUTSIDE_MARKETPLACE_AREA where no area holds the point", () => {
    expect(g.toServiceability(result({ placement: nowhere, destinationEligibility: null }))).toEqual({
      status: "OUTSIDE_MARKETPLACE_AREA", isEligible: false, marketplaceAreaId: null, marketName: null, zoneName: null, countryId: null,
    })
  })
})

describe("toOutletGeography", () => {
  it("sells where Geography allows ordering at the outlet's point", () => {
    expect(g.toOutletGeography(result())).toEqual({
      sells : true,
      market: { id: "a1", name: "Nairobi", slug: "nairobi-ke", timezone: "Africa/Nairobi", countryId: "c1" },
    })
  })

  it("does not sell where ordering is not effective, or outside every area", () => {
    const blocked = result()
    blocked.capabilities.ordering = cap(["DESTINATION_NOT_OPEN"])
    expect(g.toOutletGeography(blocked).sells).toBe(false)
    expect(g.toOutletGeography(result({ placement: nowhere, destinationEligibility: null }))).toEqual({ sells: false, market: null })
  })
})
