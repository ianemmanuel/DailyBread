import { beforeEach, describe, expect, it, vi } from "vitest"

const findMany = vi.fn()
const pointPolicy = vi.fn()

vi.mock("@repo/db", () => ({ prisma: { outlet: { findMany }, city: { findMany: () => { throw new Error("City must not be read for a clock") } } } }))
vi.mock("@/lib/geography", async () => {
  class GeographyUnavailableError extends Error {
    reason: string
    status?: number
    constructor(reason: string, message: string, status?: number) { super(message); this.reason = reason; this.status = status }
  }
  return { geography: { pointPolicy }, GeographyUnavailableError, GEOGRAPHY_MAX_BATCH: 200 }
})
vi.mock("@/lib/pino/logger", () => ({ logger: { child: () => ({ warn: vi.fn() }) } }))

const { loadOutletClocks } = await import("./outletClocks.service")
const { GeographyUnavailableError } = await import("@/lib/geography")

const outlet = (i: number, merchantId = "m1") => ({ id: `o${i}`, merchantId, latitude: i, longitude: i })
const placed = (timezone: string | null) => ({ placement: { timezone } })

beforeEach(() => { findMany.mockReset(); pointPolicy.mockReset() })

describe("loadOutletClocks", () => {
  it("asks for nothing without merchants", async () => {
    expect((await loadOutletClocks([])).size).toBe(0)
    expect(findMany).not.toHaveBeenCalled()
  })

  it("uses the marketplace area's timezone, grouped by merchant, in outlet order", async () => {
    findMany.mockResolvedValue([outlet(1), outlet(2, "m2")])
    pointPolicy.mockResolvedValue([placed("Africa/Nairobi"), placed("America/Chicago")])
    const clocks = await loadOutletClocks(["m1", "m2", "m1"])
    expect(clocks.get("m1")).toEqual([{ id: "o1", timeZone: "Africa/Nairobi" }])
    expect(clocks.get("m2")).toEqual([{ id: "o2", timeZone: "America/Chicago" }])
    expect(pointPolicy).toHaveBeenCalledWith({ points: [{ latitude: 1, longitude: 1 }, { latitude: 2, longitude: 2 }] })
  })

  it("leaves out an outlet outside every area (no timezone), with no fallback", async () => {
    findMany.mockResolvedValue([outlet(1), outlet(2)])
    pointPolicy.mockResolvedValue([placed(null), placed("Africa/Nairobi")])
    const clocks = await loadOutletClocks(["m1"])
    expect(clocks.get("m1")).toEqual([{ id: "o2", timeZone: "Africa/Nairobi" }])
  })

  it("batches 200 outlets per call and keeps order across batches", async () => {
    findMany.mockResolvedValue(Array.from({ length: 450 }, (_, i) => outlet(i)))
    pointPolicy.mockImplementation(async ({ points }: { points: unknown[] }) => points.map(() => placed("Africa/Nairobi")))
    const clocks = await loadOutletClocks(["m1"])
    expect(pointPolicy.mock.calls.map((c) => c[0].points.length)).toEqual([200, 200, 50])
    expect(clocks.get("m1")).toHaveLength(450)
    expect(clocks.get("m1")![449]!.id).toBe("o449")
  })

  it("fails closed with 503 GEOGRAPHY_UNAVAILABLE when Geography is unavailable", async () => {
    findMany.mockResolvedValue([outlet(1)])
    pointPolicy.mockRejectedValue(new GeographyUnavailableError("TIMEOUT", "timed out"))
    await expect(loadOutletClocks(["m1"])).rejects.toMatchObject({ statusCode: 503, code: "GEOGRAPHY_UNAVAILABLE" })
  })

  it("fails closed when Geography answers the wrong number of results", async () => {
    findMany.mockResolvedValue([outlet(1), outlet(2)])
    pointPolicy.mockResolvedValue([placed("Africa/Nairobi")])
    await expect(loadOutletClocks(["m1"])).rejects.toMatchObject({ statusCode: 503 })
  })

  it("does not call Geography for a merchant without outlets", async () => {
    findMany.mockResolvedValue([])
    expect((await loadOutletClocks(["m1"])).size).toBe(0)
    expect(pointPolicy).not.toHaveBeenCalled()
  })
})
