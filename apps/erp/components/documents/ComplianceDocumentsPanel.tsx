import { ShieldAlert, ShieldCheck } from "lucide-react"
import { DocumentFile } from "./DocumentFile"
import { ACTION_LABEL, DOCUMENT_STATUS, ruleNecessity, shortDay } from "@/lib/documents/labels"
import type { AdminComplianceState, AdminDocumentRow } from "@repo/types/admin-app"

/** Why a requirement stops the merchant or outlet now, or will: the server's own dates. */
function consequence(r: AdminDocumentRow): string | null {
  if (r.waived) return "Waived: it has no consequence while the waiver lasts."
  if (r.blocking) return `In effect now: ${ACTION_LABEL[r.enforcementAction].toLowerCase()}.`
  if (r.protectedByReview) return `Its replacement is being reviewed, so nothing happens before ${shortDay(r.deadline)}.`
  if (r.inGracePeriod) return `Grace period until ${shortDay(r.deadline)}, then: ${ACTION_LABEL[r.enforcementAction].toLowerCase()}.`
  return null
}

/** What a live merchant or outlet is asked for, where each document stands, and the decisions on them. */
export function ComplianceDocumentsPanel({ state, title = "Documents" }: { state: AdminComplianceState | null; title?: string }) {
  if (!state) {
    return (
      <div className="admin-card">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <p className="mt-1 text-sm text-destructive">The documents could not be loaded. Reload the page.</p>
      </div>
    )
  }
  const subject = state.outletId ? "OUTLET" : "MERCHANT"
  const { canView, canReview } = state.capabilities
  const canOpen = canView || canReview

  return (
    <div className="admin-card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {state.clearanceStatus && (
          <span className={`${state.clearanceStatus === "CLEARED" ? "badge-success" : "badge-warning"} inline-flex items-center gap-1`}>
            {state.clearanceStatus === "CLEARED" ? <ShieldCheck className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
            {state.clearanceStatus === "CLEARED" ? "Cleared" : "Not cleared"}
          </span>
        )}
      </div>
      {state.requirements.length === 0 && <p className="text-sm text-muted-foreground">No documents are asked for.</p>}
      <ul className="space-y-2">
        {state.requirements.map((r) => {
          const status = DOCUMENT_STATUS[r.actionStatus]
          const need   = ruleNecessity(r)
          const what   = consequence(r)
          return (
            <li key={r.documentTypeId} className="space-y-2.5 rounded-xl border border-border px-3.5 py-3">
              <div>
                <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-foreground">
                  {r.documentTypeName}
                  <span className={status?.cls ?? "badge-neutral"}>{status?.label ?? r.actionStatus}</span>
                  <span className={need.cls}>{need.label}</span>
                  {r.waived && <span className="badge-info">Waived</span>}
                </p>
                {what && <p className={`mt-0.5 text-xs ${r.blocking && !r.waived ? "text-destructive" : "text-muted-foreground"}`}>{what}</p>}
              </div>
              {r.pendingDocument && (
                <DocumentFile doc={r.pendingDocument} subject={subject} name={r.documentTypeName} canOpen={canOpen} canSeeHistory={canOpen} isRenewal={!!r.currentDocument}
                  label={r.currentDocument ? "Replacement" : undefined} canDecide={canReview && r.pendingDocument.status === "PENDING"} canInvalidate={false} />
              )}
              {r.currentDocument && (
                <DocumentFile doc={r.currentDocument} subject={subject} name={r.documentTypeName} canOpen={canOpen} canSeeHistory={canOpen} label={r.pendingDocument ? "Current" : undefined}
                  canDecide={false} canInvalidate={canReview && ["APPROVED", "EXPIRED"].includes(r.currentDocument.status)} />
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
