"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { DocumentsSection } from "@/components/merchants/DocumentsSection"
import type { Doc } from "@/types/merchant.types"
import type { ReviewKind } from "@/types/review.types"

/** The application's current documents. A decision refreshes the page, since it changes what stands before an approval. */
export function ApplicationDocuments({ kind, applicationId, docs, canDecide }: { kind: ReviewKind; applicationId: string; docs: Doc[]; canDecide: boolean }) {
  const router = useRouter()
  const [decided, setDecided] = useState<Record<string, string>>({})
  return (
    <DocumentsSection
      docs={docs}
      applicationId={applicationId}
      canActOnDocuments={canDecide}
      source={kind}
      statusMap={Object.fromEntries(docs.map((d) => [d.id, decided[d.id] ?? d.status]))}
      onStatusChange={(id, status) => { setDecided((s) => ({ ...s, [id]: status })); router.refresh() }}
    />
  )
}
