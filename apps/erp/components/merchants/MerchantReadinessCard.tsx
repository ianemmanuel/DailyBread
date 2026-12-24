import { CheckCircle2, CircleSlash } from "lucide-react"
import type { MerchantSetupStatus } from "@repo/types/admin-app"

/*
 * How far a merchant's setup is, and whether it sells: the server's answer (in
 * the account detail). There is no publish step: it sells as soon as one of its
 * outlets may trade, and why one may not is on that outlet's page. The payout
 * account is what it needs to be paid, not to sell.
 */
export function MerchantReadinessCard({ status }: { status: MerchantSetupStatus }) {
  const requirements: { label: string; met: boolean }[] = [
    { label: "Public profile, clear in review", met: status.hasProfile && status.isProfileReviewClear },
    { label: "Active outlet", met: status.hasActiveOutlet },
    { label: "Verified payout account (to be paid)", met: status.hasVerifiedPayoutAccount },
  ]

  return (
    <div className="admin-card space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">Selling</h2>
        {status.operational
          ? <span className="badge-success inline-flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Selling</span>
          : <span className="badge-warning inline-flex items-center gap-1"><CircleSlash className="h-3 w-3" /> No outlet can trade yet</span>}
      </div>

      <ul className="space-y-1.5 text-xs">
        {requirements.map((r) => (
          <li key={r.label} className="flex items-center gap-2">
            {r.met
              ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
              : <CircleSlash className="h-3.5 w-3.5 shrink-0 text-warning" />}
            <span className={r.met ? "text-foreground" : "text-muted-foreground"}>{r.label}</span>
            <span className="ml-auto shrink-0 text-muted-foreground">{r.met ? "Met" : "Outstanding"}</span>
          </li>
        ))}
      </ul>

    </div>
  )
}
