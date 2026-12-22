import Link from "next/link"
import { Clock, Mail, Search, Undo2, XCircle } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ApplicationStatusBadge } from "@/components/onboarding/StatusBadge"
import { ApplicationTimeline } from "@/components/applications/ApplicationTimeline"
import type { MerchantApplicationDetail } from "@repo/types/merchant-app"
import { WithdrawApplicationButton } from "./WithdrawApplicationButton"

const COPY: Record<string, { icon: typeof Clock; title: string; body: string }> = {
  SUBMITTED: {
    icon: Clock,
    title: "Your application has been submitted",
    body: "It's in the queue for review. We'll email you when there's an update.",
  },
  UNDER_REVIEW: {
    icon: Search,
    title: "Your application is being reviewed",
    body: "A member of our team is reviewing your application now. We'll email you as soon as there's an update.",
  },
  REJECTED: {
    icon: XCircle,
    title: "Your application wasn't approved",
    body: "The reason is below. You can start a new application, or contact support if you think we got this wrong.",
  },
  WITHDRAWN: {
    icon: Undo2,
    title: "You withdrew your application",
    body: "Nothing more will happen with it. You can start a new application whenever you're ready.",
  },
}

export function ApplicationStatusCard({ application }: { application: MerchantApplicationDetail }) {
  const copy = COPY[application.status] ?? COPY.SUBMITTED!
  const Icon = copy.icon
  const isRejected = application.status === "REJECTED"

  return (
    <Card className="w-full">
      <CardContent className="flex flex-col items-center gap-3 pt-6 text-center">
        <div className={isRejected
          ? "flex size-14 items-center justify-center rounded-full bg-destructive-bg"
          : "flex size-14 items-center justify-center rounded-full bg-primary-subtle"}>
          <Icon className={isRejected ? "size-7 text-destructive" : "size-7 text-primary-subtle-fg"} />
        </div>
        <ApplicationStatusBadge status={application.status} />
        <h1 className="font-display text-xl font-semibold text-foreground">{copy.title}</h1>
        <p className="max-w-sm text-sm text-muted-foreground">{copy.body}</p>

        {application.timeline.length > 0 && (
          <div className="mt-2 w-full rounded-lg border border-border bg-muted/40 p-4">
            <ApplicationTimeline timeline={application.timeline} />
          </div>
        )}
        {/* An older decision may have no timeline entry of its own. */}
        {isRejected && application.timeline.length === 0 && application.rejectionReason && (
          <p className="mt-2 w-full rounded-lg border border-border bg-muted/40 p-4 text-left text-sm text-muted-foreground">
            {application.rejectionReason}
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          {application.canStartNew && (
            <Button asChild><Link href="/application/new">Start a new application</Link></Button>
          )}
          {isRejected && (
            <Button asChild variant="outline">
              <a href="mailto:support@dailybread.com"><Mail className="size-4" /> Contact support</a>
            </Button>
          )}
          {application.canWithdraw && <WithdrawApplicationButton />}
        </div>
      </CardContent>
    </Card>
  )
}
