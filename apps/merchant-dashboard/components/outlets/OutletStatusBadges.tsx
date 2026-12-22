"use client"

import type { OutletAdminStatus, OutletLifecycleStatus, OutletReviewStatus, Outlet } from "@/types/outlet"

/** The lifecycle first; adminStatus only adds the expired-document marker. */
function AdminStatusBadge({ status, compliance }: { status: OutletLifecycleStatus; compliance: OutletAdminStatus }) {
  if (status === "PENDING_ACTIVATION")   return <span className="badge-info">Waiting for activation</span>
  if (status === "DECOMMISSIONED")       return <span className="badge-danger">Closed</span>
  if (compliance === "SUSPENDED_COMPLIANCE") return <span className="badge-warning">Suspended · document expired</span>
  if (status === "ACTIVE")               return <span className="badge-success">Active</span>
  if (status === "SUSPENDED")            return <span className="badge-warning">Suspended</span>
  return null
}

function ReviewStatusBadge({ status }: { status: OutletReviewStatus }) {
  if (status === "AUTO_APPROVED" || status === "MANUALLY_APPROVED") return null
  if (status === "FLAGGED") {
    return <span className="badge-warning">Under Review</span>
  }
  if (status === "MANUALLY_REJECTED") {
    return <span className="badge-danger">Rejected</span>
  }
  return null
}

export function OutletStatusBadges({ outlet }: { outlet: Pick<Outlet, "status" | "adminStatus" | "reviewStatus" | "clearanceStatus" | "isTemporarilyClosed" | "merchantDisabledAt"> }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {outlet.merchantDisabledAt ? (
        <span className="badge-info">Deactivated</span>
      ) : (
        <AdminStatusBadge status={outlet.status} compliance={outlet.adminStatus} />
      )}
      {outlet.clearanceStatus === "PENDING_DOCUMENTS" && (
        <span className="badge-warning">Pending document</span>
      )}
      {outlet.isTemporarilyClosed && (
        <span className="badge-warning">Temporarily Closed</span>
      )}
      <ReviewStatusBadge status={outlet.reviewStatus} />
    </div>
  )
}