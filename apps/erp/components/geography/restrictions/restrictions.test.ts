import { describe, expect, it } from "vitest"
import { describeEffects, describeWindow, isoToUtcInput, utcInputToIso } from "./restrictions"

const none = { blocksRegistration: false, blocksOrdering: false, blocksPlatformDelivery: false, blocksMerchantDelivery: false, blocksPickup: false }

describe("restriction display helpers", () => {
  it("names both delivery flags as all delivery", () => {
    expect(describeEffects({ ...none, blocksPlatformDelivery: true, blocksMerchantDelivery: true })).toBe("All delivery")
    expect(describeEffects({ ...none, blocksPlatformDelivery: true })).toBe("Platform delivery")
    expect(describeEffects({ ...none, blocksOrdering: true, blocksPickup: true, blocksMerchantDelivery: true })).toBe("Ordering · Merchant delivery · Pickup")
    expect(describeEffects(none)).toBe("")
  })

  it("reads a datetime-local value as UTC, both ways", () => {
    expect(utcInputToIso("2026-12-15T10:30")).toBe("2026-12-15T10:30:00.000Z")
    expect(isoToUtcInput("2026-12-15T10:30:00.000Z")).toBe("2026-12-15T10:30")
    expect(isoToUtcInput(null)).toBe("")
    expect(utcInputToIso("")).toBeUndefined()
    expect(utcInputToIso("not a date")).toBeUndefined()
  })

  it("renders the window with a fixed zone, open-ended when there is no end", () => {
    expect(describeWindow({ startsAt: "2026-12-15T10:00:00.000Z", endsAt: null })).toBe("15 Dec 2026, 10:00 UTC → until lifted")
    expect(describeWindow({ startsAt: "2026-12-15T10:00:00.000Z", endsAt: "2026-12-16T08:30:00.000Z" })).toBe("15 Dec 2026, 10:00 UTC → 16 Dec 2026, 08:30 UTC")
  })
})
