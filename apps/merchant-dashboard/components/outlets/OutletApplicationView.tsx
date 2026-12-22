import Link from "next/link"
import { ChevronLeft, CircleAlert, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ApplicationStatusBadge } from "@/components/onboarding/StatusBadge"
import { ApplicationTimeline } from "@/components/applications/ApplicationTimeline"
import { RevisionNotice } from "@/components/applications/RevisionNotice"
import { formatPrice, type MenuCurrency } from "@/lib/menu/money"
import type { OutletApplicationDetail } from "@repo/types/merchant-app"
import { OutletApplicationActions, OutletApplicationDocuments } from "./OutletApplicationActions"

const NOTICE: Partial<Record<OutletApplicationDetail["status"], string>> = {
  SUBMITTED   : "This application is in the queue for review. We'll email you when there's an update.",
  UNDER_REVIEW: "A member of our team is reviewing this application. We'll email you when there's an update.",
  APPROVED    : "Approved. We activate the outlet once it meets every requirement; until then you can keep setting it up.",
  REJECTED    : "This outlet wasn't approved. The reason is in the history below. You can apply again with a new application.",
  WITHDRAWN   : "You withdrew this application. You can start a new one at any time.",
}

export function OutletApplicationView({ application: a, currency }: { application: OutletApplicationDetail; currency: MenuCurrency }) {
  const money = (minor: number | null) => (minor === null ? null : formatPrice(minor, currency))
  const details: [string, string | null][] = [
    ["How it operates", a.operatingFormat?.name ?? null],
    ["City", a.city?.name ?? null],
    ["Address", [a.addressLine1, a.addressLine2, a.neighborhood, a.postalCode].filter(Boolean).join(", ") || null],
    ["Map location", a.latitude !== null && a.longitude !== null ? `${a.latitude.toFixed(5)}, ${a.longitude.toFixed(5)}` : null],
    ["Phone", a.phone],
    ["Email", a.email],
    ["Description", a.bio],
    ["Delivery radius", a.deliveryRadius === null ? null : `${a.deliveryRadius} km`],
    ["Delivery fee", money(a.deliveryFeeMinor)],
    ["Minimum order", money(a.minimumOrderMinor)],
  ]
  const notice = NOTICE[a.status]

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="space-y-3 border-b border-border/50 pb-5">
        <Link href="/outlets/applications" className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground">
          <ChevronLeft className="size-4" />Outlet applications
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display min-w-0 truncate text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{a.name ?? "Unnamed outlet"}</h1>
          <ApplicationStatusBadge status={a.status} />
        </div>
        {a.kind === "REASSESSMENT" && <p className="text-sm text-muted-foreground">Application to reopen a closed outlet.</p>}
      </div>

      {a.status === "NEEDS_REVISION" && <RevisionNotice timeline={a.timeline} />}
      {notice && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary-subtle p-4 text-sm text-primary-subtle-fg">
          <p className="min-w-0 flex-1">{notice}</p>
          {a.status === "APPROVED" && a.outletId && (
            <Button asChild size="sm" variant="outline"><Link href={`/outlets/${a.outletId}`}>View outlet</Link></Button>
          )}
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle className="text-base">Details</CardTitle>
          {a.canEdit && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/outlets/applications/${a.id}/edit`}><Pencil className="size-3.5" />Edit details</Link>
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {details.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 break-words text-sm text-foreground">{value || "Not given"}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Documents</CardTitle>
          <CardDescription>
            {a.canEdit ? "Files are saved as soon as they upload." : "What you sent with this application."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!a.cityId
            ? <p className="text-sm text-muted-foreground">Choose the outlet&apos;s city first: it decides which documents you need.</p>
            : a.requirements.length === 0
              ? <p className="text-sm text-muted-foreground">No documents are needed for this outlet.</p>
              : <OutletApplicationDocuments id={a.id} requirements={a.requirements} canEdit={a.canEdit} />}
        </CardContent>
      </Card>

      {a.canEdit && !a.canSubmit && (
        <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-bg p-4 text-sm">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
          <div>
            <p className="font-medium text-foreground">Before you can submit</p>
            <ul className="mt-1 list-disc pl-4 text-muted-foreground">
              {a.missingFields.map((f) => <li key={f.field}>{f.message}</li>)}
              {a.missingRequired.map((d) => <li key={d.documentTypeId}>{d.name}: upload a valid document</li>)}
            </ul>
          </div>
        </div>
      )}

      <OutletApplicationActions id={a.id} canEdit={a.canEdit} canSubmit={a.canSubmit} canWithdraw={a.canWithdraw} resubmitting={a.status === "NEEDS_REVISION"} />

      {a.timeline.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">History</CardTitle></CardHeader>
          <CardContent><ApplicationTimeline timeline={a.timeline} /></CardContent>
        </Card>
      )}
    </div>
  )
}
