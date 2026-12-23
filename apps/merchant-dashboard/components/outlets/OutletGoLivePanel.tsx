import Link from "next/link"
import { CheckCircle2, CircleAlert, Clock, ArrowRight } from "lucide-react"
import type { OutletGoLiveStatus, OutletGoLiveBlocker } from "@/types/outlet"

/*
 * The outlet's live status, rendered straight off the backend's
 * getOutletGoLiveStatus — the frontend never re-derives it. Tells the merchant
 * exactly what (if anything) is standing between this outlet and taking
 * orders, and who owns each item.
 */

interface BlockerCopy {
  title : string
  detail: string
  /** A link the merchant can follow to fix it themselves, if any. */
  action?: { label: string; href: string }
  /** true → this is on us, not the merchant; shown as "in progress" not "action needed". */
  platform?: boolean
}

const BLOCKER_COPY: Record<OutletGoLiveBlocker, BlockerCopy> = {
  PENDING_DOCUMENTS: {
    title : "A required document is being reviewed",
    detail: "This outlet needs an approved document before it can take orders. Upload it under Documents further down this page, or with your business documents, if you haven't already.",
    action: { label: "Business documents", href: "/settings/documents" },
  },
  REVIEW_REJECTED: {
    title : "This outlet was rejected in review",
    detail: "Edit the details below to address the feedback, then save — it goes back into the queue automatically.",
  },
  OUTLET_SUSPENDED: {
    title : "Suspended by our team",
    detail: "This outlet is temporarily suspended. Check your email for the reason, or contact support.",
  },
  OUTLET_SUSPENDED_COMPLIANCE: {
    title : "Suspended: a required document is not in order",
    detail: "Put it right under Documents further down this page, or with your business documents. The outlet returns by itself once the document is approved.",
    action: { label: "Business documents", href: "/settings/documents" },
  },
  OUTLET_BANNED: {
    title : "This outlet is closed",
    detail: "It can only trade again after a new application is approved.",
  },
  OUTLET_PENDING_ACTIVATION: {
    title : "Waiting for activation",
    detail: "DailyBread activates a new outlet once it is ready to trade. You can keep setting it up meanwhile.",
  },
  OUTLET_DEACTIVATED: {
    title : "You've deactivated this outlet",
    detail: "Reactivate it from the actions above to start taking orders here again.",
  },
  TEMPORARILY_CLOSED: {
    title : "You've marked this outlet temporarily closed",
    detail: "Reopen it from the actions above when you're ready to take orders again.",
  },
  MERCHANT_NOT_LIVE: {
    title : "Your storefront isn't published yet",
    detail: "Finish setting up your public profile and publish it — that turns on every outlet at once.",
    action: { label: "Go to Public profile", href: "/settings/profile" },
  },
  /*
   * Geography's reasons (Go backend, geography slice 9) for ordering not being
   * available at the outlet's location. All on our side. Generic on purpose:
   * never a restriction's reason or how an area is configured (decision 16).
   */
  OUTSIDE_MARKETPLACE_AREA: {
    title : "This location is outside the areas we currently serve",
    detail: "Ordering isn't available at this outlet's location. Contact support if you think this is wrong.",
    platform: true,
  },
  OTHER_MARKETPLACE_AREA: {
    title : "This location is outside the areas we currently serve",
    detail: "Ordering isn't available at this outlet's location. Contact support if you think this is wrong.",
    platform: true,
  },
  COUNTRY_NOT_OPEN: {
    title : "Ordering isn't open in your country yet",
    detail: "Your outlet is registered. We'll let you know when customers can order.",
    platform: true,
  },
  ARRANGEMENT_NOT_AVAILABLE: {
    title : "Ordering isn't open in this area yet",
    detail: "Your outlet is registered, but ordering isn't open here yet. We'll let you know when it is.",
    platform: true,
  },
  LOCATION_RESTRICTED: {
    title : "Ordering isn't available at this location right now",
    detail: "This is on our side — nothing for you to do. Contact support if it continues.",
    platform: true,
  },
  DESTINATION_NOT_OPEN: {
    title : "Ordering isn't available at this location right now",
    detail: "This is on our side — nothing for you to do.",
    platform: true,
  },
  REGISTRATION_CLOSED: {
    title : "Ordering isn't available at this location right now",
    detail: "This is on our side — nothing for you to do.",
    platform: true,
  },
  EXTERNAL_DELIVERY_DISABLED: {
    title : "Ordering isn't available at this location right now",
    detail: "This is on our side — nothing for you to do.",
    platform: true,
  },
  GEOGRAPHY_UNAVAILABLE: {
    title : "We couldn't check this outlet's location just now",
    detail: "Refresh in a moment. Until it can be checked, the outlet isn't shown as live.",
    platform: true,
  },
}

export function OutletGoLivePanel({ status }: { status: OutletGoLiveStatus }) {
  if (status.isAcceptingOrders) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-[var(--success)]/30 bg-[var(--success-bg)] px-5 py-4">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[var(--success)]" />
        <div>
          <p className="text-sm font-semibold text-[var(--foreground)]">This outlet is accepting orders</p>
          <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
            Live in {status.geography.zone?.publicName ?? status.geography.area?.publicName ?? "your area"}
            {describeCapabilities(status.geography.capabilities)}.
          </p>
        </div>
      </div>
    )
  }

  const items = status.blockers.map((b) => ({ key: b, ...BLOCKER_COPY[b] }))

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
      <div className="flex items-center gap-2">
        <CircleAlert className="size-4 shrink-0 text-[var(--warning)]" />
        <p className="text-sm font-semibold text-[var(--foreground)]">Not taking orders yet</p>
      </div>
      <p className="mt-1 text-sm text-[var(--muted-foreground)]">
        {items.length === 1 ? "One thing" : `${items.length} things`} to sort out before this outlet goes live.
      </p>

      <ul className="mt-4 space-y-3">
        {items.map((item) => (
          <li key={item.key} className="flex items-start gap-3">
            {item.platform
              ? <Clock className="mt-0.5 size-4 shrink-0 text-[var(--muted-foreground)]" />
              : <CircleAlert className="mt-0.5 size-4 shrink-0 text-[var(--warning)]" />}
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--foreground)]">{item.title}</p>
              <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">{item.detail}</p>
              {item.action && (
                <Link
                  href={item.action.href}
                  className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline"
                >
                  {item.action.label}
                  <ArrowRight className="size-3" />
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** What Geography permits at the outlet's location, from the capability flags
 *  the server sends (Go point policy) — never re-derived here. */
function describeCapabilities(caps: OutletGoLiveStatus["geography"]["capabilities"]): string {
  const parts = [
    caps.ordering         && "on-demand orders",
    caps.platformDelivery && "we deliver",
    caps.merchantDelivery && "you deliver",
    caps.pickup           && "pickup",
    caps.mealPlans        && "meal plans",
  ].filter(Boolean)
  return parts.length > 0 ? ` · ${parts.join(", ")}` : ""
}
