import { CheckCircle2, CircleSlash } from "lucide-react"
import type { AdminOutletDetail, OperatingDay } from "@repo/types/admin-app"
import { openingNote, outletCodeLabel, tradingBadge } from "@/lib/merchants/outletCodes"

/*
 * Whether the outlet trades, why not, and its hours: the server's answers
 * (Merchant Management), shown as they came. "Not trading" is a reason to act
 * on; "closed now" is only the clock or the merchant's own choice.
 */
export function OutletTradingCard({ outlet }: { outlet: Pick<AdminOutletDetail, "trading" | "operatingHours"> }) {
  const { trading, operatingHours } = outlet
  const { label, badge } = tradingBadge(trading)
  return (
    <div className="admin-card space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">Trading</h2>
        <span className={badge}>{label}</span>
      </div>

      {trading.reasons.length > 0 && (
        <ul className="space-y-1.5">
          {trading.reasons.map((r) => (
            <li key={r} className="flex items-start gap-2 text-xs">
              <CircleSlash className="mt-0.5 h-3 w-3 shrink-0 text-warning" />
              <span className="text-foreground">{outletCodeLabel(r)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">{openingNote(trading)}</p>

      <div className="border-t border-border pt-3">
        <p className="text-xs font-medium text-foreground">
          Opening hours{" "}
          <span className="font-normal text-muted-foreground">
            {operatingHours.inherits ? "· the merchant's default week" : "· its own week"}
            {operatingHours.timezone && ` · ${operatingHours.timezone}`}
          </span>
        </p>
        {operatingHours.hours.length === 0
          ? <p className="mt-1 text-xs text-muted-foreground">None set, so customers see it closed.</p>
          : (
            <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
              {operatingHours.hours.map((d) => (
                <div key={d.dayOfWeek} className="flex justify-between gap-2">
                  <dt className="capitalize text-muted-foreground">{d.dayOfWeek.slice(0, 3).toLowerCase()}</dt>
                  <dd className="font-medium text-foreground">{dayText(d)}</dd>
                </div>
              ))}
            </dl>
          )}
      </div>
    </div>
  )
}

const dayText = (d: OperatingDay) => (d.isClosed ? "Closed" : `${d.openTime}–${d.closeTime}`)

const SEVERITY = {
  BLOCKER: { label: "Must be settled",       tone: "text-warning" },
  REVIEW : { label: "An admin decides",      tone: "text-muted-foreground" },
  INFO   : { label: "Worth knowing",         tone: "text-muted-foreground" },
} as const

/** What stands between a waiting outlet and activation. */
export function OutletReadinessCard({ readiness }: { readiness: AdminOutletDetail["readiness"] }) {
  const items = (["BLOCKER", "REVIEW", "INFO"] as const).flatMap((s) => readiness.items.filter((i) => i.severity === s))
  return (
    <div className="admin-card space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">Activation</h2>
        {readiness.automatic
          ? <span className="badge-success inline-flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Activates by itself</span>
          : readiness.ready
            ? <span className="badge-warning">Ready for an admin to activate</span>
            : <span className="badge-warning inline-flex items-center gap-1"><CircleSlash className="h-3 w-3" /> Not ready</span>}
      </div>

      {items.length === 0
        ? <p className="text-xs text-muted-foreground">Nothing outstanding.</p>
        : (
          <ul className="space-y-1.5">
            {items.map((i) => (
              <li key={i.code} className="flex items-start gap-2 text-xs">
                <CircleSlash className={`mt-0.5 h-3 w-3 shrink-0 ${SEVERITY[i.severity].tone}`} />
                <span className="text-foreground">{outletCodeLabel(i.code)}</span>
                <span className="ml-auto shrink-0 text-muted-foreground">{SEVERITY[i.severity].label}</span>
              </li>
            ))}
          </ul>
        )}

      {readiness.documents.length > 0 && (
        <ul className="space-y-1 border-t border-border pt-3 text-xs">
          {readiness.documents.map((d) => (
            <li key={d.documentTypeId} className="flex justify-between gap-2">
              <span className="text-foreground">{d.name}</span>
              <span className="text-muted-foreground">{d.status.replaceAll("_", " ").toLowerCase()}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
