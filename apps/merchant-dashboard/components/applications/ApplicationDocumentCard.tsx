"use client"

import * as React from "react"
import { toast } from "sonner"
import { FileText, Loader2, Trash2, Upload, CheckCircle2, XCircle, Eye } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { formatDay } from "@/lib/applications"
import { validateFile, uploadToPresignedUrl } from "@/lib/onboarding/upload"
import { ClientApiError, clientFetch } from "@/lib/api/client"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { DocumentPreviewSheet } from "./DocumentPreviewSheet"
import type { ApplicationRequirement, PresignUploadResponse } from "@repo/types/merchant-app"

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  PENDING: { label: "Pending review", className: "bg-muted text-muted-foreground" },
  APPROVED: { label: "Approved", className: "bg-success-bg text-success" },
  REJECTED: { label: "Sent back — replace this file", className: "bg-destructive-bg text-destructive" },
}

/*
 * One document an application is asked for. The merchant application and an
 * outlet application have the same routes under their own `api` path:
 * {api}/presign, {api}/upsert and {api}/{documentId}.
 */
export function ApplicationDocumentCard({ api, requirement, disabled, onChanged }: {
  api: string
  requirement: ApplicationRequirement
  disabled?: boolean
  onChanged: () => void
}) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [progress, setProgress] = React.useState<number | null>(null)
  const [previewOpen, setPreviewOpen] = React.useState(false)

  const [removing, setRemoving] = React.useState(false)
  // A document with an expiry waits here for its date.
  const [pendingFile, setPendingFile] = React.useState<File | null>(null)
  const [expiryDate, setExpiryDate] = React.useState("")

  const isUploading = progress !== null
  const doc = requirement.uploadedDocument

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return

    const validationError = validateFile(file)
    if (validationError) {
      toast.error(validationError)
      return
    }
    if (requirement.requiresExpiry) setPendingFile(file)
    else void upload(file)
  }

  const post = <T,>(step: string, body: unknown) =>
    clientFetch<T>(`${api}/${step}`, { method: "POST", body: JSON.stringify(body) })

  async function upload(file: File, expiry?: string) {
    setPendingFile(null)
    setProgress(0)
    try {
      const { uploadUrl, storageKey } = await post<PresignUploadResponse>("presign", {
        documentTypeId: requirement.documentTypeId,
        fileName: file.name,
        fileType: file.type,
      })

      await uploadToPresignedUrl(uploadUrl, file, setProgress)

      await post("upsert", {
        documentTypeId: requirement.documentTypeId,
        storageKey,
        documentName: file.name,
        fileSize: file.size,
        mimeType: file.type,
        ...(expiry ? { expiryDate: new Date(expiry).toISOString() } : {}),
      })

      toast.success(`${requirement.name} uploaded`)
      onChanged()
    } catch (err) {
      toast.error(err instanceof ClientApiError || err instanceof Error ? err.message : "Upload failed")
    } finally {
      setProgress(null)
      setExpiryDate("")
    }
  }

  async function handleRemove() {
    if (!doc) return
    setRemoving(true)
    try {
      await clientFetch(`${api}/${encodeURIComponent(doc.id)}`, { method: "DELETE" })
      toast.success(`${requirement.name} removed`)
      onChanged()
    } catch (err) {
      toast.error(err instanceof ClientApiError ? err.message : "Couldn't remove this document")
    } finally {
      setRemoving(false)
    }
  }

  const statusBadge = doc ? STATUS_BADGE[doc.status] : undefined

  const sentBack = doc?.status === "REJECTED" ? doc.revisionNotes ?? doc.rejectionReason : null

  return (
    <div className="rounded-xl border border-border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <div
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-lg",
            !doc ? "bg-muted" : doc.status === "REJECTED" ? "bg-destructive-bg" : "bg-success-bg",
          )}
        >
          {doc ? (
            doc.status === "REJECTED" ? (
              <XCircle className="size-5 text-destructive" />
            ) : (
              <CheckCircle2 className="size-5 text-success" />
            )
          ) : (
            <FileText className="size-5 text-muted-foreground" />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-medium text-foreground">{requirement.name}</p>
            {requirement.isRequired && (
              <Badge variant="outline" className="shrink-0 text-[10px]">
                Required
              </Badge>
            )}
          </div>
          {doc ? (
            <div className="mt-1 flex items-center gap-2">
              <span className="truncate text-xs text-muted-foreground">{doc.documentName ?? "Uploaded file"}</span>
              {statusBadge && (
                <Badge variant="outline" className={cn("shrink-0 text-[10px]", statusBadge.className)}>
                  {statusBadge.label}
                </Badge>
              )}
            </div>
          ) : isUploading ? (
            <div className="mt-2 flex items-center gap-2">
              <Progress value={progress ?? 0} className="h-1.5 w-32" />
              <span className="text-xs text-muted-foreground">{progress}%</span>
            </div>
          ) : (
            <p className="mt-0.5 text-xs text-muted-foreground">PDF, JPEG, PNG, or WebP — up to 10MB</p>
          )}
          {sentBack && <p className="mt-1 text-xs text-destructive">{sentBack}</p>}
          {!doc && requirement.instructions && <p className="mt-1 text-xs text-muted-foreground">{requirement.instructions}</p>}
          {doc?.expiryDate && <p className="mt-1 text-xs text-muted-foreground">Expires {formatDay(doc.expiryDate)}</p>}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleFileSelect}
          disabled={disabled || isUploading}
        />
        {isUploading ? (
          <Button variant="ghost" size="sm" disabled>
            <Loader2 className="size-4 animate-spin" /> Uploading
          </Button>
        ) : (
          <>
            {doc && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPreviewOpen(true)}
              >
                <Eye className="size-3.5" /> View
              </Button>
            )}
            {!disabled && (
              <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
                <Upload className="size-3.5" /> {doc ? "Replace" : "Upload"}
              </Button>
            )}
            {doc && !disabled && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={removing}
                onClick={handleRemove}
                aria-label={`Remove ${requirement.name}`}
              >
                <Trash2 className="size-3.5 text-destructive" />
              </Button>
            )}
          </>
        )}
      </div>

    </div>

      {pendingFile && (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-border pt-3">
          <div className="space-y-1">
            <Label className="text-xs" htmlFor={`exp-${requirement.documentTypeId}`}>Expiry date on the document</Label>
            <Input id={`exp-${requirement.documentTypeId}`} type="date" value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)} className="h-9 w-44 text-sm" />
          </div>
          <Button type="button" size="sm" disabled={!expiryDate} onClick={() => upload(pendingFile, expiryDate)}>Upload</Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => { setPendingFile(null); setExpiryDate("") }}>Cancel</Button>
        </div>
      )}

      {doc && (
        <DocumentPreviewSheet api={api} document={doc} open={previewOpen} onOpenChange={setPreviewOpen} />
      )}
    </div>
  )
}
