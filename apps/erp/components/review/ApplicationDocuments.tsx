import { DocumentFile } from "@/components/documents/DocumentFile"
import type { ApplicationDocument, ReviewKind } from "@/types/review.types"

interface Props {
  kind            : ReviewKind
  docs            : ApplicationDocument[]
  canDecide       : boolean
  /** The viewer holds a documents permission. Without one, an application's files open only until it is approved: then they are the merchant's. */
  canReadDocuments: boolean
  approved        : boolean
}

/** The application's current documents, each decided on its own by whoever holds the review. */
export function ApplicationDocuments({ kind, docs, canDecide, canReadDocuments, approved: live }: Props) {
  const approved = docs.filter((d) => d.status === "APPROVED").length
  return (
    <div className="admin-card space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">Documents ({docs.length})</h2>
        <span className={approved === docs.length ? "badge-success" : "badge-neutral"}>{approved} / {docs.length} approved</span>
      </div>
      <ul className="space-y-2">
        {docs.map((d) => (
          <li key={d.id} className="space-y-2 rounded-xl border border-border px-3.5 py-3">
            <p className="text-sm font-medium text-foreground">{d.documentType.name}</p>
            <DocumentFile doc={{ ...d, uploadedAt: d.createdAt }} subject={kind === "outlet" ? "OUTLET" : "MERCHANT"} name={d.documentType.name} canOpen={canReadDocuments || !live} canSeeHistory={canReadDocuments}
              canDecide={canDecide && d.status === "PENDING"} canInvalidate={false} />
          </li>
        ))}
      </ul>
    </div>
  )
}
