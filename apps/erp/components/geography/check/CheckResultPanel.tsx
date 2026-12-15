import Link from "next/link"
import { Check, X } from "lucide-react"
import { GEOGRAPHY_CAPABILITIES, type GeographyCheckResult, type GeographyDecision } from "@repo/types/admin-app"
import { AreaStateBadge } from "@/components/geography/markets/AreaStateBadge"
import { CATEGORY_LABELS, describeEffects } from "@/components/geography/restrictions/restrictions"
import { CAPABILITY_LABELS, REASON_LABELS, formatUtc, isEmptyResult } from "./check"

/*
 * The server's answer, shown as-is. Sections the admin may not read are
 * absent from the response, so they are absent here too (`zone` needs
 * settings:zones:read, `restrictions` settings:restrictions:read).
 */
export function CheckResultPanel({ result }: { result: GeographyCheckResult }) {
  const { outcome } = result
  return (
    <div className="flex flex-col gap-4 rounded-lg border p-4 text-sm">
      <p className="text-xs text-muted-foreground">Restrictions judged at {formatUtc(result.at)}</p>

      {isEmptyResult(result) ? (
        <p className="rounded-md bg-muted/40 px-3 py-2">
          No marketplace area you can see covers this point. Nothing is allowed here.
        </p>
      ) : (
        <section className="flex flex-col gap-1">
          <h2 className="font-medium">Placement</h2>
          {result.country && (
            <p>
              {result.country.name} ({result.country.code}) · {result.country.status === "ACTIVE" ? "Active" : "Inactive"}
              {!result.country.readyForMerchantOnboarding && " · not ready for merchant onboarding"}
              {!result.country.readyForCustomerOperations && " · not ready for customers"}
            </p>
          )}
          {result.area && (
            <p className="flex flex-wrap items-center gap-2">
              <Link className="text-primary underline-offset-2 hover:underline" href={`/geography/markets/${encodeURIComponent(result.area.id)}`}>
                {result.area.name}
              </Link>
              <AreaStateBadge state={result.area.state} />
              <span className="text-muted-foreground">{result.area.timezone}</span>
            </p>
          )}
          {"zone" in result && (
            result.zone ? (
              <p>Zone <span className="font-medium">{result.zone.name}</span> · {result.zone.state.toLowerCase()}</p>
            ) : (
              <p className="text-muted-foreground">No operational zone</p>
            )
          )}
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Outcome</h2>
        <DecisionRow label="Outlet registration" decision={outcome.registration} />
        {outcome.destinationEligibility
          ? <DecisionRow label="As a delivery destination" decision={outcome.destinationEligibility} />
          : <p className="text-muted-foreground">As a delivery destination: not in any area</p>}
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1">
          {GEOGRAPHY_CAPABILITIES.map((c) => (
            <li key={c} className="flex items-center gap-2">
              <Mark ok={outcome.capabilities[c].effective} />{CAPABILITY_LABELS[c]}
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          Geographic eligibility only: it says nothing about which outlets are open or can fulfil an order.
        </p>
      </section>

      {result.restrictions !== undefined && (
        <section className="flex flex-col gap-2">
          <h2 className="font-medium">Restrictions applying here</h2>
          {result.restrictions.length === 0 ? (
            <p className="text-muted-foreground">None</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {result.restrictions.map((r) => (
                <li key={r.id} className="rounded-md border px-3 py-2">
                  <Link className="font-medium text-primary underline-offset-2 hover:underline" href={`/geography/restrictions/${encodeURIComponent(r.id)}`}>
                    {CATEGORY_LABELS[r.category]}
                  </Link>
                  <span className="text-muted-foreground"> · {describeEffects(r.effects)}</span>
                  <p className="text-xs text-muted-foreground">
                    From {formatUtc(r.startsAt)}{r.endsAt ? ` until ${formatUtc(r.endsAt)}` : ", until lifted"}
                  </p>
                  <p className="text-xs">{r.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}

function DecisionRow({ label, decision }: { label: string; decision: GeographyDecision }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="flex items-center gap-2"><Mark ok={decision.allowed} />{label}: {decision.allowed ? "allowed" : "not allowed"}</p>
      {decision.reasons.length > 0 && (
        <ul className="ml-6 list-disc text-muted-foreground">
          {decision.reasons.map((r) => <li key={r}>{REASON_LABELS[r]}</li>)}
        </ul>
      )}
    </div>
  )
}

function Mark({ ok }: { ok: boolean }) {
  return ok
    ? <Check className="h-4 w-4 text-emerald-600" aria-label="yes" />
    : <X className="h-4 w-4 text-muted-foreground" aria-label="no" />
}
