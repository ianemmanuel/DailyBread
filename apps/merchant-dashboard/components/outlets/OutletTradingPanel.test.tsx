// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { renderToStaticMarkup } from "react-dom/server"
import type { MerchantOutletDetail, OutletAvailability, OutletOperatingHours } from "@repo/types/merchant-app"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
const clientFetch = vi.fn<(...a: unknown[]) => Promise<unknown>>(async () => ({}))
vi.mock("@/lib/api/client", () => ({ ClientApiError: class extends Error {}, clientFetch: (...a: unknown[]) => clientFetch(...a) }))

import { OutletTradingPanel } from "./OutletTradingPanel"
import { OutletHoursCard } from "./OutletHoursCard"

const open: OutletAvailability = {
  operational: true, reasons: [], acceptingOrders: true, open: true, closedBecause: null, mode: "AUTO", modeUntil: null, modeReason: null,
  opensAt: null, closesAt: "2026-12-24T18:00:00.000Z", timezone: "Africa/Nairobi", longestOverrideMinutes: null,
}
const outlet = (availability: OutletAvailability, over: Partial<MerchantOutletDetail> = {}) => ({
  id: "o1", status: "ACTIVE", rejectionReason: null, trading: availability, availability,
  readiness: { items: [] },
  place: { area: { id: "a", publicName: "Nairobi" }, zone: null, capabilities: { ordering: true, platformDelivery: true, merchantDelivery: false, pickup: false, mealPlans: false } },
  ...over,
}) as MerchantOutletDetail

/** Renders, presses the only button and returns the body it sent. */
async function press(availability: OutletAvailability) {
  const host = document.createElement("div")
  const root = createRoot(host)
  await act(async () => { root.render(<OutletTradingPanel outlet={outlet(availability)} canControl />) })
  const button = host.querySelector("button")!
  const label = button.textContent!.trim()
  await act(async () => { button.click() })
  root.unmount()
  const [url, init] = clientFetch.mock.calls[0] as [string, { method: string; body: string }]
  return { label, url, method: init.method, body: JSON.parse(init.body) }
}

beforeEach(() => { clientFetch.mockClear(); refresh.mockClear() })

describe("OutletTradingPanel", () => {
  it("closes an open outlet only once it is told why, with no end of its own so the schedule reopens it", async () => {
    const root = createRoot(document.body.appendChild(document.createElement("div")))
    const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent!.trim() === label)!
    await act(async () => { root.render(<OutletTradingPanel outlet={outlet(open)} canControl />) })
    await act(async () => { button("Close now").click() })
    expect(clientFetch).not.toHaveBeenCalled()
    expect(button("Close outlet").disabled).toBe(true)
    const why = document.querySelector<HTMLInputElement>('input[aria-label="Why it is closed"]')!
    act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(why, "Power cut"); why.dispatchEvent(new Event("input", { bubbles: true })) })
    await act(async () => { button("Close outlet").click() })
    act(() => root.unmount())
    const [url, init] = clientFetch.mock.calls[0] as [string, { method: string; body: string }]
    expect([url, init.method, JSON.parse(init.body)]).toEqual(["/api/outlets/o1/availability", "PUT", { mode: "FORCE_CLOSED", reason: "Power cut" }])
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("shows its people why it is closed", () => {
    const shut = { ...open, open: false, acceptingOrders: false, mode: "FORCE_CLOSED" as const, modeReason: "Power cut" }
    expect(renderToStaticMarkup(<OutletTradingPanel outlet={outlet(shut)} canControl />)).toContain("Power cut")
  })

  it("opens a closed one, and undoes any choice by following the hours again", async () => {
    const closed = { ...open, open: false, acceptingOrders: false, closedBecause: "OUTSIDE_HOURS" as const }
    expect((await press(closed)).body).toEqual({ mode: "FORCE_OPEN" })
    clientFetch.mockClear()
    expect((await press({ ...closed, mode: "PAUSED", closedBecause: "FORCED_CLOSED" })).body).toEqual({ mode: "AUTO" })
  })

  it("offers no control to a member who may not use it, or for an outlet that is not trading", () => {
    expect(renderToStaticMarkup(<OutletTradingPanel outlet={outlet(open)} canControl={false} />)).not.toContain("<button")
    const held = { ...open, operational: false, acceptingOrders: false, reasons: ["REVIEW_REJECTED" as const] }
    const html = renderToStaticMarkup(<OutletTradingPanel outlet={outlet(held, { rejectionReason: "Wrong address" })} canControl />)
    expect(html).not.toContain("<button")
    expect(html).toContain("Wrong address")
  })
})

describe("OutletHoursCard", () => {
  const day = { dayOfWeek: "MONDAY", openTime: "08:00", closeTime: "17:00", isClosed: false }
  const schedule: OutletOperatingHours = { inherits: false, hours: [day], ownHours: [day], defaultHours: [day], timezone: "Africa/Nairobi" }

  it("reads only for a member who may not change hours", () => {
    expect(renderToStaticMarkup(<OutletHoursCard outletId="o1" schedule={schedule} canEdit={false} />)).not.toContain("<button")
  })

  it("offers the business hours only to an outlet that has its own", () => {
    expect(renderToStaticMarkup(<OutletHoursCard outletId="o1" schedule={schedule} canEdit />)).toContain("Use business hours")
    expect(renderToStaticMarkup(<OutletHoursCard outletId="o1" schedule={{ ...schedule, inherits: true }} canEdit />)).not.toContain("Use business hours")
  })
})
