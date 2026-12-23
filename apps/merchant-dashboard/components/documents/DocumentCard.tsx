"use client"

import * as React from "react"
import { toast } from "sonner"
import { AlertTriangle, CheckCircle2, Clock, Eye, FileText, History, Loader2, Upload, XCircle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { DocumentPreviewSheet } from "@/components/applications/DocumentPreviewSheet"
import { calendarDay, instant, needsAttention, slots, uploadDocument } from "@/lib/documents"
import { validateFile } from "@/lib/onboarding/upload"
import { useDocumentsChanged, useDocumentVersions } from "@/lib/queries/documents"
import { cn } from "@/lib/utils"
import { ExpiryPrompt } from "./ExpiryPrompt"
import type { ComplianceDocument, MerchantAccountDocumentStatusRow } from "@repo/types/merchant-app"

const BAD = "bg-destructive-bg text-destructive", QUIET = "bg-muted text-muted-foreground"
const STATUS: Record<MerchantAccountDocumentStatusRow["actionStatus"], { label: string; className: string; icon: React.ElementType }> = {
  MISSING       : { label: "Missing: required",       className: BAD,   icon: FileText },
  NOT_UPLOADED  : { label: "Not uploaded",            className: QUIET, icon: FileText },
  PENDING_REVIEW: { label: "Pending review",          className: QUIET, icon: Clock },
  APPROVED      : { label: "Approved",                className: "bg-success-bg text-success", icon: CheckCircle2 },
  EXPIRING_SOON : { label: "Expiring soon: renew it", className: "bg-warning-bg text-warning", icon: AlertTriangle },
  EXPIRED       : { label: "Expired: replace it",     className: BAD,   icon: XCircle },
  REJECTED      : { label: "Sent back: replace it",   className: BAD,   icon: XCircle },
  INVALIDATED   : { label: "No longer accepted: replace it", className: BAD, icon: XCircle },
  EXPIRY_MISSING: { label: "Expiry date missing: replace it", className: BAD, icon: XCircle },
}

const VERSION: Record<string, string> = {
  PENDING: "Pending review", APPROVED: "Approved", REJECTED: "Sent back", EXPIRED: "Expired", INVALIDATED: "No longer accepted", SUPERSEDED: "Replaced", WITHDRAWN: "Withdrawn",
}

/**
 * One document a trading merchant or outlet is asked for. A renewal waits
 * beside the approved document, which stays in force until the new one is
 * approved.
 */
export function DocumentCard({ api, row }: { api: string; row: MerchantAccountDocumentStatusRow }) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [progress, setProgress]       = React.useState<number | null>(null)
  const [pendingFile, setPendingFile] = React.useState<File | null>(null) // waits for its expiry date
  const [preview, setPreview]         = React.useState<ComplianceDocument | null>(null)
  const [showVersions, setShowVersions] = React.useState(false)
  const versions = useDocumentVersions(api, row.documentTypeId, showVersions)
  const changed  = useDocumentsChanged(api)

  const { inForce: current, waiting: next } = slots(row)
  const status    = STATUS[row.actionStatus]
  const attention = needsAttention(row)
  const Icon      = status.icon
  const uploading = progress !== null
  const sentBack  = next?.status === "REJECTED" ? next : null
  const coming    = row.upcomingChange
  const words     = (d: ComplianceDocument | null) => d?.revisionNotes || d?.rejectionReason

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    const invalid = validateFile(file)
    if (invalid) toast.error(invalid)
    else if (row.requiresExpiry || row.upcomingChange?.requiresExpiry) setPendingFile(file)
    else void upload(file)
  }

  async function upload(file: File, expiryDate?: string) {
    setPendingFile(null)
    setProgress(0)
    try {
      await uploadDocument(api, row.documentTypeId, file, expiryDate, setProgress)
      toast.success(`${row.documentTypeName} submitted for review`)
      await changed()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed")
    } finally {
      setProgress(null)
    }
  }

  return (
    <div className={cn("rounded-xl border bg-card p-4", attention ? "border-destructive/30" : "border-border")}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", status.className)}><Icon className="size-5" /></div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="truncate text-sm font-medium text-foreground">{row.documentTypeName}</p>
              {row.isRequired && <Badge variant="outline" className="shrink-0 text-[10px]">{row.legallyMandatory ? "Required by law" : "Required"}</Badge>}
              <Badge variant="outline" className={cn("shrink-0 text-[10px]", status.className)}>{status.label}</Badge>
              {current && next?.status === "PENDING" && <Badge variant="outline" className={cn("shrink-0 text-[10px]", QUIET)}>Replacement pending review</Badge>}
            </div>
            {uploading ? (
              <div className="flex items-center gap-2">
                <Progress value={progress} className="h-1.5 w-32" />
                <span className="text-xs text-muted-foreground">{progress}%</span>
              </div>
            ) : (
              <>
                {current?.expiryDate && <p className="text-xs text-muted-foreground">Valid until {calendarDay(current.expiryDate)}</p>}
                {!current && !next && row.description && <p className="text-xs text-muted-foreground">{row.description}</p>}
                {row.instructions && (attention || (!current && !next)) && <p className="text-xs text-muted-foreground">{row.instructions}</p>}
                {coming && (
                  <p className={cn("text-xs", coming.met ? "text-muted-foreground" : "font-medium text-warning")}>
                    {row.isRequired ? "Stricter rules apply" : "Required"}{coming.legallyMandatory ? " by law" : ""} from {instant(coming.effectiveFrom)}.{" "}
                    {coming.met ? "Your approved document meets this." : next?.status === "PENDING" ? "Your upload is waiting for our review." : "Upload it now so we can review it in time."}
                  </p>
                )}
                {row.sampleUrl && <a href={row.sampleUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-primary underline">See a sample</a>}
                {sentBack && <p className="text-xs text-destructive">{current ? "Your replacement was sent back: " : ""}{words(sentBack) ?? "Upload a new file."}</p>}
                {current?.status === "INVALIDATED" && words(current) && <p className="text-xs text-destructive">{words(current)}</p>}
                {row.blocking && !row.waived && <p className="text-xs font-medium text-destructive">You cannot take orders until this is in order.</p>}
                {!row.blocking && !row.waived && attention && row.deadline && (
                  <p className="text-xs text-warning">Put this in order by {new Date(row.deadline).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })} to avoid interruptions.</p>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <input ref={inputRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={pick} disabled={uploading} />
          {uploading ? (
            <Button variant="ghost" size="sm" disabled><Loader2 className="size-4 animate-spin" /> Uploading</Button>
          ) : (
            <>
              {(next ?? current) && <Button type="button" variant="ghost" size="sm" onClick={() => setPreview(next ?? current)}><Eye className="size-3.5" /> View</Button>}
              {(next ?? current) && <Button type="button" variant="ghost" size="sm" aria-expanded={showVersions} onClick={() => setShowVersions(!showVersions)}><History className="size-3.5" /> Versions</Button>}
              <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
                <Upload className="size-3.5" /> {current?.status === "APPROVED" ? "Renew" : (next ?? current) ? "Replace" : "Upload"}
              </Button>
            </>
          )}
        </div>
      </div>

      {pendingFile && <ExpiryPrompt id={row.documentTypeId} onSubmit={(date) => upload(pendingFile, date)} onCancel={() => setPendingFile(null)} />}

      {showVersions && (
        <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
          {versions.isLoading && <li className="text-xs text-muted-foreground">Loading…</li>}
          {versions.isError && <li className="text-xs text-destructive">The versions could not be loaded.</li>}
          {versions.data?.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span><span className="font-medium text-foreground">Version {v.version}</span> · {VERSION[v.status] ?? v.status} · uploaded {new Date(v.uploadedAt).toLocaleDateString()}{v.expiryDate ? ` · valid until ${calendarDay(v.expiryDate)}` : ""}</span>
              <button type="button" className="font-medium text-primary hover:underline" onClick={() => setPreview(v)}>View</button>
            </li>
          ))}
        </ul>
      )}

      <DocumentPreviewSheet api={api} document={preview} open={preview !== null} onOpenChange={(o) => !o && setPreview(null)} />
    </div>
  )
}
