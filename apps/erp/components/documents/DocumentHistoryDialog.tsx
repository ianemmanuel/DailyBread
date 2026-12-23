"use client"

import { useState } from "react"
import { History, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FILE_STATUS, calendarDay, moment } from "@/lib/documents/labels"
import { send } from "@/lib/api/send"
import type { DocumentDecision, DocumentHistory } from "@repo/types/admin-app"

const DECISION: Record<DocumentDecision["decision"], string> = { VERIFIED: "Approved", SENT_BACK: "Sent back", INVALIDATED: "Invalidated" }

/** Every version submitted for one document, and every decision made on them. */
export function DocumentHistoryDialog({ base, name }: { base: string; name: string }) {
  const [open, setOpen]       = useState(false)
  const [history, setHistory] = useState<DocumentHistory | null>(null)
  const [error, setError]     = useState<string | null>(null)

  async function show() {
    setOpen(true); setHistory(null); setError(null)
    const res = await send<DocumentHistory>(`${base}/history`)
    if (res.ok) setHistory(res.data)
    else setError(res.message)
  }

  return (
    <>
      <Button type="button" size="sm" variant="ghost" className="gap-1.5 rounded-full" onClick={show}><History className="h-3.5 w-3.5" />History</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{name}: history</DialogTitle>
            <DialogDescription>Versions and decisions are never changed or removed.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {!history && !error && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />}
            {history?.versions.map((v) => (
              <div key={v.id} className="space-y-2 rounded-xl border border-border px-3.5 py-3 text-xs">
                <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-foreground">
                  Version {v.version}<span className={FILE_STATUS[v.status]?.cls ?? "badge-neutral"}>{FILE_STATUS[v.status]?.label ?? v.status}</span>
                </p>
                <p className="text-muted-foreground">
                  Uploaded {moment(v.uploadedAt)}{v.expiryDate ? ` · expires ${calendarDay(v.expiryDate)}` : ""}{v.documentNumber ? ` · No. ${v.documentNumber}` : ""}
                </p>
                {v.contentSha256 && (
                  <p className="break-all font-mono text-[11px] text-muted-foreground" title="SHA-256 of the file">
                    {v.contentSha256}{!v.sealedAt && v.hashedAt ? <span className="font-sans"> (known unchanged only since {moment(v.hashedAt)})</span> : null}
                  </p>
                )}
                {history.decisions.filter((d) => d.documentId === v.id).map((d) => (
                  <div key={d.id} className="rounded-lg bg-muted/40 px-3 py-2">
                    <p className="font-medium text-foreground">{DECISION[d.decision]} by {d.decidedByName ?? "an admin"}, {moment(d.decidedAt)}</p>
                    {d.message && <p className="mt-0.5 text-foreground">{d.message}</p>}
                    {d.internalNote && <p className="mt-0.5 italic text-muted-foreground">Internal: {d.internalNote}</p>}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
