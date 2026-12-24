import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import type { MerchantSetupStatus } from "@repo/types/merchant-app"
import { SetupOverview } from "./SetupOverview"

/* A payout account is what being paid needs, never what selling needs. */
const text = (over: Partial<MerchantSetupStatus>) => renderToStaticMarkup(<SetupOverview status={{
  hasVerifiedPayoutAccount: false, payoutAccountState: "NONE", hasProfile: true, isProfileReviewClear: true,
  hasActiveOutlet: true, operational: true, outstanding: ["VERIFIED_PAYOUT_ACCOUNT"], ...over,
}} />).replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "|")

describe("SetupOverview", () => {
  it("counts everything selling needs as complete without a payout account", () => {
    const out = text({})
    expect(out).toContain("2 of 2 things selling needs are complete")
    expect(out).toContain("|Selling|")
  })

  it("lists the payout account under being paid", () => {
    const [selling, paid] = text({}).split("To get paid")
    expect(selling).not.toMatch(/payout/i)
    expect(paid).toContain("Add a payout account")
    expect(paid).toContain("You can sell while we check it")
  })

  it("points at the locations, not the payout account, when none may trade", () => {
    expect(text({ operational: false })).toContain("none of your locations can take orders yet")
  })

  it("does not call a verified payout account progress towards selling", () => {
    const out = text({ hasVerifiedPayoutAccount: true, payoutAccountState: "VERIFIED", hasProfile: false, hasActiveOutlet: false, operational: false, outstanding: ["PROFILE", "OUTLET"] })
    expect(out).toContain("0 of 2 things selling needs are complete")
  })
})
