import { describe, expect, it } from "vitest"
import { isValidTimezone, defaultTimezoneFor } from "./timezone"

/*
 * Regression tests for a live data bug: BOTH Kenyan cities were stored as
 * Africa/Addis_Ababa. Nothing visibly broke because Addis Ababa and Nairobi are
 * both UTC+3 — which is exactly what makes the class of error dangerous, since
 * the same slip between offsets silently shifts every operating-hours and
 * happy-hour window in a market with nothing on screen to show it.
 */

const KENYA = ["Africa/Nairobi"]
const USA   = ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles"]

describe("isValidTimezone", () => {
  it("accepts real IANA zones", () => {
    expect(isValidTimezone("Africa/Nairobi")).toBe(true)
    expect(isValidTimezone("America/New_York")).toBe(true)
    expect(isValidTimezone("UTC")).toBe(true)
  })

  it("refuses anything that is not one", () => {
    for (const bad of ["Africa/Nairobo", "EAT", "+03:00", "", "   ", null, undefined, 42, {}]) {
      expect(isValidTimezone(bad)).toBe(false)
    }
  })
})

describe("defaultTimezoneFor", () => {
  it("pre-selects the only zone a single-zone country uses", () => {
    // True for most countries — an admin then never makes this choice at all.
    expect(defaultTimezoneFor(KENYA)).toBe("Africa/Nairobi")
  })

  it("refuses to guess for a multi-zone country", () => {
    expect(defaultTimezoneFor(USA)).toBeNull()
    expect(defaultTimezoneFor([])).toBeNull()
  })
})
