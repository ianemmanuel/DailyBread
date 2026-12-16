import { beforeEach, describe, expect, it, vi } from "vitest"
import type { PointPolicyResult, GeographyCapabilityState, RegistrationEligibility } from "@/lib/geography/client"
import { GEOGRAPHY_REASON_CODES } from "@repo/types/backend"

/*
 * The outlet's geography is asked of the Go backend (geography slice 9). These
 * tests pin how Express turns Go's answers into HTTP and readiness: a refusal
 * is 422 with Go's own reason as the code, "could not ask" is 503 (writes) or
 * a GEOGRAPHY_UNAVAILABLE blocker (reads), and nothing is ever re-derived.
 */

const registrationEligibility = vi.fn<(...a: unknown[]) => Promise<RegistrationEligibility>>()
const pointPolicy             = vi.fn<(...a: unknown[]) => Promise<PointPolicyResult[]>>()

vi.mock("@/lib/geography", async () => {
  const client = await vi.importActual<typeof import("@/lib/geography/client")>("@/lib/geography/client")
  return {
    GeographyUnavailableError: client.GeographyUnavailableError,
    geography: { registrationEligibility, pointPolicy },
  }
})

const { assertOutletRegistrationAllowed, pinMoved, resolveOutletGeography, toOutletGeography } = await import("./merchant.outletGeography")
const { GeographyUnavailableError } = await import("@/lib/geography/client")
const { ApiError } = await import("@/errors/ApiError")

const POINT = { latitude: -1.28, longitude: 36.82 }

const placement = {
  countryId: "c1", marketplaceAreaId: "a1", areaPublicName: "Nairobi", areaSlug: "nairobi", timezone: "Africa/Nairobi",
  operationalZoneId: "z1", zonePublicName: "Westlands", zoneState: "ACTIVE" as const,
}

function cap(reasons: GeographyCapabilityState["reasons"] = []): GeographyCapabilityState {
  return { configured: true, activated: true, restricted: false, effective: reasons.length === 0, reasons }
}

function pointResult(over: Partial<PointPolicyResult["capabilities"]> = {}): PointPolicyResult {
  return {
    placement,
    capabilities: {
      registration: cap(), ordering: cap(), platformDelivery: cap(), merchantDelivery: cap(), pickup: cap(), mealPlans: cap(),
      ...over,
    },
    destinationEligibility: null,
  }
}

async function refusal(p: Promise<unknown>) {
  const err = await p.then(() => null, (e: unknown) => e)
  expect(err).toBeInstanceOf(ApiError)
  return err as InstanceType<typeof ApiError>
}

beforeEach(() => {
  registrationEligibility.mockReset()
  pointPolicy.mockReset()
})

describe("assertOutletRegistrationAllowed", () => {
  it("passes when Go allows, asking for the merchant's country at the exact point", async () => {
    registrationEligibility.mockResolvedValue({ allowed: true, reasons: [], placement })
    await expect(assertOutletRegistrationAllowed("c1", POINT)).resolves.toBeUndefined()
    expect(registrationEligibility).toHaveBeenCalledWith({ countryId: "c1", point: POINT })
  })

  it.each(GEOGRAPHY_REASON_CODES)("refuses %s with 422 and Go's code", async (code) => {
    registrationEligibility.mockResolvedValue({ allowed: false, reasons: [code], placement })
    const err = await refusal(assertOutletRegistrationAllowed("c1", POINT))
    expect(err.statusCode).toBe(422)
    expect(err.code).toBe(code)
    expect(err.message.length).toBeGreaterThan(0)
    // Generic copy: never a restriction's reason or category (decision 16).
    expect(err.message.toLowerCase()).not.toContain("restrict")
  })

  it("leads with Go's first (strongest) reason and carries all of them", async () => {
    registrationEligibility.mockResolvedValue({ allowed: false, reasons: ["COUNTRY_NOT_OPEN", "LOCATION_RESTRICTED"], placement })
    const err = await refusal(assertOutletRegistrationAllowed("c1", POINT))
    expect(err.code).toBe("COUNTRY_NOT_OPEN")
    expect(err.errors?.map((e) => e.message)).toEqual(["COUNTRY_NOT_OPEN", "LOCATION_RESTRICTED"])
  })

  it.each(["NOT_CONFIGURED", "TIMEOUT", "NETWORK", "HTTP_STATUS", "MALFORMED_RESPONSE"] as const)(
    "answers 503 GEOGRAPHY_UNAVAILABLE when Go is unavailable (%s), never falling back",
    async (cause) => {
      registrationEligibility.mockRejectedValue(new GeographyUnavailableError(cause, "x"))
      const err = await refusal(assertOutletRegistrationAllowed("c1", POINT))
      expect(err.statusCode).toBe(503)
      expect(err.code).toBe("GEOGRAPHY_UNAVAILABLE")
    },
  )

  it("lets an unexpected error through (a bug is not an outage)", async () => {
    registrationEligibility.mockRejectedValue(new TypeError("boom"))
    await expect(assertOutletRegistrationAllowed("c1", POINT)).rejects.toBeInstanceOf(TypeError)
  })
})

describe("toOutletGeography", () => {
  it("copies Go's capabilities, reasons and public names", () => {
    const a = toOutletGeography(pointResult({ mealPlans: cap(["ARRANGEMENT_NOT_AVAILABLE"]) }))
    expect(a.geography).toEqual({
      available   : true,
      area        : { id: "a1", publicName: "Nairobi" },
      zone        : { id: "z1", publicName: "Westlands" },
      capabilities: { ordering: true, platformDelivery: true, merchantDelivery: true, pickup: true, mealPlans: false },
    })
    expect(a.ordering).toEqual([])
    expect(a.mealPlans).toEqual(["ARRANGEMENT_NOT_AVAILABLE"])
  })

  it("an outlet outside every area has no capability and Go's reason", () => {
    const outside = cap(["OUTSIDE_MARKETPLACE_AREA"])
    const r: PointPolicyResult = {
      placement: { ...placement, marketplaceAreaId: null, areaPublicName: null, areaSlug: null, operationalZoneId: null, zonePublicName: null, zoneState: null },
      capabilities: { registration: outside, ordering: outside, platformDelivery: outside, merchantDelivery: outside, pickup: outside, mealPlans: outside },
      destinationEligibility: null,
    }
    const a = toOutletGeography(r)
    expect(a.geography.area).toBeNull()
    expect(a.geography.zone).toBeNull()
    expect(Object.values(a.geography.capabilities).every((v) => v === false)).toBe(true)
    expect(a.ordering).toEqual(["OUTSIDE_MARKETPLACE_AREA"])
  })

  it("does not name a zone that is not ACTIVE", () => {
    expect(toOutletGeography({ ...pointResult(), placement: { ...placement, zoneState: "DRAFT" } }).geography.zone).toBeNull()
  })

  it("is unavailable, blocking everything, when Go could not answer", () => {
    const a = toOutletGeography(null)
    expect(a.geography.available).toBe(false)
    expect(a.ordering).toEqual(["GEOGRAPHY_UNAVAILABLE"])
    expect(a.mealPlans).toEqual(["GEOGRAPHY_UNAVAILABLE"])
  })
})

describe("resolveOutletGeography", () => {
  it("asks point policy for the outlet's own point", async () => {
    pointPolicy.mockResolvedValue([pointResult()])
    const a = await resolveOutletGeography(POINT)
    expect(pointPolicy).toHaveBeenCalledWith({ points: [POINT] })
    expect(a.geography.available).toBe(true)
  })

  it("fails closed when Go is unavailable", async () => {
    pointPolicy.mockRejectedValue(new GeographyUnavailableError("TIMEOUT", "x"))
    const a = await resolveOutletGeography(POINT)
    expect(a.geography.available).toBe(false)
    expect(a.ordering).toEqual(["GEOGRAPHY_UNAVAILABLE"])
  })
})

describe("pinMoved (D6: re-judge only a moved pin)", () => {
  const at = { latitude: -1.28, longitude: 36.82 }
  it.each([
    [{}, false],
    [{ latitude: null, longitude: null }, false],
    [{ latitude: -1.28, longitude: 36.82 }, false],
    [{ latitude: -1.29 }, true],
    [{ longitude: 36.83 }, true],
    [{ latitude: -1.28, longitude: 36.83 }, true],
  ])("%o → %s", (input, moved) => {
    expect(pinMoved(at, input)).toBe(moved)
  })
})
