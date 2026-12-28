// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { ClientApiError } from "@/lib/api/client"
import type { AddOn, Impact } from "@/lib/queries/menu"
import { context, item } from "@/test/menu-fixtures"

/*
 * What an outlet's people do without editing the menu, and what archiving
 * something shared asks first.
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock("sonner", () => ({ toast }))

const api = vi.hoisted(() => ({ offering: vi.fn(), addOn: vi.fn(), archive: vi.fn(), impact: vi.fn() }))
let addOns: AddOn[] = []
vi.mock("@/lib/queries/menu", () => {
  const write = (fn: (...a: unknown[]) => unknown) => () => ({ mutateAsync: fn, isPending: false })
  return {
    useSetAvailabilityAt: write(api.offering), useSetAddOnAvailability: write(api.addOn), useArchiveAddOn: write(api.archive),
    useCreateAddOn: write(vi.fn()), useUpdateAddOn: write(vi.fn()), addOnImpact: api.impact,
    useAddOns: () => ({ data: addOns, isLoading: false, error: null, refetch: async () => ({ data: addOns }) }),
  }
})

import { AddOnLibrary } from "./AddOnLibrary"
import { MealOutletAvailability } from "./MealOutletAvailability"

let root: Root
beforeEach(() => {
  [...Object.values(api), refresh, toast.success, toast.error].forEach((f) => f.mockReset())
  addOns = [{
    id: "a1", name: "Extra cheese", description: null, priceMinor: 10000, isAvailable: true, archived: false, allergens: null,
    reviewStatus: "AUTO_APPROVED", flagReasons: [], rejectionReason: null, groups: [{ id: "g2", name: "Toppings" }],
    createdAt: "2026-12-01T08:00:00.000Z", updatedAt: "2026-12-01T08:00:00.000Z",
  } as AddOn]
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = "" })

const render = (ui: React.ReactElement) => act(async () => { root.render(ui) })
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label)
const click = (label: string) => act(async () => { button(label)!.click() })
const refused = (code: string) => new ClientApiError("Refused by the server", code)

const impact = (more: Partial<Impact> = {}): Impact => ({
  impactKey: "key-1", confirmationRequired: true, blocked: false, prices: [],
  items: [{ id: "i1", name: "Biryani", status: "ACTIVE", outlets: [], lowestBeforeMinor: 1, lowestAfterMinor: 1, problem: null }], ...more,
})

describe("sold out at one outlet", () => {
  it("names the outlet and the offering, and nothing else", async () => {
    api.offering.mockResolvedValue({})
    await render(<MealOutletAvailability item={item} outlets={context.outlets} />)
    await click("Sold out")
    expect(api.offering).toHaveBeenCalledExactlyOnceWith({ outletId: "o1", what: "offerings", id: "of1", isAvailable: false })
    expect(button("Sold out")!.getAttribute("aria-pressed")).toBe("true")
  })

  it("goes back when the server refuses, in the server's words", async () => {
    api.offering.mockRejectedValue(refused("NOT_FOUND"))
    await render(<MealOutletAvailability item={item} outlets={context.outlets} />)
    await click("Sold out")
    expect(button("Available")!.getAttribute("aria-pressed")).toBe("true")
    expect(toast.error).toHaveBeenCalledWith("Refused by the server")
  })
})

describe("sold out until", () => {
  it("sends the time as it is on the outlet's clock", async () => {
    api.offering.mockResolvedValue({})
    const off = { ...item, offerings: [{ ...item.offerings[0]!, isAvailable: false }] }
    await render(<MealOutletAvailability item={off} outlets={context.outlets} />)
    expect(document.body.textContent).toContain("Until you turn it back on")
    await act(async () => { [...document.querySelectorAll("button")].find((b) => b.textContent!.startsWith("Set a time"))!.click() })
    const input = document.querySelector<HTMLInputElement>('input[type="datetime-local"]')!
    act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "2027-01-02T09:00"); input.dispatchEvent(new Event("input", { bubbles: true })) })
    await click("Save")
    expect(api.offering).toHaveBeenCalledExactlyOnceWith({ outletId: "o1", what: "offerings", id: "of1", isAvailable: false, until: "2027-01-02T09:00" })
  })

  it("says when it is back on that clock, and offers no time where there is no clock", async () => {
    const off = { ...item, offerings: [{ ...item.offerings[0]!, isAvailable: false, soldOutUntil: "2027-01-02T06:00:00.000Z", missing: ["Size"] }] }
    await render(<MealOutletAvailability item={off} outlets={context.outlets} />)
    expect(document.body.textContent).toMatch(/Back .*2 Jan.*09:00/)
    expect(document.body.textContent).toContain("too little left to choose for Size")
    await render(<MealOutletAvailability item={off} outlets={context.outlets.map((o) => ({ ...o, timezone: null }))} />)
    expect(document.body.textContent).not.toMatch(/Set a time|Change/)
  })
})

describe("add-ons", () => {
  it("gives an outlet's staff no switch for every outlet, and no editing", async () => {
    await render(<AddOnLibrary context={{ ...context, capabilities: { author: false, soldOut: true, soldOutEverywhere: false } }} />)
    expect(document.body.textContent).toContain("Extra cheese")
    for (const label of ["Sold out", "New add-on", "Edit Extra cheese", "Archive Extra cheese"]) expect(button(label), label).toBeUndefined()
  })

  it("archives only after the items it touches were shown, with that answer's key", async () => {
    api.impact.mockResolvedValue(impact())
    await render(<AddOnLibrary context={context} />)
    await click("Archive Extra cheese")
    expect(document.body.textContent).toContain("Biryani")
    expect(api.archive).not.toHaveBeenCalled()
    await click("Cancel")
    expect(api.archive).not.toHaveBeenCalled()

    await click("Archive Extra cheese")
    await click("Save for all of them")
    expect(api.archive).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ addOnId: "a1", archive: true, impactKey: "key-1" }))
  })

  it("shows it again when what it touches changed, and sends the new key only once confirmed", async () => {
    api.impact.mockResolvedValueOnce(impact()).mockResolvedValue(impact({ impactKey: "key-2" }))
    api.archive.mockRejectedValueOnce(refused("IMPACT_CHANGED")).mockResolvedValue({})
    await render(<AddOnLibrary context={context} />)
    await click("Archive Extra cheese")
    await click("Save for all of them")
    expect(document.body.textContent).toContain("changed while you were looking")
    expect(api.archive).toHaveBeenCalledTimes(1)
    await click("Save for all of them")
    expect(api.archive).toHaveBeenLastCalledWith(expect.objectContaining({ impactKey: "key-2" }))
  })

  it("cannot save a change that would break an item on the menu", async () => {
    api.impact.mockResolvedValue(impact({ blocked: true }))
    await render(<AddOnLibrary context={context} />)
    await click("Archive Extra cheese")
    expect(button("Save for all of them")).toBeUndefined()
    await click("Back to editing")
    expect(api.archive).not.toHaveBeenCalled()
  })
})
