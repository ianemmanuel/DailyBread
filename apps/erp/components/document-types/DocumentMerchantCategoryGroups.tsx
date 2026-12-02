import { FileText } from "lucide-react"
import { EmptyState } from "@/components/shared/EmptyState"
import type { DocumentTypeConfig } from "@/types/document-type.types"

interface Props {
  documentTypes: DocumentTypeConfig[]
}

/**
 * "Baking certificate — Bakeries, Restaurants, Commercial Kitchens" — which
 * merchant categories each active document applies to. A document with no
 * DocumentTypeMerchantType links applies to every category by default (see
 * merchant.document.service.ts#getAllowedDocumentTypes) — shown as "All
 * merchant categories" rather than an empty list.
 */
export function DocumentMerchantCategoryGroups({ documentTypes }: Props) {
  if (documentTypes.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="Nothing to show yet"
        description="Once documents are created, which merchant categories each one applies to will show up here."
      />
    )
  }

  return (
    <ul className="space-y-2">
      {documentTypes.map((dt) => (
        <li key={dt.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-lg border border-border/60 bg-muted/10 px-3 py-2">
          <span className="text-sm font-medium text-foreground">{dt.name}</span>
          <span className="text-xs text-muted-foreground">—</span>
          {dt.merchantTypeConfigs.length === 0 ? (
            <span className="badge-info">All merchant categories</span>
          ) : (
            dt.merchantTypeConfigs.map((c) => (
              <span key={c.id} className="badge-neutral">{c.merchantType.name}</span>
            ))
          )}
        </li>
      ))}
    </ul>
  )
}
