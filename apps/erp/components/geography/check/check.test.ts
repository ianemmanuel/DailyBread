import { describe, expect, it } from "vitest"
import { GEOGRAPHY_CAPABILITIES, GEOGRAPHY_REASON_CODES } from "@repo/types/admin-app"
import { CAPABILITY_LABELS, REASON_LABELS, parseCheckInput } from "./check"

describe("parseCheckInput", () => {
  it("builds the backend query", () => {
    expect(parseCheckInput({ latitude: " -1.2864 ", longitude: "36.8172", atUtc: "" }))
      .toEqual({ ok: true, query: "latitude=-1.2864&longitude=36.8172" })
    expect(parseCheckInput({ latitude: "0", longitude: "-180", atUtc: "2026-12-20T12:00" }))
      .toEqual({ ok: true, query: "latitude=0&longitude=-180&at=2026-12-20T12%3A00%3A00.000Z" })
  })

  it("names every wrong field", () => {
    expect(parseCheckInput({ latitude: "91", longitude: "abc", atUtc: "tomorrow" })).toEqual({
      ok: false, errors: { latitude: "A number from -90 to 90", longitude: "A number from -180 to 180", atUtc: "A date and time (UTC)" },
    })
    for (const bad of ["", "NaN", "1e3", "Infinity", "1,5", "--1"]) {
      expect(parseCheckInput({ latitude: bad, longitude: "0", atUtc: "" }).ok).toBe(false)
    }
  })
})

describe("labels", () => {
  it("cover every reason code and capability the backend can return", () => {
    for (const c of GEOGRAPHY_REASON_CODES) expect(REASON_LABELS[c]).toBeTruthy()
    for (const c of GEOGRAPHY_CAPABILITIES) expect(CAPABILITY_LABELS[c]).toBeTruthy()
  })
})
