import { CheckCircle2, CircleSlash, Clock } from "lucide-react"
import type { OutletGoLiveStatus, OutletGoLiveBlocker } from "@/types"
import type { OutletGeographyBlocker } from "@repo/types/admin-app"
import { OUTLET_GEOGRAPHY_LABELS } from "@/components/geography/check/check"

/*
 * Admin-facing render of the backend's getOutletGoLiveStatus. Factual, not
 * instructional (that's the merchant dashboard's job) — an admin looking at an
 * outlet wants to know at a glance why it isn't taking orders and whether
 * that's a merchant problem or a platform one.
 */

type OutletBlocker = Exclude<OutletGoLiveBlocker, OutletGeographyBlocker>

const BLOCKER_LABEL: Record<OutletBlocker, { text: string; owner: "merchant" | "platform" }> = {
  PENDING_DOCUMENTS          : { text: "A required CRITICAL document is not approved", owner: "merchant" },
  REVIEW_REJECTED            : { text: "Rejected in content review", owner: "merchant" },
  OUTLET_SUSPENDED           : { text: "Admin-suspended", owner: "platform" },
  OUTLET_SUSPENDED_COMPLIANCE: { text: "Auto-suspended — CRITICAL document expired", owner: "merchant" },
  OUTLET_BANNED              : { text: "Decommissioned", owner: "platform" },
  OUTLET_PENDING_ACTIVATION  : { text: "Pending activation by DailyBread", owner: "platform" },
  OUTLET_DEACTIVATED         : { text: "Merchant deactivated this outlet", owner: "merchant" },
  TEMPORARILY_CLOSED         : { text: "Merchant marked it temporarily closed", owner: "merchant" },
  MERCHANT_NOT_LIVE            : { text: "Merchant storefront not published", owner: "merchant" },
}

/** Geography's reasons (Go point policy, ordering at the outlet's point) are the platform's. */
function blockerLabel(b: OutletGoLiveBlocker): { text: string; owner: "merchant" | "platform" } {
  if (b in OUTLET_GEOGRAPHY_LABELS) {
    return { text: `Ordering: ${OUTLET_GEOGRAPHY_LABELS[b as OutletGeographyBlocker]}`, owner: "platform" }
  }
  return BLOCKER_LABEL[b as OutletBlocker]
}

export function OutletGoLiveStatus({ status }: { status: OutletGoLiveStatus }) {
  return (
    <div className="admin-card space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">Go-live status</h2>
        {status.isAcceptingOrders
          ? <span className="badge-success inline-flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Accepting orders</span>
          : status.isClearedToServe
            ? <span className="badge-warning">Cleared — merchant not live</span>
            : <span className="badge-danger inline-flex items-center gap-1"><CircleSlash className="h-3 w-3" /> Not live</span>}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-3">
        <Row label="Clearance" value={status.clearanceStatus === "CLEARED" ? "Cleared" : "Pending documents"} />
        <Row label="Marketplace area" value={status.geography.area?.publicName ?? "—"} />
        <Row label="Zone" value={status.geography.zone?.publicName ?? "—"} />
        <Row label="Ordering allowed" value={!status.geography.available ? "Unknown" : status.geography.capabilities.ordering ? "Yes" : "No"} />
        <Row label="Merchant published" value={status.merchantPublished ? "Yes" : "No"} />
      </dl>

      {status.blockers.length > 0 && (
        <ul className="space-y-1.5 border-t border-border pt-3">
          {status.blockers.map((b) => {
            const meta = blockerLabel(b)
            return (
              <li key={b} className="flex items-start gap-2 text-xs">
                {meta.owner === "platform"
                  ? <Clock className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
                  : <CircleSlash className="mt-0.5 h-3 w-3 shrink-0 text-warning" />}
                <span className="text-foreground">{meta.text}</span>
                <span className="ml-auto shrink-0 text-muted-foreground">{meta.owner}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium text-foreground">{value}</dd>
    </div>
  )
}
