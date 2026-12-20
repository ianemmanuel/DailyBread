/*
 * The one status an outlet row shows: the lifecycle (Outlet.status, the Go
 * backend's, merchant PLAN 1.8), except that the interim compliance marker
 * (adminStatus SUSPENDED_COMPLIANCE) is shown on an otherwise trading outlet.
 * Display only; the server decides what the outlet may do.
 */
export function outletDisplayStatus(o: { status?: string | null; adminStatus: string }): string {
  const status = o.status ?? "ACTIVE"
  if (status === "ACTIVE" && o.adminStatus === "SUSPENDED_COMPLIANCE") return "SUSPENDED_COMPLIANCE"
  return status
}

export const OUTLET_STATUS_BADGE: Record<string, string> = {
  PENDING_ACTIVATION  : "badge-neutral",
  ACTIVE              : "badge-success",
  SUSPENDED           : "badge-warning",
  SUSPENDED_COMPLIANCE: "badge-warning",
  DECOMMISSIONED      : "badge-danger",
}

export const OUTLET_STATUS_LABEL: Record<string, string> = {
  PENDING_ACTIVATION  : "Pending activation",
  ACTIVE              : "Active",
  SUSPENDED           : "Suspended",
  SUSPENDED_COMPLIANCE: "Suspended · document expired",
  DECOMMISSIONED      : "Decommissioned",
}
