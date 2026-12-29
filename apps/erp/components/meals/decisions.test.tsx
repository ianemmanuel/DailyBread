// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { button, byText, cleanup, click, jsonResponse, render } from "@/test/dom"

/*
 * Decisions on the catalogue: each carries the state it was made on, and a
 * stale one is never retried on words the admin has not read.
 */

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock("sonner", () => ({ toast }))
// The reason step has its own server list; here it only has to hand over a choice.
vi.mock("@/components/reasons/ReasonPicker", async (original) => ({
  ...(await original<typeof import("@/components/reasons/ReasonPicker")>()),
  ReasonPicker: ({ action, value, onChange }: { action: string; value: object; onChange: (v: object) => void }) => (
    <button type="button" onClick={() => onChange({ ...value, reasonCode: "BAD_WORDS" })}>{`pick ${action}`}</button>
  ),
}))

import { SharedVerdict } from "./SharedVerdict"
import { GroupCard } from "./GroupCard"
import { MealModerationActions } from "@/components/merchants/MealModerationActions"
import { ListingControls } from "@/components/merchants/listings/ListingControls"
import type { AdminGroup, AdminItemDetail } from "@/types"

const T = "2026-12-01T08:00:00.000Z"
const fetchMock = vi.fn()
const sent = (n = 0) => ({ url: fetchMock.mock.calls[n]![0], body: JSON.parse(fetchMock.mock.calls[n]![1].body) })

beforeEach(() => {
  vi.clearAllMocks()
  fetchMock.mockReset().mockImplementation(async () => jsonResponse(200, { data: {} }))
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const target = { id: "g1", name: "Size", reviewStatus: "FLAGGED" as const, updatedAt: T }
const group: AdminGroup = {
  id: "g1", name: "Size", description: null, kind: "VARIANT", minSelect: 1, maxSelect: 1, required: true, createdAt: T, updatedAt: T,
  reviewStatus: "AUTO_APPROVED", flagReasons: [], rejectionReason: null, choices: [],
}
const item = {
  id: "i1", name: "Biryani", status: "ACTIVE", adminStatus: "ACTIVE", reviewStatus: "FLAGGED", flagReasons: [], updatedAt: T,
  merchant: { id: "m1", legalBusinessName: "M", countryId: "ke" }, groups: [],
} as unknown as AdminItemDetail

describe("the verdict on something shared", () => {
  it("approves the version on the page", async () => {
    render(<SharedVerdict kind="modifier-groups" target={target} usedBy={3} countryId="ke" />)
    expect(document.body.textContent).toContain("Shared by 3 items.")
    await click(button("Approve options"))
    expect(sent()).toEqual({ url: "/api/catalogue/modifier-groups/g1/approve", body: { expectedUpdatedAt: T } })
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("sends back with a reason, and says what it does to the items", async () => {
    render(<SharedVerdict kind="add-ons" target={{ ...target, id: "a1" }} countryId="ke" />)
    await click(button("Send back"))
    expect(document.body.textContent).toContain("The items that use it stay on sale.")
    await click(byText("pick modifier_group.sent_back", "button"))
    await click([...document.querySelectorAll('[role="alertdialog"] button')].at(-1)!)
    expect(sent()).toEqual({ url: "/api/catalogue/add-ons/a1/send-back", body: { expectedUpdatedAt: T, reasonCode: "BAD_WORDS" } })
  })

  it("judges a menu's name without holding what is on it", async () => {
    render(<SharedVerdict kind="labels/MENU" target={{ ...target, id: "m1", name: "Lunch" }} countryId="ke" />)
    await click(button("Send back"))
    expect(document.body.textContent).toContain("Everything in it stays on sale.")
    await click(byText("pick modifier_group.sent_back", "button"))
    await click([...document.querySelectorAll('[role="alertdialog"] button')].at(-1)!)
    expect(sent()).toEqual({ url: "/api/catalogue/labels/MENU/m1/send-back", body: { expectedUpdatedAt: T, reasonCode: "BAD_WORDS" } })
  })

  it("on a stale version, closes and shows what is there now instead of trying again", async () => {
    fetchMock.mockImplementation(async () => jsonResponse(409, { code: "CATALOGUE_CHANGED", message: "This changed since you opened it." }))
    render(<SharedVerdict kind="modifier-groups" target={target} usedBy={1} countryId="ke" />)
    await click(button("Send back"))
    await click(byText("pick modifier_group.sent_back", "button"))
    await click([...document.querySelectorAll('[role="alertdialog"] button')].at(-1)!)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(toast.error).toHaveBeenCalledWith("This changed since you opened it.")
    expect(toast.success).not.toHaveBeenCalled()
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("keeps the dialog when another refusal can be answered in it", async () => {
    fetchMock.mockImplementation(async () => jsonResponse(400, { code: "REASON_NOT_APPLICABLE", message: "Not a reason for this" }))
    render(<SharedVerdict kind="modifier-groups" target={target} usedBy={1} countryId="ke" />)
    await click(button("Send back"))
    await click(byText("pick modifier_group.sent_back", "button"))
    await click([...document.querySelectorAll('[role="alertdialog"] button')].at(-1)!)
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe("an item", () => {
  it("is approved at the version read, and sanctioned from the status seen", async () => {
    render(<MealModerationActions item={item} canModerate canEnforce />)
    await click(button("Approve"))
    expect(sent()).toEqual({ url: "/api/catalogue/items/i1/approve", body: { expectedUpdatedAt: T } })
    await click(button("Suspend"))
    await click(byText("pick menu_item.suspended", "button"))
    await click([...document.querySelectorAll('[role="alertdialog"] button')].at(-1)!)
    expect(sent(1)).toEqual({ url: "/api/catalogue/items/i1/status", body: { status: "SUSPENDED", expectedStatus: "ACTIVE", reasonCode: "BAD_WORDS" } })
  })

  it("is not approved while a group holds it, nor judged while a draft", () => {
    render(<MealModerationActions item={{ ...item, groups: [{ ...group, blocksItem: true, usedByCount: 2 }] }} canModerate canEnforce={false} />)
    expect(button("Approve")!.disabled).toBe(true)
    expect(document.body.textContent).toContain("Resolve “Size”")
    cleanup()
    render(<MealModerationActions item={{ ...item, status: "DRAFT" }} canModerate canEnforce={false} />)
    expect(button("Approve")).toBeNull()
  })
})

it("a listing's control sends the state it was seen in", async () => {
  render(
    <ListingControls offeringId="o1" countryId="ke" itemName="Biryani" outletName="Westlands" adminStatus="SUSPENDED" hidden removed={false}
      canEscalate={false} canModerate canEnforce pendingEscalation={null} />,
  )
  await click(button("Restore visibility"))
  await click(button("Restore"))
  expect(sent()).toEqual({ url: "/api/catalogue/offerings/o1/unhide", body: { expectedStatus: "SUSPENDED", expectedHidden: true } })
})

it("escalation offers the recipients the server names", async () => {
  fetchMock.mockImplementation(async () => jsonResponse(200, { data: { recipients: [] } }))
  render(
    <ListingControls offeringId="o1" countryId="ke" itemName="Biryani" outletName="Westlands" adminStatus="ACTIVE" hidden={false} removed={false}
      canEscalate canModerate canEnforce={false} pendingEscalation={null} />,
  )
  await click(button("Escalate to a country admin"))
  expect(fetchMock.mock.calls[0]![0]).toBe("/api/catalogue/offerings/o1/escalation-recipients")
  expect(document.body.textContent).toContain("No country admin with meals moderation is available")
})

describe("a group's card", () => {
  const KES = { code: "KES", symbol: "KSh", minorUnitDigits: 2 }
  const choice = { id: "c", name: "Regular", priceMinor: 0, groupPriceMinor: null, isAvailable: true, addOn: null }

  it("names the kind and the rule", () => {
    render(<GroupCard group={{ ...group, choices: [choice] }} currency={KES} held={false} />)
    expect(document.body.textContent).toContain("Variant")
    expect(document.body.textContent).toContain("must choose 1")
  })

  it("shows an add-on under review as held, and that the item is not", () => {
    const bacon = { ...choice, id: "b", name: "Bacon", priceMinor: 5000, addOn: { id: "a", priceMinor: 5000, archived: false, reviewStatus: "FLAGGED" as const, withheld: true } }
    render(<GroupCard group={{ ...group, kind: "ADD_ON", required: false, maxSelect: 2, choices: [choice, bacon] }} currency={KES} held={false} />)
    expect(document.body.textContent).toContain("optional · up to 2")
    expect(document.body.textContent).toContain("(under review)")
    expect(document.querySelector("a")!.getAttribute("href")).toBe("/meals/add-ons?status=all&search=Bacon")
    expect(document.body.textContent).toContain("The item stays on sale.")
  })
})
