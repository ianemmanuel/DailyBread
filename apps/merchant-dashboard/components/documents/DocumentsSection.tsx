"use client"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { needsAttention } from "@/lib/documents"
import { useDocumentStatus } from "@/lib/queries/documents"
import { DocumentCard } from "./DocumentCard"

/** Everything asked of a trading merchant or outlet, what needs doing first. */
export function DocumentsSection({ api }: { api: string }) {
  const { data, isLoading, isError, refetch } = useDocumentStatus(api)

  if (isLoading) {
    return <div className="space-y-3">{[0, 1, 2].map((n) => <Skeleton key={n} className="h-16 w-full rounded-xl" />)}</div>
  }
  if (isError || !data) {
    return (
      <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
        We couldn&apos;t load your documents.
        <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>Try again</Button>
      </div>
    )
  }
  if (data.length === 0) return <p className="text-sm text-muted-foreground">No documents are asked for.</p>

  return (
    <div className="space-y-3">
      {[...data.filter(needsAttention), ...data.filter((r) => !needsAttention(r))].map((row) => <DocumentCard key={row.documentTypeId} api={api} row={row} />)}
    </div>
  )
}
