import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { MerchantApplicationStatus } from "@repo/types/merchant-app"

const STATUS_CONFIG: Record<`${MerchantApplicationStatus}`, { label: string; className: string }> = {
  DRAFT: { label: "Draft", className: "bg-muted text-muted-foreground border-transparent" },
  SUBMITTED: { label: "Submitted", className: "bg-info-bg text-info border-transparent" },
  UNDER_REVIEW: { label: "Under review", className: "bg-info-bg text-info border-transparent" },
  NEEDS_REVISION: { label: "Needs revision", className: "bg-warning-bg text-warning border-transparent" },
  APPROVED: { label: "Approved", className: "bg-success-bg text-success border-transparent" },
  REJECTED: { label: "Not approved", className: "bg-destructive-bg text-destructive border-transparent" },
  WITHDRAWN: { label: "Withdrawn", className: "bg-muted text-muted-foreground border-transparent" },
}

export function ApplicationStatusBadge({ status, className }: { status: `${MerchantApplicationStatus}`; className?: string }) {
  const config = STATUS_CONFIG[status]

  return (
    <Badge variant="outline" className={cn(config.className, "font-medium", className)}>
      {config.label}
    </Badge>
  )
}
