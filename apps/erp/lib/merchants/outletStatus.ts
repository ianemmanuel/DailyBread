/*
 * The one status an outlet row shows: its lifecycle (the Go backend's), with a
 * suspension by Compliance told apart from the platform's. Display only; the
 * server decides what the outlet may do.
 */
export function outletDisplayStatus(o: { status?: string | null; suspendedByCompliance?: boolean }): string {
  const status = o.status ?? "ACTIVE"
  return status === "SUSPENDED" && o.suspendedByCompliance ? "SUSPENDED_COMPLIANCE" : status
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
  SUSPENDED_COMPLIANCE: "Suspended · documents",
  DECOMMISSIONED      : "Decommissioned",
}
