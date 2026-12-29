// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { ClientApiError } from "@/lib/api/client"
import { ALWAYS } from "@/lib/menu/schedule"
import type { MerchantMenu, OutletMenu } from "@/lib/queries/menus"
import { combo, context, drink, item, KES } from "@/test/menu-fixtures"

/* What a menu's screens send: the whole menu on a save, what was seen with a
 * change, and one moment for a change of every location. */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const push = vi.fn(), refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const api = vi.hoisted(() => ({ create: vi.fn(), update: vi.fn(), status: vi.fn(), schedule: vi.fn(), cancel: vi.fn(), arrange: vi.fn(), move: vi.fn(), at: vi.fn(), impact: vi.fn() }))
const write = vi.hoisted(() => (fn: (...a: unknown[]) => unknown) => () => ({ mutateAsync: fn, isPending: false }))
vi.mock("@/lib/queries/menu", () => ({ useAllMenuItems: () => ({ data: [item, drink, combo], isLoading: false, isError: false }), useSetAvailabilityAt: write(api.at) }))
vi.mock("@/lib/queries/menus", () => ({
  useCreateMenu: write(api.create), useUpdateMenu: write(api.update), useSetMenuStatus: write(api.status), useScheduleChange: write(api.schedule),
  menuStatusImpact: api.impact, useCancelScheduled: write(api.cancel), useArrangeSections: write(api.arrange), useMoveOffering: write(api.move),
}))

import { FailedChangeNotice } from "../meals/FailedChangeNotice"
import { MenuForm } from "./MenuForm"
import { MenuStatusCard } from "./MenuStatusCard"
import { OutletMenuView } from "./OutletMenuView"

let root: Root
beforeEach(() => {
  [...Object.values(api), push, refresh].forEach((f) => f.mockReset())
  api.impact.mockResolvedValue([])
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = "" })

const render = (ui: React.ReactElement) => act(async () => { root.render(ui) })
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label)
const click = (label: string) => act(async () => { button(label)!.click() })
const field = (selector: string) => document.querySelector<HTMLInputElement>(selector)!
const type = (input: HTMLInputElement, value: string) =>
  act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })) })
const tick = (text: string) => act(async () => { [...document.querySelectorAll("label")].find((l) => l.textContent!.includes(text))!.querySelector("input")!.click() })

const T0 = "2026-12-01T08:00:00.000Z"
const menu: MerchantMenu = {
  id: "m1", name: "Lunch", heading: "Lunch", reviewStatus: "AUTO_APPROVED", flagReasons: [], rejectionReason: null, description: null, status: "PUBLISHED", image: { id: "m1", url: null, width: 1, height: 1, blurDataUrl: "" }, schedule: ALWAYS,
  items: [{ id: "i1", name: "Biryani", status: "ACTIVE", isCombo: false }, { id: "gone", name: "Not loaded", status: "ARCHIVED", isCombo: false }],
  outlets: [{ ...context.outlets[0]!, schedule: null, serving: { now: true, until: null, nextAt: null } }],
  pendingChange: { id: "ch1", kind: "MENU_RETIRE", price: null, effectiveAt: "2027-01-02T06:00:00.000Z", timezone: "Africa/Nairobi", localTime: "2027-01-02T09:00" },
  createdAt: T0, updatedAt: T0,
}

describe("the menu form", () => {
  it("creates a draft with the items, places and times picked", async () => {
    api.create.mockResolvedValue({ ...menu, id: "new" })
    await render(<MenuForm context={context} />)
    type(field('input[placeholder="Breakfast"]'), "Lunch")
    await tick("Biryani"); await tick("Lunch deal"); await tick("Karen")
    await click("At set times")
    await click("Save as draft")
    expect(api.create, "hours without days").not.toHaveBeenCalled()
    await click("Mon")
    type(field('input[aria-label^="Start of hours 1"]'), "11:00"); type(field('input[aria-label^="End of hours 1"]'), "15:00")
    await click("Save as draft")
    expect(api.create).toHaveBeenCalledExactlyOnceWith({
      name: "Lunch", description: null, image: null, itemIds: ["i1", "i4"], outlets: [{ outletId: "o2", schedule: null }],
      schedule: { alwaysOn: false, windows: [{ dayOfWeek: "MONDAY", openTime: "11:00", closeTime: "15:00" }], dates: [] },
    })
    expect(push).toHaveBeenCalledWith("/menus/new")
  })

  it("keeps the picture and every item it was not told to change, and what was typed when refused", async () => {
    api.update.mockRejectedValue(new ClientApiError("changed", "CATALOGUE_CHANGED"))
    await render(<MenuForm context={context} menu={menu} />)
    type(field('input[placeholder="Breakfast"]'), "Late lunch")
    await tick("Soda")
    await click("Save changes")
    expect(api.update).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      name: "Late lunch", image: { keep: true }, itemIds: ["i1", "gone", "i3"], outlets: [{ outletId: "o1", schedule: null }], expectedUpdatedAt: T0,
    }))
    expect(field('input[placeholder="Breakfast"]').value).toBe("Late lunch")
    expect(button("Load the latest version")).toBeDefined()
  })
})

describe("publishing", () => {
  it("shows what is scheduled before a change by hand, and says it was seen", async () => {
    await render(<MenuStatusCard menu={menu} context={context} />)
    expect(document.body.textContent).toMatch(/The menu is retired on .*2 Jan 2027.*09:00/)
    expect(button("Retire later"), "one scheduled change at a time").toBeUndefined()
    await click("Retire now")
    expect(api.status).toHaveBeenCalledExactlyOnceWith({ status: "RETIRED", expectedUpdatedAt: T0, acknowledgedChanges: ["ch1"] })
  })

  it("says what customers stop seeing before it publishes, and does nothing on no", async () => {
    api.impact.mockResolvedValue([{ id: "o1", name: "Westlands", adoptsMenus: true, hides: [{ id: "i3", name: "Soda" }], shows: [], left: 4 }])
    await render(<MenuStatusCard menu={{ ...menu, status: "DRAFT", pendingChange: null }} context={context} />)
    await click("Publish now")
    expect(api.impact).toHaveBeenCalledExactlyOnceWith("m1", "PUBLISHED")
    expect(document.body.textContent).toContain("Customers stop seeing Soda")
    expect(document.body.textContent).toContain("sells only what is on a menu")
    await click("Cancel")
    expect(api.status).not.toHaveBeenCalled()
    await click("Publish now")
    await click("Publish it")
    expect(api.status).toHaveBeenCalledExactlyOnceWith({ status: "PUBLISHED", expectedUpdatedAt: T0, acknowledgedChanges: [] })
  })

  it("asks which clock only when the locations keep different ones", async () => {
    const draft = { ...menu, status: "DRAFT" as const, pendingChange: null }
    await render(<MenuStatusCard menu={draft} context={context} />)
    await click("Publish later")
    type(field('input[type="datetime-local"]'), "2027-01-02T09:00")
    await click("Schedule it")
    expect(api.schedule).toHaveBeenCalledExactlyOnceWith({ kind: "MENU_PUBLISH", menuId: "m1", at: "2027-01-02T09:00" })

    const [near, far] = context.outlets
    await render(<MenuStatusCard key="two" menu={draft} context={{ ...context, outlets: [near!, { ...far!, timezone: "Africa/Lagos" }] }} />)
    await click("Publish later")
    type(field('input[type="datetime-local"]'), "2027-01-02T09:00")
    expect(document.querySelector('[aria-label="On which clock"]')).not.toBeNull()
    expect(button("Schedule it")!.disabled).toBe(true)
  })
})

it("says that a scheduled change did not happen, for a week", async () => {
  const change = {
    ...menu.pendingChange!, status: "FAILED" as const, menu: { id: "m1", name: "Lunch" }, item: null, outlet: null, createdAt: T0,
    endedAt: "2027-01-02T06:00:10.000Z", failure: { code: "X", message: "Why" },
  }
  const day = (n: number) => Date.parse(change.endedAt) + n * 24 * 60 * 60 * 1000
  await render(<FailedChangeNotice change={change} now={day(6)} />)
  expect(document.querySelector('[role="alert"]')!.textContent).toContain("A scheduled change to Lunch didn't happen")
  await render(<FailedChangeNotice change={change} now={day(8)} />)
  expect(document.querySelector('[role="alert"]')).toBeNull()
})

describe("one location's menu", () => {
  const here: OutletMenu = {
    outlet: context.outlets[0]!, governedByMenus: true, isTrading: true, isOpenNow: true,
    menus: [{ id: "m1", name: "Rude lunch", heading: "Menu", serving: { now: false, until: null, nextAt: "2027-01-02T09:00:00.000Z" } }],
    sections: [{ id: "s1", name: "Mains", heading: "Mains", hidden: false }, { id: "s2", name: "Drinks", heading: "Drinks", hidden: false }],
    arrangement: { order: null, hidden: [] }, items: [item],
    choices: [{ id: "c1", name: "Large", groupName: "Size", isAvailable: true, soldOutUntil: null, soldOutEverywhere: false }],
    addOns: [{ id: "a1", name: "Cheese", isAvailable: true, soldOutUntil: null, soldOutEverywhere: true }],
  }

  it("lets its staff mark a choice sold out here, and nothing that is off everywhere, and arrange nothing", async () => {
    await render(<OutletMenuView menu={here} currency={KES} canArrange={false} canSellOut />)
    expect(document.body.textContent).not.toContain("Sections here")
    expect(document.body.textContent).toContain("Sold out at every location")
    const off = [...document.querySelectorAll('[aria-label="Large availability"] button')].find((b) => b.textContent === "Sold out") as HTMLButtonElement
    await act(async () => { off.click() })
    expect(api.at).toHaveBeenCalledExactlyOnceWith({ outletId: "o1", what: "modifier-options", id: "c1", isAvailable: false })
  })

  it("says what customers see here, and what they read for a held name", async () => {
    await render(<OutletMenuView menu={here} currency={KES} canArrange={false} canSellOut />)
    expect(document.body.textContent).toContain("Customers see 1 item, and can order all of them now")
    expect(document.body.textContent).toContain("customers read “Menu” while its words are reviewed")
    const off = { ...item, offerings: [{ ...item.offerings[0]!, blockers: ["NOT_ON_MENU"], serving: null }] }
    await render(<OutletMenuView menu={{ ...here, items: [off] }} currency={KES} canArrange={false} canSellOut />)
    expect(document.body.textContent).toContain("Customers don't see it: it is on none of the menus published here.")
    expect(document.body.textContent).toContain("they don't find this location")
  })

  it("saves its own order of the sections with what was there before", async () => {
    await render(<OutletMenuView menu={here} currency={KES} canArrange canSellOut />)
    expect(button("Save order")).toBeUndefined()
    await act(async () => { field('[aria-label="Move Drinks up"]').click() })
    await click("Hide Mains here")
    await click("Save order")
    expect(api.arrange).toHaveBeenCalledExactlyOnceWith({ order: ["s2", "s1"], hidden: ["s1"], expected: { order: null, hidden: [] } })
  })
})
