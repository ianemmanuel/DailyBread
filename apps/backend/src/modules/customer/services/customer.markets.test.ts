import { describe, expect, it } from "vitest"
import { resolveCustomerMarkets, type ListedMarketInfo } from "./customer.markets"

/* Listed markets (MarketplaceAreas), by area id. Their slugs are the areas'
 * own, unlike any City slug: a market is never a City. */
const market = (id: string, slug: string, name: string): ListedMarketInfo =>
  ({ id, slug, name, countryId: "ke" })

const listed = new Map([
  ["nbo", market("nbo", "nairobi-central", "Nairobi Central")],
  ["mba", market("mba", "mombasa-island", "Mombasa Island")],
])

const at = (day: number) => new Date(Date.UTC(2026, 0, day))

describe("resolveCustomerMarkets", () => {
  it("returns nothing for a customer with no choices and no addresses", () => {
    const result = resolveCustomerMarkets({ rows: [], addresses: [], listed })
    expect(result.markets).toEqual([])
    expect(result.defaultMarketId).toBeNull()
  })

  it("honours an explicit default address while it is still placed in the market", () => {
    const result = resolveCustomerMarkets({
      rows     : [{ marketplaceAreaId: "nbo", isDefault: false, defaultAddressId: "old", lastSelectedAt: at(1) }],
      addresses: [
        { id: "old", marketplaceAreaId: "nbo", createdAt: at(1) },
        { id: "new", marketplaceAreaId: "nbo", createdAt: at(2) },
      ],
      listed,
    })
    expect(result.defaultAddressByMarket.get("nbo")).toBe("old")
  })

  it("ignores a claimed default whose pin is now placed elsewhere, falling back to the newest address", () => {
    const result = resolveCustomerMarkets({
      rows     : [{ marketplaceAreaId: "nbo", isDefault: false, defaultAddressId: "moved", lastSelectedAt: at(1) }],
      addresses: [
        { id: "moved", marketplaceAreaId: "mba", createdAt: at(3) },
        { id: "a", marketplaceAreaId: "nbo", createdAt: at(1) },
        { id: "b", marketplaceAreaId: "nbo", createdAt: at(2) },
      ],
      listed,
    })
    expect(result.defaultAddressByMarket.get("nbo")).toBe("b")
    /* Mombasa has no row but has an address, so it is one of your markets. */
    expect(result.defaultAddressByMarket.get("mba")).toBe("moved")
  })

  it("keeps defaults per market — one market's default never displaces another's", () => {
    const result = resolveCustomerMarkets({
      rows: [
        { marketplaceAreaId: "nbo", isDefault: true, defaultAddressId: "home", lastSelectedAt: at(1) },
        { marketplaceAreaId: "mba", isDefault: false, defaultAddressId: "beach", lastSelectedAt: at(2) },
      ],
      addresses: [
        { id: "home", marketplaceAreaId: "nbo", createdAt: at(1) },
        { id: "work", marketplaceAreaId: "nbo", createdAt: at(5) },
        { id: "beach", marketplaceAreaId: "mba", createdAt: at(2) },
      ],
      listed,
    })
    expect(result.defaultAddressByMarket.get("nbo")).toBe("home")
    expect(result.defaultAddressByMarket.get("mba")).toBe("beach")
  })

  it("an explicit default market beats a more recent selection", () => {
    const result = resolveCustomerMarkets({
      rows: [
        { marketplaceAreaId: "nbo", isDefault: true, defaultAddressId: null, lastSelectedAt: at(1) },
        { marketplaceAreaId: "mba", isDefault: false, defaultAddressId: null, lastSelectedAt: at(9) },
      ],
      addresses: [],
      listed,
    })
    expect(result.defaultMarketId).toBe("nbo")
    expect(result.markets.map((m) => m.slug)).toEqual(["nairobi-central", "mombasa-island"])
  })

  it("without an explicit default market, the most recently selected market is the default", () => {
    const result = resolveCustomerMarkets({
      rows: [
        { marketplaceAreaId: "nbo", isDefault: false, defaultAddressId: null, lastSelectedAt: at(1) },
        { marketplaceAreaId: "mba", isDefault: false, defaultAddressId: null, lastSelectedAt: at(9) },
      ],
      addresses: [],
      listed,
    })
    expect(result.defaultMarketId).toBe("mba")
    expect(result.markets[0]).toMatchObject({ slug: "mombasa-island", isDefault: true })
  })

  it("with no market rows at all, the newest address's market is the default", () => {
    const result = resolveCustomerMarkets({
      rows     : [],
      addresses: [
        { id: "a", marketplaceAreaId: "nbo", createdAt: at(1) },
        { id: "b", marketplaceAreaId: "mba", createdAt: at(2) },
      ],
      listed,
    })
    expect(result.defaultMarketId).toBe("mba")
  })

  it("drops a market that is no longer listed, even when it was the explicit default", () => {
    const result = resolveCustomerMarkets({
      rows: [
        { marketplaceAreaId: "closed", isDefault: true, defaultAddressId: null, lastSelectedAt: at(9) },
        { marketplaceAreaId: "nbo", isDefault: false, defaultAddressId: null, lastSelectedAt: at(1) },
      ],
      addresses: [{ id: "x", marketplaceAreaId: "closed", createdAt: at(1) }],
      listed,
    })
    expect(result.markets.map((m) => m.marketplaceAreaId)).toEqual(["nbo"])
    expect(result.defaultMarketId).toBe("nbo")
  })

  it("counts addresses per market and reports a market chosen without any address", () => {
    const result = resolveCustomerMarkets({
      rows     : [{ marketplaceAreaId: "mba", isDefault: false, defaultAddressId: null, lastSelectedAt: at(1) }],
      addresses: [{ id: "a", marketplaceAreaId: "nbo", createdAt: at(1) }, { id: "b", marketplaceAreaId: "nbo", createdAt: at(2) }],
      listed,
    })
    const byMarket = Object.fromEntries(result.markets.map((m) => [m.marketplaceAreaId, m]))
    expect(byMarket.nbo).toMatchObject({ addressCount: 2, defaultAddressId: "b", lastSelectedAt: null })
    expect(byMarket.mba).toMatchObject({ addressCount: 0, defaultAddressId: null })
  })

  /* The slice 10 regression: the market is the area. Its slug (what
   * /city/[slug], the delivery cookie and "make default" all use) is the
   * area's, and each market reports it, so nothing has to map a City slug. */
  it("names each market by its area id and slug, never a city", () => {
    const result = resolveCustomerMarkets({
      rows     : [{ marketplaceAreaId: "nbo", isDefault: true, defaultAddressId: null, lastSelectedAt: at(1) }],
      addresses: [],
      listed,
    })
    expect(result.markets).toEqual([{
      marketplaceAreaId: "nbo", slug: "nairobi-central", name: "Nairobi Central", countryId: "ke",
      isDefault: true, defaultAddressId: null, addressCount: 0, lastSelectedAt: at(1).toISOString(),
    }])
    expect(Object.keys(result.markets[0]!)).toEqual(
      ["marketplaceAreaId", "slug", "name", "countryId", "isDefault", "defaultAddressId", "addressCount", "lastSelectedAt"])
  })
})
