import { describe, expect, it } from "vitest"
import type { OutletReadinessCode, OutletTrading } from "@repo/types/admin-app"
import { openingNote, outletCodeLabel, tradingBadge } from "./outletCodes"

const trading = (over: Partial<OutletTrading> = {}): OutletTrading => ({
  operational: true, reasons: [], acceptingOrders: true, open: true, closedBecause: null, mode: "AUTO", modeUntil: null, modeReason: null,
  opensAt: null, closesAt: "2026-12-24T18:00:00.000Z", timezone: "Africa/Nairobi", ...over,
})

describe("outlet codes", () => {
  it("words a reason, marks Geography's as the location's, and never hides an unknown one", () => {
    expect(outletCodeLabel("NOTHING_TO_SELL")).toBe("No dish on sale here")
    expect(outletCodeLabel("ARRANGEMENT_NOT_AVAILABLE")).toMatch(/^Location: /)
    expect(outletCodeLabel("SOMETHING_NEW" as OutletReadinessCode)).toBe("SOMETHING_NEW")
  })

  it("tells not trading from closed now", () => {
    expect(tradingBadge(trading()).label).toBe("Open for orders")
    expect(tradingBadge(trading({ acceptingOrders: false, open: false })).label).toBe("Closed now")
    expect(tradingBadge(trading({ operational: false, acceptingOrders: false })).label).toBe("Not trading")
  })

  it("reads times on the outlet's clock", () => {
    expect(openingNote(trading())).toBe("Open until Thu 24 Dec, 21:00")
    expect(openingNote(trading({ open: false, acceptingOrders: false, closedBecause: "NO_SCHEDULE" }))).toBe("Closed: no opening hours set")
    expect(openingNote(trading({ open: false, mode: "FORCE_CLOSED", modeUntil: "2026-12-25T05:00:00.000Z", closedBecause: "FORCED_CLOSED" })))
      .toBe("Closed by the merchant until Fri 25 Dec, 08:00")
    expect(openingNote(trading({ open: false, mode: "FORCE_CLOSED", modeReason: "Power cut", closedBecause: "FORCED_CLOSED" })))
      .toBe("Closed by the merchant until they open it again. They said: Power cut")
  })
})
