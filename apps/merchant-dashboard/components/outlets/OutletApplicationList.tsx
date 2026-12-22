import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { ApplicationStatusBadge } from "@/components/onboarding/StatusBadge"
import { formatDay } from "@/lib/applications"
import type { OutletApplicationSummary } from "@repo/types/merchant-app"

export function OutletApplicationList({ applications }: { applications: OutletApplicationSummary[] }) {
  return (
    <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
      {applications.map((a) => (
        <li key={a.id}>
          <Link href={`/outlets/applications/${a.id}`} className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-muted/40">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{a.name ?? "Unnamed outlet"}</p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {[a.kind === "REASSESSMENT" ? "Reopening" : null, a.operatingFormatName, a.cityName,
                  a.submittedAt ? `Submitted ${formatDay(a.submittedAt)}` : `Started ${formatDay(a.createdAt)}`].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ApplicationStatusBadge status={a.status} />
              <ChevronRight className="size-4 text-muted-foreground" />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
