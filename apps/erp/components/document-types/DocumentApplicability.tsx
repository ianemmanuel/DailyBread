import { FileText } from "lucide-react"
import { EmptyState } from "@/components/shared/EmptyState"
import { appliesTo, ruleNecessity } from "@/lib/documents/labels"
import type { DocumentTypeConfig } from "@/types/document-type.types"

/** Who each active document is asked of: one badge per rule in force. */
export function DocumentApplicability({ documentTypes }: { documentTypes: DocumentTypeConfig[] }) {
  if (documentTypes.length === 0) {
    return <EmptyState icon={FileText} title="Nothing to show yet" description="Once documents are created, who each one is asked of will show up here." />
  }
  return (
    <ul className="space-y-2">
      {documentTypes.map((dt) => {
        const rules = dt.requirements.filter((r) => r.state === "IN_FORCE")
        return (
          <li key={dt.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-lg border border-border/60 bg-muted/10 px-3 py-2">
            <span className="text-sm font-medium text-foreground">{dt.name}</span>
            <span className="text-xs text-muted-foreground">—</span>
            {rules.length === 0
              ? <span className="text-xs text-muted-foreground">not asked for</span>
              : rules.map((r) => <span key={r.id} className={ruleNecessity(r).cls}>{appliesTo(r)}</span>)}
          </li>
        )
      })}
    </ul>
  )
}
