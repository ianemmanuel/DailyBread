import { describe, expect, it } from "vitest"
import type { MerchantOutletDetail, OutletAvailability } from "@repo/types/merchant-app"
import { openingLine, overridePeriods, tradingLabel, tradingNotes } from "./trading"

const trading = (over: Partial<OutletAvailability> = {}): OutletAvailability => ({
  operational: true, reasons: [], acceptingOrders: true, open: true, closedBecause: null, mode: "AUTO", modeUntil: null, modeReason: null,
  opensAt: null, closesAt: "2026-12-24T18:00:00.000Z", timezone: "Africa/Nairobi", longestOverrideMinutes: null, ...over,
})
const outlet = (over: Partial<MerchantOutletDetail>) =>
  ({ status: "ACTIVE", trading: trading(), readiness: { items: [] }, ...over }) as Pick<MerchantOutletDetail, "status" | "trading" | "readiness">

describe("tradingNotes", () => {
  it("tells an active outlet why it is not trading", () => {
    const notes = tradingNotes(outlet({ trading: trading({ operational: false, reasons: ["NOTHING_TO_SELL", "PENDING_DOCUMENTS"] }) }))
    expect(notes.map((n) => n.code)).toEqual(["NOTHING_TO_SELL", "PENDING_DOCUMENTS"])
    expect(notes[0]!.action?.href).toBe("/meals")
  })

  it("tells a waiting outlet what activation needs, without what is only worth knowing", () => {
    const notes = tradingNotes(outlet({
      status   : "PENDING_ACTIVATION",
      trading  : trading({ operational: false, reasons: ["OUTLET_PENDING_ACTIVATION"] }),
      readiness: { ready: false, automatic: false, activation: "AUTOMATIC", documents: [], items: [
        { code: "SCHEDULE_MISSING", severity: "BLOCKER" }, { code: "INSPECTION_REQUIRED", severity: "INFO" },
      ] },
    }))
    expect(notes.map((n) => n.code)).toEqual(["SCHEDULE_MISSING"])
  })

  describe("a missing payout account, by the country's policy", () => {
    const at = (severity: "INFO" | "REVIEW" | "BLOCKER") => tradingNotes(outlet({
      status   : "PENDING_ACTIVATION",
      trading  : trading({ operational: false, reasons: ["OUTLET_PENDING_ACTIVATION"] }),
      readiness: { ready: severity !== "BLOCKER", automatic: severity === "INFO", activation: "AUTOMATIC", documents: [], items: [{ code: "PAYOUT_ACCOUNT_UNVERIFIED", severity }] },
    }))

    it("ADVISORY: says nothing stands in the way", () => {
      expect(at("INFO")).toEqual([])
    })

    it("REVIEW: our team looks at it, and it is not called required", () => {
      const [note] = at("REVIEW")
      expect(note!.detail).toMatch(/our team/i)
      expect(`${note!.title} ${note!.detail}`).not.toMatch(/requir|must|can't|law/i)
      expect(note!.action?.href).toBe("/settings/payouts")
    })

    it("REQUIRED: must be verified first, with no hint of an exception", () => {
      const [note] = at("BLOCKER")
      expect(note!.title).toMatch(/required/)
      expect(note!.detail).toMatch(/can't be activated until/)
      expect(`${note!.title} ${note!.detail}`).not.toMatch(/our team|approv|admin|exception|without|support|unless/i)
      expect(note!.action?.href).toBe("/settings/payouts")
    })
  })

  it("never drops a code it does not know", () => {
    const notes = tradingNotes(outlet({ trading: trading({ reasons: ["SOMETHING_NEW" as "NOTHING_TO_SELL"] }) }))
    expect(notes[0]!.title).toMatch(/holding this outlet back/)
  })

  it("says the same generic thing about any restriction", () => {
    const [n] = tradingNotes(outlet({ trading: trading({ reasons: ["LOCATION_RESTRICTED"] }) }))
    expect(`${n!.title} ${n!.detail}`).not.toMatch(/restrict/i)
  })
})

describe("the open and closed wording", () => {
  it("tells closed apart from not trading", () => {
    expect(tradingLabel(trading())).toBe("Open")
    expect(tradingLabel(trading({ acceptingOrders: false }))).toBe("Closed")
    expect(tradingLabel(trading({ acceptingOrders: false, operational: false }))).toBe("Not trading")
  })

  it("reads times on the outlet's clock", () => {
    expect(openingLine(trading())).toContain("21:00")
    expect(openingLine(trading({ open: false, mode: "FORCE_CLOSED", modeUntil: "2026-12-25T05:00:00.000Z" }))).toContain("08:00")
    expect(openingLine(trading({ open: false, closedBecause: "NO_SCHEDULE" }))).toMatch(/no opening hours/)
  })

  it("offers only the periods the platform allows", () => {
    expect(overridePeriods({ longestOverrideMinutes: null })).toEqual([])
    expect(overridePeriods({ longestOverrideMinutes: 120 })).toEqual([30, 60, 120])
  })
})
