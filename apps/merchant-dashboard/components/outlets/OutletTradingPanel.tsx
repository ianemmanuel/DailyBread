import Link from "next/link"
import { CheckCircle2, CircleAlert, Clock, ArrowRight } from "lucide-react"
import type { MerchantOutletDetail, OutletPlace } from "@repo/types/merchant-app"
import { openingLine, tradingLabel, tradingNotes } from "@/lib/outlets/trading"
import { OutletAvailabilityControls } from "./OutletAvailabilityControls"

/*
 * Whether this outlet can take orders, straight from the backend, and what (if
 * anything) stands in the way. Two different things, told apart: "not trading"
 * has reasons to settle; "closed" is only the clock or the merchant's own choice.
 */
export function OutletTradingPanel({ outlet, canControl }: { outlet: MerchantOutletDetail; canControl: boolean }) {
  const { availability } = outlet
  const label = tradingLabel(availability)

  if (availability.operational) {
    return (
      <div className={availability.acceptingOrders
        ? "rounded-2xl border border-[var(--success)]/30 bg-[var(--success-bg)] px-5 py-4"
        : "rounded-2xl border border-[var(--border)] bg-[var(--card)] px-5 py-4"}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            {availability.acceptingOrders
              ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[var(--success)]" />
              : <Clock className="mt-0.5 size-5 shrink-0 text-[var(--muted-foreground)]" />}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--foreground)]">
                {label === "Open" ? "Taking orders" : "Closed to orders right now"}
              </p>
              <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">{openingLine(availability)}</p>
              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">{describePlace(outlet.place)}</p>
            </div>
          </div>
          {canControl && <OutletAvailabilityControls outletId={outlet.id} availability={availability} />}
        </div>
      </div>
    )
  }

  const notes = tradingNotes(outlet)
  const waiting = outlet.status === "PENDING_ACTIVATION"
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
      <div className="flex items-center gap-2">
        <CircleAlert className="size-4 shrink-0 text-[var(--warning)]" />
        <p className="text-sm font-semibold text-[var(--foreground)]">
          {waiting ? "Getting ready to trade" : "Not taking orders"}
        </p>
      </div>
      {waiting && (
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          {notes.length === 0
            ? "Everything is in place. It starts trading as soon as it is activated."
            : "This is what's left before the outlet can start."}
        </p>
      )}

      {notes.length > 0 && (
        <ul className="mt-4 space-y-3">
          {notes.map((note) => (
            <li key={note.code} className="flex items-start gap-3">
              {note.platform
                ? <Clock className="mt-0.5 size-4 shrink-0 text-[var(--muted-foreground)]" />
                : <CircleAlert className="mt-0.5 size-4 shrink-0 text-[var(--warning)]" />}
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--foreground)]">{note.title}</p>
                <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
                  {note.code === "REVIEW_REJECTED" && outlet.rejectionReason ? `“${outlet.rejectionReason}” ` : ""}
                  {note.detail}
                </p>
                {note.action && (
                  <Link
                    href={note.action.href}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline"
                  >
                    {note.action.label}
                    <ArrowRight className="size-3" />
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** What the platform offers at the outlet's location, from the server's flags. */
function describePlace(place: OutletPlace): string {
  const c = place.capabilities
  const parts = [
    c.platformDelivery && "we deliver",
    c.merchantDelivery && "you deliver",
    c.pickup           && "pickup",
    c.mealPlans        && "meal plans",
  ].filter(Boolean)
  return [place.zone?.publicName ?? place.area?.publicName, parts.join(", ")].filter(Boolean).join(" · ")
}
