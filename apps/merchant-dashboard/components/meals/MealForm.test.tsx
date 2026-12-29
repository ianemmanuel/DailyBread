// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { ClientApiError } from "@/lib/api/client"
import type { Impact, LibraryGroup } from "@/lib/queries/menu"
import { combo, context, drink, item, size } from "@/test/menu-fixtures"

/*
 * The item form with the REAL group sheet and impact dialog: what each save
 * sends, that finishing a group never submits the item, that a shared change
 * is confirmed, and that a 409 loses nothing.
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const push = vi.fn(), refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const api = vi.hoisted(() => ({
  createItem: vi.fn(), updateItem: vi.fn(), setStatus: vi.fn(), latest: vi.fn(),
  createGroup: vi.fn(), updateGroup: vi.fn(), groupImpact: vi.fn(),
}))
let groups: LibraryGroup[] = []
vi.mock("@/lib/queries/menu", () => {
  const write = (fn: (...a: unknown[]) => unknown) => () => ({ mutateAsync: fn, isPending: false })
  return {
    useCreateMenuItem: write(api.createItem), useUpdateMenuItem: write(api.updateItem), useSetMenuItemStatus: write(api.setStatus),
    useCreateMenuSection: write(vi.fn()), useCreateGroup: write(api.createGroup), useUpdateGroup: write(api.updateGroup),
    useCreateAddOn: write(vi.fn()), useUpdateAddOn: write(vi.fn()), addOnImpact: vi.fn(),
    useAddOns: () => ({ data: [], error: null }),
    useAllMenuItems: () => ({ data: [drink, combo], isError: false }),
    useOptionGroups: () => ({ data: groups, isError: false, refetch: async () => ({ data: groups }) }),
    fetchMenuItem: api.latest, groupImpact: api.groupImpact,
  }
})

import { MealForm } from "./MealForm"

let root: Root, host: HTMLDivElement

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset()); push.mockClear(); refresh.mockClear()
  groups = [size]
  api.createItem.mockResolvedValue({ ...item, id: "new", status: "DRAFT" })
  api.updateItem.mockResolvedValue(item)
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = "" })

function type(input: HTMLInputElement, value: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
  act(() => { set.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })) })
}
const field = (selector: string) => document.querySelector<HTMLInputElement>(selector)!
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label)!
const click = (label: string) => act(async () => { button(label).click() })
const render = (ui: React.ReactElement) => act(async () => { root.render(ui) })
const name = () => field('input[placeholder="Chicken Biryani"]')

const impact = (more: Partial<Impact> = {}): Impact => ({
  impactKey: "key-1", confirmationRequired: true, blocked: false,
  prices: [{ group: "Size", choice: "Large", beforeMinor: 5000, afterMinor: 6000 }],
  items: ["Biryani", "Pilau"].map((n) => ({
    id: n, name: n, status: "ACTIVE" as const, outlets: [{ outletId: "o1", priceMinor: 125000 }], lowestBeforeMinor: 125000, lowestAfterMinor: 125000, problem: null,
  })),
  ...more,
})

describe("creating an item", () => {
  it("saves a draft with nothing but a name and a price, sold nowhere", async () => {
    await render(<MealForm context={context} tax={null} />)
    type(name(), "Plate"); type(field('input[aria-label^="Price, in"]'), "1000")
    await click("Save as draft")

    expect(api.createItem).toHaveBeenCalledWith({
      name: "Plate", description: null, portionSize: null, ingredients: null, prepTimeMinutes: null, basePriceMinor: 100000,
      typeId: null, sectionId: null, allergens: null, cuisineIds: [], dietaryTagIds: [], dishTypeIds: [], groupIds: [], slots: [], images: [], isCombo: false, offerings: [],
    })
    expect(api.setStatus).not.toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith("/meals/new")
  })

  it("offers dish types only when there are some, and sends those picked", async () => {
    await render(<MealForm context={context} tax={null} />)
    expect(document.body.textContent).not.toContain("Dish types")
    act(() => root.unmount()); root = createRoot(host)
    await render(<MealForm context={{ ...context, dishTypes: [{ id: "d1", name: "Flat", description: null }, { id: "d2", name: "Round", description: null }] }} tax={null} />)
    type(name(), "Plate"); type(field('input[aria-label^="Price, in"]'), "1000")
    await click("Round")
    await click("Save as draft")
    expect(api.createItem.mock.calls[0]![0]).toMatchObject({ dishTypeIds: ["d2"] })
  })

  it("does not go on the menu without a type", async () => {
    await render(<MealForm context={context} tax={null} />)
    type(name(), "Plate"); type(field('input[aria-label^="Price, in"]'), "1000")
    await click("Put on the menu")
    expect(api.createItem).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("Say what type of item it is")
  })

  it("a group is created by itself, put on the item, and never submits the item", async () => {
    api.createGroup.mockImplementation(async (body) => {
      const made = { ...size, id: "g9", name: body.name, usedBy: [] }
      groups = [...groups, made]
      return made
    })
    await render(<MealForm context={context} tax={null} />)
    type(name(), "Plate"); type(field('input[aria-label^="Price, in"]'), "1000")
    await click("New group")
    type(field('input[placeholder="Size"]'), "Portion")
    type(field('input[placeholder="e.g. Regular"]'), "Half"); type(field('input[placeholder="e.g. Large"]'), "Full")
    await click("Create group")

    expect(api.createGroup).toHaveBeenCalledWith({
      name: "Portion", description: null, kind: "VARIANT", minSelect: 1, maxSelect: 1, choices: [{ name: "Half", priceMinor: 0 }, { name: "Full", priceMinor: 0 }],
    })
    expect(api.createItem).not.toHaveBeenCalled()

    await click("Save as draft")
    expect(api.createItem.mock.calls[0]![0]).toMatchObject({ groupIds: ["g9"] })
  })
})

describe("editing an item", () => {
  it("sends the version it was opened on, its groups and what it declares, and no outlets", async () => {
    await render(<MealForm context={context} tax={null} item={item} />)
    type(name(), "Biryani special")
    await click("Save changes")
    const body = api.updateItem.mock.calls[0]![0]
    expect(body).toMatchObject({
      name: "Biryani special", expectedUpdatedAt: item.updatedAt, groupIds: ["g1"], typeId: "t1", sectionId: "s1",
      allergens: [{ allergenId: "milk", presence: "CONTAINS" }],
    })
    expect(body).not.toHaveProperty("offerings")
    expect(refresh).toHaveBeenCalled()
  })

  it("a 409 keeps what was typed and offers the latest version", async () => {
    api.updateItem.mockRejectedValue(new ClientApiError("changed", "CATALOGUE_CHANGED"))
    api.latest.mockResolvedValue({ ...item, name: "Somebody else's", updatedAt: "later" })
    await render(<MealForm context={context} tax={null} item={item} />)
    type(name(), "Mine")
    await click("Save changes")

    expect(api.updateItem).toHaveBeenCalledTimes(1)
    expect(name().value).toBe("Mine")
    expect(refresh).not.toHaveBeenCalled()
    await click("Load the latest version")
    expect(refresh).toHaveBeenCalled()
  })
})

describe("a combo", () => {
  it("is made of parts and has no options", async () => {
    await render(<MealForm context={context} tax={null} combo />)
    expect(button("New group")).toBeUndefined()
    type(name(), "Deal"); type(field('input[aria-label^="Price, in"]'), "1000")
    await click("Save as draft")
    expect(api.createItem, "a part without a name").not.toHaveBeenCalled()
    type(field('input[aria-label="Name of part 1"]'), "Main"); type(field('input[aria-label="Name of part 2"]'), "Drink")
    await click("Save as draft")
    expect(api.createItem.mock.calls[0]![0]).toMatchObject({
      isCombo: true, groupIds: [], slots: [{ name: "Main", required: true, items: [] }, { name: "Drink", required: true, items: [] }],
    })
  })

  it("keeps its parts and what each adds, and says a price change is coming", async () => {
    const pendingChange = {
      id: "ch1", kind: "ITEM_PRICE" as const, price: { mode: "EXACT" as const, amountMinor: 150000 },
      effectiveAt: "2027-01-02T06:00:00.000Z", timezone: "Africa/Nairobi", localTime: "2027-01-02T09:00",
    }
    await render(<MealForm context={context} tax={null} item={{ ...combo, pendingChange }} />)
    expect(document.body.textContent).toMatch(/main price becomes .*1,500.*2 Jan 2027.*09:00.*Africa\/Nairobi/)
    type(field('input[aria-label^="What Soda adds"]'), "30")
    await click("Save changes")
    const body = api.updateItem.mock.calls[0]![0]
    expect(body).toMatchObject({ slots: [{ id: "sl1", name: "Drink", required: true, items: [{ itemId: "i3", upchargeMinor: 3000 }] }], acknowledgedChanges: ["ch1"] })
    expect(body).not.toHaveProperty("isCombo")
  })
})

describe("changing a group several items use", () => {
  async function editSize() {
    await render(<MealForm context={context} tax={null} item={item} />)
    await click("Edit Size")
    type(field('input[aria-label^="Extra charge for Large"]'), "60")
    await click("Save group")
  }

  it("shows every item and price, and saves with the key only once confirmed", async () => {
    api.groupImpact.mockResolvedValue(impact())
    api.updateGroup.mockResolvedValue(size)
    await editSize()
    expect(api.updateGroup).not.toHaveBeenCalled()
    const dialog = document.querySelector('[role="alertdialog"]')!
    expect(dialog.textContent).toContain("This changes 2 items")
    expect(dialog.textContent).toMatch(/Biryani.*Westlands.*Pilau/)
    await click("Save for all of them")
    expect(api.updateGroup.mock.calls[0]![0]).toMatchObject({ groupId: "g1", impactKey: "key-1", expectedUpdatedAt: size.updatedAt })
    expect(api.updateItem).not.toHaveBeenCalled()
  })

  it("asks again when what it affects changed meanwhile", async () => {
    api.groupImpact.mockResolvedValueOnce(impact()).mockResolvedValueOnce(impact({ impactKey: "key-2" }))
    api.updateGroup.mockRejectedValueOnce(new ClientApiError("again", "IMPACT_CHANGED")).mockResolvedValueOnce(size)
    await editSize()
    await click("Save for all of them")
    expect(document.body.textContent).toContain("changed while you were looking")
    await click("Save for all of them")
    expect(api.updateGroup.mock.calls.map((c) => c[0].impactKey)).toEqual(["key-1", "key-2"])
  })

  it("cannot be saved while it would break an item on the menu", async () => {
    const [first, second] = impact().items
    api.groupImpact.mockResolvedValue(impact({ blocked: true, items: [first!, { ...second!, problem: { code: "X", message: "Pilau would cost nothing." } }] }))
    await editSize()
    expect(document.body.textContent).toContain("Pilau would cost nothing.")
    expect(button("Save for all of them")).toBeUndefined()
    await click("Back to editing")
    expect(api.updateGroup).not.toHaveBeenCalled()
    // Still open, with what was typed.
    expect(field('input[aria-label^="Extra charge for Large"]').value).toBe("60")
  })

  it("needs no dialog when one item uses it", async () => {
    api.groupImpact.mockResolvedValue(impact({ confirmationRequired: false }))
    api.updateGroup.mockResolvedValue(size)
    await editSize()
    expect(api.updateGroup.mock.calls[0]![0]).toMatchObject({ impactKey: "" })
  })
})
