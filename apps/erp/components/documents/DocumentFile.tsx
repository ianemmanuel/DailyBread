"use client"

import { useState } from "react"
import { Eye, EyeOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DocumentDecisions } from "./DocumentDecisions"
import { DocumentHistoryDialog } from "./DocumentHistoryDialog"
import { DocumentViewer } from "./DocumentViewer"
import { FILE_STATUS, calendarDay, shortDay } from "@/lib/documents/labels"

export interface ShownDocument {
  id: string; version: number; status: string; documentName: string | null; documentNumber: string | null
  issueDate: string | null; expiryDate: string | null; rejectionReason: string | null; revisionNotes: string | null
  uploadedAt?: string
}

interface Props {
  doc          : ShownDocument
  subject      : "MERCHANT" | "OUTLET"
  name         : string
  /** The viewer may open the file. */
  canOpen      : boolean
  /** The viewer reads documents as such: their history, reviewers and internal notes. */
  canSeeHistory: boolean
  canDecide    : boolean
  canInvalidate: boolean
  isRenewal?   : boolean
  /** What this file is: "In force", "Waiting for review". */
  label?       : string
}

/** One version of a document: its details, its file, its history and what the viewer may decide about it. */
export function DocumentFile({ doc, subject, name, canOpen, canSeeHistory, canDecide, canInvalidate, isRenewal, label }: Props) {
  const [shown, setShown] = useState(false)
  const base   = `/api/merchants/${subject === "OUTLET" ? "outlet-documents" : "documents"}/${doc.id}`
  const status = FILE_STATUS[doc.status]
  const words  = doc.revisionNotes || doc.rejectionReason

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 text-xs text-muted-foreground">
          <p className="flex flex-wrap items-center gap-1.5">
            {label && <span className="font-medium text-foreground">{label}</span>}
            <span className={status?.cls ?? "badge-neutral"}>{status?.label ?? doc.status}</span>
            <span>Version {doc.version}</span>
            {doc.expiryDate && <span>· expires {calendarDay(doc.expiryDate)}</span>}
            {doc.uploadedAt && <span>· uploaded {shortDay(doc.uploadedAt)}</span>}
          </p>
          {(doc.documentNumber || doc.documentName) && <p className="mt-0.5 truncate">{[doc.documentNumber && `No. ${doc.documentNumber}`, doc.documentName].filter(Boolean).join(" · ")}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {canOpen && (
            <Button type="button" size="sm" variant="ghost" className="gap-1.5 rounded-full" aria-expanded={shown} onClick={() => setShown(!shown)}>
              {shown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}{shown ? "Close" : "Open"}
            </Button>
          )}
          {canSeeHistory && <DocumentHistoryDialog base={base} name={name} />}
          <DocumentDecisions base={base} name={name} version={doc.version} canDecide={canDecide} canInvalidate={canInvalidate} isRenewal={isRenewal} />
        </div>
      </div>
      {words && (doc.status === "REJECTED" || doc.status === "INVALIDATED") && <p className="text-xs text-destructive">{words}</p>}
      {shown && <DocumentViewer linkUrl={`${base}/signed-url`} name={name} />}
    </div>
  )
}
