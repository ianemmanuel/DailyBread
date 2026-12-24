import { describe, expect, it } from "vitest"
import { localClock, parseHhMm } from "./localClock"

describe("parseHhMm", () => {
  it("reads a valid time", () => {
    expect(parseHhMm("08:30")).toBe(510)
    expect(parseHhMm("00:00")).toBe(0)
    expect(parseHhMm("23:59")).toBe(1439)
  })

  it("refuses anything that is not HH:mm", () => {
    for (const bad of ["8:30", "0830", "24:00", "12:60", "", null, undefined, "noon"]) {
      expect(parseHhMm(bad as string)).toBeNull()
    }
  })
})

describe("localClock", () => {
  it("resolves wall-clock time in the outlet's own zone, not the server's", () => {
    // 2026-09-14 is a Monday. 22:30 UTC is already Tuesday 01:30 in Nairobi.
    const instant = new Date("2026-09-14T22:30:00Z")

    expect(localClock(instant, "UTC")).toMatchObject({ dayIndex: 1, day: "MONDAY", minutes: 22 * 60 + 30 })
    expect(localClock(instant, "Africa/Nairobi")).toMatchObject({ dayIndex: 2, day: "TUESDAY", minutes: 90 })
  })

  it("falls back to UTC on an unknown zone rather than throwing", () => {
    const instant = new Date("2026-09-14T10:00:00Z")
    expect(localClock(instant, "Not/AZone")).toEqual(localClock(instant, "UTC"))
  })
})
