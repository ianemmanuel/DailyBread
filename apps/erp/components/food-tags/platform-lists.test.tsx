// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { button, cleanup, click, jsonResponse, render, type } from "@/test/dom"

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { CountryAllergensPanel } from "./CountryAllergensPanel"
import { PlatformList } from "./PlatformList"
import type { CountryAllergens, PlatformEntry } from "@/types"

const T = "2026-12-01T08:00:00.000Z"
const entry = (id: string, name: string, more: Partial<PlatformEntry> = {}): PlatformEntry =>
  ({ id, code: name.toUpperCase(), name, position: 1, status: "ACTIVE", usedBy: 0, updatedAt: T, ...more })
const milk = entry("milk", "Milk"), nuts = entry("nuts", "Nuts"), old = entry("old", "Old", { status: "DEPRECATED" })

const fetchMock = vi.fn()
const sent = () => { const [url, init] = fetchMock.mock.calls.at(-1)!; return { url, method: init.method, body: JSON.parse(init.body) } }

beforeEach(() => {
  vi.clearAllMocks()
  fetchMock.mockReset().mockImplementation(async () => jsonResponse(200, { data: {} }))
  vi.stubGlobal("fetch", fetchMock)
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const kenya: CountryAllergens = {
  country: { id: "ke", name: "Kenya" }, allergens: [{ id: "milk", code: "MILK", name: "Milk", description: null }],
  usesPlatformList: false, approval: null, canManage: true, canApprove: true,
}
const box = (name: string) => document.querySelector(`[role="checkbox"][aria-label="${name}"]`)!

describe("a country's allergens", () => {
  it("says plainly when nobody approved them, and when there is no list at all", () => {
    render(<CountryAllergensPanel data={kenya} platform={[milk, nuts, old]} />)
    expect(document.body.textContent).toContain("Not approved for Kenya")
    expect(document.querySelector('[aria-label="Old"]')).toBeNull()
    cleanup()
    render(<CountryAllergensPanel data={{ ...kenya, allergens: [], usesPlatformList: true }} platform={[milk]} />)
    expect(document.body.textContent).toContain("no list of its own")
    expect(button("Approve list")!.disabled).toBe(true)
  })

  it("saves the whole list with the one that was read, and cannot approve an unsaved one", async () => {
    render(<CountryAllergensPanel data={kenya} platform={[milk, nuts]} />)
    expect(button("Save list")!.disabled).toBe(true)
    await click(box("Nuts"))
    expect(button("Approve list")!.disabled).toBe(true)
    await click(button("Save list"))
    expect(sent()).toEqual({ url: "/api/catalogue/countries/ke/allergens", method: "PUT", body: { allergenIds: ["milk", "nuts"], expectedAllergenIds: ["milk"] } })
  })

  it("approves exactly the list on screen, with a source", async () => {
    render(<CountryAllergensPanel data={kenya} platform={[milk]} />)
    await click(button("Approve list"))
    await type(document.querySelector("#allergen-source"), "short")
    expect(button("Approve")!.disabled).toBe(true)
    await type(document.querySelector("#allergen-source"), "The food labelling act, section 4")
    await click(button("Approve"))
    expect(sent()).toEqual({
      url: "/api/catalogue/countries/ke/allergens/approve", method: "POST", body: { source: "The food labelling act, section 4", allergenIds: ["milk"] },
    })
  })

  it("shows who approved it and why, and that a change ends that", async () => {
    render(<CountryAllergensPanel data={{ ...kenya, approval: { source: "The act", approvedBy: { id: "a", name: "Ada" }, approvedAt: T } }} platform={[milk, nuts]} />)
    expect(document.body.textContent).toContain("Approved by Ada")
    expect(button("Approve list")).toBeNull()
    await click(box("Nuts"))
    expect(document.body.textContent).toContain("Saving ends the approval")
  })
})

describe("a platform list", () => {
  it("adds an entry", async () => {
    render(<PlatformList kind="item-types" entries={[]} canManage />)
    await click(button("Add item type"))
    await type(document.querySelector("#entry-name"), "Drink")
    await type(document.querySelector("#entry-code"), "DRINK")
    await click([...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent === "Add item type")!)
    expect(sent()).toEqual({ url: "/api/catalogue/item-types", method: "POST", body: { name: "Drink", code: "DRINK" } })
  })

  it("renames with the version read, and a refusal keeps what was typed", async () => {
    fetchMock.mockImplementation(async () => jsonResponse(409, { code: "CATALOGUE_CHANGED", message: "This changed since you opened it." }))
    render(<PlatformList kind="allergens" entries={[milk]} canManage />)
    await click(button("Edit Milk"))
    await type(document.querySelector("#entry-name"), "Dairy")
    await click(button("Save changes"))
    expect(sent()).toEqual({ url: "/api/catalogue/allergens/milk", method: "PATCH", body: { name: "Dairy", description: "", position: 1, expectedUpdatedAt: T } })
    expect(document.querySelector<HTMLInputElement>("#entry-name")!.value).toBe("Dairy")
    expect(document.querySelector('[role="alert"]')!.textContent).toContain("changed since")
  })

  it("asks before it withdraws, and offers nothing to who cannot manage", async () => {
    render(<PlatformList kind="allergens" entries={[milk, old]} canManage />)
    await click(button("Withdraw Milk"))
    expect(fetchMock).not.toHaveBeenCalled()
    await click([...document.querySelectorAll('[role="alertdialog"] button')].at(-1)!)
    expect(sent().body).toEqual({ status: "DEPRECATED", expectedUpdatedAt: T })
    cleanup()
    render(<PlatformList kind="allergens" entries={[milk]} canManage={false} />)
    expect(document.querySelectorAll("button")).toHaveLength(0)
  })
})

describe("dish types", () => {
  const list = [entry("a", "Alpha"), entry("b", "Beta"), entry("c", "Gamma")]

  it("move one place, with the order that was read", async () => {
    render(<PlatformList kind="dish-types" entries={list} canManage />)
    expect(button("Move Alpha up")).toBeNull()
    await click(button("Move Gamma up"))
    expect(sent()).toEqual({ url: "/api/catalogue/dish-types/order", method: "PUT", body: { ids: ["a", "c", "b"], expectedIds: ["a", "b", "c"] } })
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("are renamed without a position, with the version that was read", async () => {
    render(<PlatformList kind="dish-types" entries={list} canManage />)
    await click(button("Edit Beta"))
    expect(document.querySelector("#entry-position")).toBeNull()
    await type(document.querySelector<HTMLInputElement>("#entry-name")!, "Better")
    await click(button("Save changes"))
    expect(sent()).toEqual({ url: "/api/catalogue/dish-types/b", method: "PATCH", body: { name: "Better", description: "", expectedUpdatedAt: T } })
  })
})
