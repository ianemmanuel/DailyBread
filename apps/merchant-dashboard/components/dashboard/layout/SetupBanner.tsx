import Link from "next/link"
import { Rocket } from "lucide-react"
import type { MerchantSetupItem, MerchantSetupStatus } from "@repo/types/merchant-app"

/*
 * Shown across the dashboard while no location can take orders, or while a
 * merchant sells but cannot be paid.
 *
 * The Uber Eats / DoorDash pattern: a merchant can work on their menu straight
 * away, but a persistent, specific reminder of what's still outstanding sits
 * above it, so "why can't customers see me?" is always answered on screen
 * rather than in a support ticket. There is nothing to publish: a merchant
 * sells as soon as one of its locations may trade.
 *
 * It reads the server's answer and never works one out; a signpost, not a gate.
 */

/* What selling waits for. A payout account is what a merchant needs to be paid,
 * so it is never given as the reason customers can't order; /setup lists it, and
 * where a location does need one first, that location's page says so. */
const ITEM: Record<Exclude<MerchantSetupItem, "VERIFIED_PAYOUT_ACCOUNT">, string> = {
  PROFILE             : "your business profile",
  PROFILE_UNDER_REVIEW: "your profile to pass review",
  OUTLET              : "at least one active location",
}

export interface SetupBannerCopy { title: string; message: string; href: string; action: string }

export function setupBannerCopy(status: MerchantSetupStatus, canManageFinance: boolean): SetupBannerCopy | null {
  if (status.operational) {
    if (status.hasVerifiedPayoutAccount || !canManageFinance) return null
    return {
      title  : "We can't pay you yet",
      message: status.payoutAccountState === "PENDING" || status.payoutAccountState === "REQUIRES_REVIEW"
        ? "Your payout account is still being verified."
        : "Add a payout account and get it verified, so your earnings have somewhere to go.",
      href  : "/settings/payouts",
      action: "Payouts",
    }
  }
  const outstanding = status.outstanding.flatMap((i) => (i === "VERIFIED_PAYOUT_ACCOUNT" ? [] : [ITEM[i] ?? i]))
  return outstanding.length > 0
    ? {
        title  : "Customers can't order from you yet",
        message: `You still need ${formatList(outstanding)}. You can keep building your menu in the meantime.`,
        href   : "/setup",
        action : "Finish setup",
      }
    : {
        title  : "None of your locations can take orders right now",
        message: "Each location's page says what is holding it back.",
        href   : "/outlets",
        action : "Your locations",
      }
}

export function SetupBanner({ status, canManageFinance }: { status: MerchantSetupStatus; canManageFinance: boolean }) {
  const copy = setupBannerCopy(status, canManageFinance)
  if (!copy) return null

  return (
    <div className="mb-6 flex flex-col gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <Rocket className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
        <div className="text-sm">
          <p className="font-medium">{copy.title}</p>
          <p className="text-muted-foreground">{copy.message}</p>
        </div>
      </div>
      <Link
        href={copy.href}
        className="shrink-0 rounded-md bg-amber-600 px-3 py-1.5 text-center text-sm font-medium text-white hover:bg-amber-700"
      >
        {copy.action}
      </Link>
    </div>
  )
}

/** "a, b and c" — plain prose, not a bullet list. */
function formatList(items: string[]): string {
  if (items.length === 1) return items[0]!
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`
}
