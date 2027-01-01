// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act } from "react"
import type { CustomerAddress, CustomerMarket } from "@repo/types/customer-app"

const { refresh, pick } = vi.hoisted(() => ({ refresh: vi.fn(), pick: { current: null as null | ((a: number, b: number) => void) } }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }))
/* The map needs a browser; what it reports is a point. */
vi.mock("next/dynamic", () => ({
  default: () => ({ onPick }: { onPick: (a: number, b: number) => void }) => { pick.current = onPick; return null },
}))

import { AddToYourCities } from "@/components/city/AddToYourCities"
import { RememberMarket } from "@/components/city/RememberMarket"
import { addressFormSchema } from "@/lib/validation/address"
import { button, cleanup, click, jsonResponse, render, rerender, type } from "@/test/dom"
import { AddressBook } from "./AddressBook"
import { EditAddressForm } from "./EditAddressForm"
import { YourCities } from "./YourCities"

const address: CustomerAddress = {
  id: "a1", label: "Home", addressLine1: "Rhapta Road", addressLine2: null, city: "Nairobi", postalCode: "00100",
  deliveryInstructions: "Green gate", countryId: "c1", latitude: -1.26, longitude: 36.8, isDefault: true,
  market: { id: "m1", slug: "nairobi-ke", name: "Nairobi" },
  createdAt: "2027-01-01T00:00:00.000Z", updatedAt: "2027-01-01T00:00:00.000Z",
  serviceability: {
    status: "ELIGIBLE", isEligible: true, marketplaceAreaId: "m1", marketName: "Nairobi", zoneName: "Westlands", countryId: "c1",
  },
}
const market: CustomerMarket = {
  marketplaceAreaId: "m1", slug: "nairobi-ke", name: "Nairobi", countryId: "c1", isDefault: false, isChosen: true,
  defaultAddressId: null, addressCount: 0, lastSelectedAt: null,
}
const viewport = { center: null, bounds: null }

const fetchMock = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>()
const calls = () => fetchMock.mock.calls.map(([path, init]) => ({ path, method: init?.method, body: init?.body ? JSON.parse(init.body as string) as Record<string, unknown> : undefined }))
const ok = (data: unknown) => jsonResponse(200, { status: "success", data })
const refused = (code: string) => jsonResponse(409, { status: "error", code, message: "no" })
const field = (name: string) => document.querySelector<HTMLInputElement>(`[name="${name}"]`)!

beforeEach(() => {
  refresh.mockReset(); fetchMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
  document.cookie = "db_market=; max-age=0"
})
afterEach(cleanup)

describe("changing an address", () => {
  it("sends all of it, its pin as it was, and the version it was opened at", async () => {
    fetchMock.mockResolvedValue(ok({ ...address, label: "Work", updatedAt: "2027-01-02T00:00:00.000Z" }))
    render(<EditAddressForm address={address} viewport={viewport} />)
    expect(button("Save changes")!.disabled).toBe(true)
    await type(field("label"), "Work")
    await click(button("Save changes"))
    expect(calls()).toEqual([{ path: "/api/account/addresses/a1", method: "PUT", body: {
      label: "Work", addressLine1: "Rhapta Road", addressLine2: null, city: "Nairobi", postalCode: "00100",
      deliveryInstructions: "Green gate", latitude: -1.26, longitude: 36.8, expectedUpdatedAt: address.updatedAt,
    } }])
    expect(document.body.textContent).toContain("Address saved.")
  })

  it("moves the pin", async () => {
    fetchMock.mockResolvedValue(ok(address))
    render(<EditAddressForm address={address} viewport={viewport} />)
    act(() => pick.current!(-1.3, 36.9))
    await click(button("Save changes"))
    expect(calls()[0]!.body).toMatchObject({ latitude: -1.3, longitude: 36.9 })
  })

  it("changed elsewhere meanwhile: loads the latest, keeps what was typed, and saves over that version", async () => {
    fetchMock.mockResolvedValueOnce(refused("ADDRESS_CHANGED"))
    const host = render(<EditAddressForm address={address} viewport={viewport} />)
    await type(field("label"), "Work")
    await click(button("Save changes"))
    expect(host.textContent).toContain("We've loaded the latest")
    expect(refresh).toHaveBeenCalledOnce()

    const latest = { ...address, deliveryInstructions: "Blue gate", updatedAt: "2027-01-03T00:00:00.000Z" }
    rerender(<EditAddressForm address={latest} viewport={viewport} />)
    expect(field("label").value).toBe("Work")
    expect(field("deliveryInstructions").value).toBe("Blue gate")

    fetchMock.mockResolvedValueOnce(ok({ ...latest, label: "Work", updatedAt: "2027-01-04T00:00:00.000Z" }))
    await click(button("Save changes"))
    expect(calls()[1]!.body).toMatchObject({ label: "Work", deliveryInstructions: "Blue gate", expectedUpdatedAt: latest.updatedAt })
  })

  it("takes up to 300 characters of instructions", () => {
    const typed = { addressLine1: "x", city: "y" }
    expect(addressFormSchema.safeParse({ ...typed, deliveryInstructions: "é".repeat(300) }).success).toBe(true)
    expect(addressFormSchema.safeParse({ ...typed, deliveryInstructions: "é".repeat(301) }).success).toBe(false)
  })

  it("is offered for every address, with what it tells the rider", () => {
    const host = render(<AddressBook groups={[{ citySlug: null, cityName: "Outside our cities", addresses: [address], selectedAddressId: null }]} />)
    expect(host.querySelector(`a[href="/account/addresses/a1"]`)?.textContent).toContain("Edit")
    expect(host.textContent).toContain("Green gate")
  })
})

describe("your cities", () => {
  it("looking at one tells this device only", async () => {
    fetchMock.mockResolvedValue(ok(null))
    await act(async () => { render(<RememberMarket citySlug="nairobi-ke" />) })
    expect(calls()).toEqual([{ path: "/api/markets/visit", method: "POST", body: { citySlug: "nairobi-ke" } }])
  })

  it("one is added by pressing the button", async () => {
    fetchMock.mockResolvedValue(ok({ markets: [], defaultMarketSlug: null }))
    render(<AddToYourCities citySlug="nairobi-ke" cityName="Nairobi" />)
    expect(fetchMock).not.toHaveBeenCalled()
    await click(button("Add to your cities"))
    expect(calls()).toEqual([{ path: "/api/account/markets/nairobi-ke", method: "PUT", body: { isDefault: false } }])
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("one without addresses is removed", async () => {
    fetchMock.mockResolvedValue(ok({ markets: [], defaultMarketSlug: null }))
    render(<YourCities markets={[market]} />)
    await click(button("Remove Nairobi from your cities"))
    expect(calls()).toEqual([{ path: "/api/account/markets/nairobi-ke", method: "DELETE", body: undefined }])
  })

  it("one with addresses says why it cannot be", () => {
    const host = render(<YourCities markets={[{ ...market, addressCount: 2 }]} />)
    expect(button("Remove Nairobi from your cities")).toBeNull()
    expect(host.textContent).toContain("first remove the addresses saved in it")
  })

  it("a refusal for an address saved meanwhile is explained, and shown", async () => {
    fetchMock.mockResolvedValue(refused("MARKET_HAS_ADDRESSES"))
    const host = render(<YourCities markets={[market]} />)
    await click(button("Remove Nairobi from your cities"))
    expect(host.textContent).toContain("You still have addresses saved in this city")
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("the default is still set by its own button", async () => {
    fetchMock.mockResolvedValue(ok({ markets: [], defaultMarketSlug: "nairobi-ke" }))
    render(<YourCities markets={[market]} />)
    await click(button("Make default city"))
    expect(calls()[0]!.body).toEqual({ isDefault: true })
  })
})
