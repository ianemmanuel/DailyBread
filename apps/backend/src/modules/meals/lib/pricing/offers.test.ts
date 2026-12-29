import { readFileSync } from "node:fs"
import { describe, it, expect } from "vitest"
import { deriveDiscountState } from "@/lib/pricing/discount"
import { offerAppliesAtAnyOutlet, offerAppliesNow, type OfferRow } from "./offers"

const NOW = new Date("2026-09-30T12:00:00Z")

type Dates = "startsAt" | "endsAt" | "suspendedAt"
type CaseOffer = Omit<OfferRow, Dates | "outlets" | "items"> & {
  startsAt: string; endsAt: string | null; suspendedAt: string | null
  outlets: string[]; items: string[]; state: string; applies: boolean
}
interface Case { now: string; zone: string; live: boolean; offers: CaseOffer[] }

const { offers: cases } = JSON.parse(readFileSync(new URL("./testdata/cases.json", import.meta.url), "utf8")) as { offers: Case[] }
const date = (v: string | null) => (v ? new Date(v) : null)
const row = (o: CaseOffer): OfferRow => ({
  ...o, startsAt: new Date(o.startsAt), endsAt: date(o.endsAt), suspendedAt: date(o.suspendedAt),
  outlets: o.outlets.map((outletId) => ({ outletId })), items: o.items.map((menuItemId) => ({ menuItemId })),
})

/* The file is the Go backend's (promotions/internal/offers/testdata/cases.json),
 * which prices by the same offers: change both copies together. */
describe("the cases shared with the Go backend", () => {
  it("has enough of them to mean something", () => {
    expect(cases.length).toBeGreaterThan(100)
  })

  it("agrees on every offer's state, and on whether it applies", () => {
    for (const c of cases) {
      const now = new Date(c.now)
      for (const o of c.offers) {
        expect(deriveDiscountState(row(o), now, c.live)).toBe(o.state)
        expect(offerAppliesNow(row(o), "here", c.live, now, c.zone)).toBe(o.applies)
      }
    }
  })
})

describe("offerAppliesAtAnyOutlet", () => {
  /* 12:00 UTC is 02:00 the next day in Pacific/Kiritimati (UTC+14). */
  it("judges each outlet on its own clock", () => {
    const happyHour: OfferRow = {
      id: "o-1", name: "x", type: "PERCENTAGE_OFF_ITEMS", percentBps: 1000, amountMinor: null, minSubtotalMinor: null,
      appliesToAllOutlets: true, appliesToAllItems: true, startsAt: new Date("2026-09-01T00:00:00Z"), endsAt: null,
      daysOfWeek: [], startTime: "01:00", endTime: "03:00", isPaused: false, suspendedAt: null,
      budgetMinor: null, spentMinor: 0, maxRedemptions: null, redemptionCount: 0, outlets: [], items: [],
    }
    expect(offerAppliesAtAnyOutlet(happyHour, [{ id: "a", timeZone: "UTC" }], true, NOW)).toBe(false)
    expect(offerAppliesAtAnyOutlet(happyHour, [{ id: "a", timeZone: "UTC" }, { id: "b", timeZone: "Pacific/Kiritimati" }], true, NOW)).toBe(true)
  })
})
