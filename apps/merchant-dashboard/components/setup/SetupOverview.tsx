import Link from "next/link"
import { ArrowRight, CheckCircle2, Circle, Clock } from "lucide-react"
import type { MerchantSetupStatus } from "@repo/types/merchant-app"
import { payoutRequirement, readinessRequirements, readinessProgress, type ReadinessRequirement } from "@/lib/readiness"
import { cn } from "@/lib/utils"

/*
 * The /setup overview — server-rendered off the setup status the session
 * carries. It only communicates state → progress → what selling needs → what
 * being paid needs, and where to go to complete each; every `met` flag comes
 * straight off the backend. The payout account is outside the progress: without
 * one a merchant can sell and cannot be paid.
 * Nothing here is published: a location takes orders once it is active and open.
 */

function StateBadge({ status }: { status: MerchantSetupStatus }) {
  return status.operational
    ? <span className="rounded-full bg-success-bg px-2.5 py-1 text-xs font-medium text-success">Selling</span>
    : <span className="rounded-full bg-warning-bg px-2.5 py-1 text-xs font-medium text-warning">Setup in progress</span>
}

function RequirementIcon({ req }: { req: ReadinessRequirement }) {
  if (req.met) return <CheckCircle2 className="size-5 shrink-0 text-success" />
  if (req.key === "profile" && req.todoLabel.includes("under review")) {
    return <Clock className="size-5 shrink-0 text-warning" />
  }
  return <Circle className="size-5 shrink-0 text-muted-foreground" />
}

function RequirementCard({ req }: { req: ReadinessRequirement }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4 sm:p-5",
        req.met ? "border-success/30" : "border-border",
      )}
    >
      <RequirementIcon req={req} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">{req.title}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {req.met ? req.doneLabel : req.todoLabel}
        </p>
        <p className="mt-1 text-xs text-muted-foreground/80">{req.description}</p>
      </div>
      <Link
        href={req.href}
        className={cn(
          "inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
          req.met
            ? "border border-border text-foreground hover:bg-muted"
            : "bg-primary text-primary-foreground hover:opacity-90",
        )}
      >
        {req.met ? "Manage" : "Set up"}
        <ArrowRight className="size-3.5" />
      </Link>
    </div>
  )
}

export function SetupOverview({ status }: { status: MerchantSetupStatus }) {
  const requirements = readinessRequirements(status)
  const { done, total } = readinessProgress(status)
  const pct = Math.round((done / total) * 100)

  return (
    <div className="space-y-6">
      {/* Progress */}
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Your setup</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {done} of {total} things selling needs are complete. They can be done in any order.
            </p>
          </div>
          <StateBadge status={status} />
        </div>

        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>

        <p className="mt-4 text-sm text-muted-foreground">
          {status.operational
            ? "At least one of your locations can take orders whenever it is open."
            : done === total
              ? <>Everything selling needs is done here, but none of your locations can take orders yet. <Link href="/outlets" className="font-medium text-primary hover:underline">See what each one needs</Link>.</>
              : "There is nothing to publish: a location starts taking orders once it is active and open."}
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">To start selling</h2>
        {requirements.map((req) => <RequirementCard key={req.key} req={req} />)}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">To get paid</h2>
        <RequirementCard req={payoutRequirement(status)} />
      </section>
    </div>
  )
}
