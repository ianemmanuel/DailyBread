import { CheckCircle2, CircleSlash } from "lucide-react"
import type { OutletMealPlans } from "@repo/types/admin-app"
import { outletCodeLabel } from "@/lib/merchants/outletCodes"

/*
 * Whether this outlet can offer meal plans yet: the server's answer. Meal-plan
 * ordering itself isn't built; this shows where an outlet stands before that
 * flow exists. The inspection half is actionable from the panel just below.
 */

const POLICY_LABEL: Record<string, string> = {
  NONE          : "Not required in this country",
  MEAL_PLAN_ONLY: "Required for meal plans",
  ALL           : "Required for all operations",
}

export function OutletMealPlanReadiness({ readiness, allowedHere }: { readiness: OutletMealPlans; allowedHere: boolean }) {
  return (
    <div className="admin-card space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">Meal-plan eligibility</h2>
        {readiness.eligible
          ? <span className="badge-success inline-flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Eligible</span>
          : <span className="badge-warning inline-flex items-center gap-1"><CircleSlash className="h-3 w-3" /> Not eligible</span>}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-3">
        <Row label="Inspection policy" value={POLICY_LABEL[readiness.inspectionPolicy] ?? readiness.inspectionPolicy} />
        <Row label="Geography allows meal plans" value={allowedHere ? "Yes" : "No"} />
        <Row
          label="Inspection"
          value={readiness.inspectionRequired
            ? (readiness.inspectionStatus ? readiness.inspectionStatus.replace("_", " ").toLowerCase() : "none")
            : "not required"}
        />
      </dl>

      {readiness.blockers.length > 0 && (
        <ul className="space-y-1.5 border-t border-border pt-3">
          {readiness.blockers.map((b) => (
            <li key={b} className="flex items-start gap-2 text-xs">
              <CircleSlash className="mt-0.5 h-3 w-3 shrink-0 text-warning" />
              <span className="text-foreground">{outletCodeLabel(b)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium capitalize text-foreground">{value}</dd>
    </div>
  )
}
