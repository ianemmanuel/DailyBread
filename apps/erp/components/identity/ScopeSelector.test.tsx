// @vitest-environment jsdom
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ScopeSelector } from "./ScopeSelector"
import { cleanup, render } from "@/test/dom"

const ok = (data: unknown) => Promise.resolve(new Response(JSON.stringify({ status: "success", data }), { status: 200 }))

let fetchMock: ReturnType<typeof vi.fn>
beforeEach(() => {
  fetchMock = vi.fn((url: string) => url.startsWith("/api/countries")
    ? ok({ countries: [{ id: "ke", name: "Kenya" }] })
    : ok({ items: [{ id: "a1", name: "Nairobi Metro", countryId: "ke" }], total: 1 }))
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

describe("ScopeSelector editing a MARKET admin", () => {
  it("loads the assigned country's markets on mount and shows the current market", async () => {
    const host = render(<ScopeSelector isGlobalActor actorCountries={[]} allowedTiers={["GLOBAL", "COUNTRY", "MARKET"]}
      value={[{ scopeType: "MARKET", countryId: "ke", marketplaceAreaId: "a1" }]} onChange={() => {}} />)
    await settle()
    expect(fetchMock.mock.calls.map(([u]) => u)).toContain("/api/geography/marketplace-areas?countryId=ke&state=authorized")
    expect(host.textContent).toContain("Nairobi Metro")
  })

  it("asks nothing about markets for a COUNTRY scope", async () => {
    render(<ScopeSelector isGlobalActor actorCountries={[]} allowedTiers={["GLOBAL", "COUNTRY", "MARKET"]}
      value={[{ scopeType: "COUNTRY", countryId: "ke" }]} onChange={() => {}} />)
    await settle()
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("marketplace-areas"))).toBe(false)
  })
})
