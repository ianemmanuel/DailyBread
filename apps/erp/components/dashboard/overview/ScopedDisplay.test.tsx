// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import type { SessionScopeContext } from "@repo/types/admin-app"
import { ScopeDisplay } from "./ScopedDisplay"
import { cleanup, render } from "@/test/dom"

afterEach(cleanup)

const market: SessionScopeContext = {
  isGlobal: false, countryIds: [], marketplaceAreaIds: ["area-uuid-1"], marketCountryId: "ke", tier: "MARKET",
  market: { id: "area-uuid-1", name: "Nairobi Metro" },
}

describe("ScopeDisplay, MARKET", () => {
  for (const variant of ["inline", "badge", "card"] as const) {
    it(`${variant}: names the market from the session, never its id`, () => {
      const host = render(<ScopeDisplay scope={market} variant={variant} />)
      expect(host.textContent).toContain("Nairobi Metro")
      expect(host.textContent).not.toContain("area-uuid-1")
    })
  }

  it("without the server's name (an older session) says 'Your market', not the id", () => {
    const host = render(<ScopeDisplay scope={{ ...market, market: undefined }} variant="inline" />)
    expect(host.textContent).toBe("Your market")
  })

  it("GLOBAL and COUNTRY are unchanged", () => {
    expect(render(<ScopeDisplay scope={{ ...market, isGlobal: true, tier: "GLOBAL", marketplaceAreaIds: [], market: undefined }} variant="inline" />).textContent).toBe("Global")
    cleanup()
    const host = render(<ScopeDisplay scope={{ ...market, tier: "COUNTRY", countryIds: ["ke"], marketplaceAreaIds: [], market: undefined }} variant="inline" />)
    expect(host.textContent).not.toContain("market")
  })
})
