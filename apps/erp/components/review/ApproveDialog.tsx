"use client"

import { useState } from "react"
import { CheckCircle2, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { approvalPlan } from "@/lib/merchants/review"
import type { SendReview } from "@/components/review/ReviewPanel"
import type { ReviewCase, ReviewKind } from "@/types/review.types"

const MIN_JUSTIFICATION = 10

const CREATES: Record<ReviewKind, string> = {
  merchant: "This creates the merchant account. It does not clear the merchant's compliance or open any outlet.",
  outlet  : "This creates the outlet, waiting for activation. It stays closed until its clearance, inspection and go-live checks are met.",
}

interface Props {
  kind   : ReviewKind
  review : ReviewCase
  pending: boolean
  send   : SendReview
  onClose: () => void
}

export function ApproveDialog({ kind, review, pending, send, onClose }: Props) {
  const step = review.capabilities.approvalStep
  const { toJustify } = approvalPlan(review.findings, review.capabilities.canOverride)
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [note, setNote]       = useState("")
  const [error, setError]     = useState<string | null>(null)
  const ready = toJustify.every((f) => (reasons[f.code] ?? "").trim().length >= MIN_JUSTIFICATION)

  async function submit() {
    setError(await send("approve", {
      submissionId: review.currentSubmissionId ?? undefined,
      internalNote: note.trim() || undefined,
      overrides   : toJustify.map((f) => ({ code: f.code, justification: reasons[f.code]!.trim() })),
    }, "Application approved"))
  }

  return (
    <AlertDialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <AlertDialogContent className="rounded-2xl">
        <AlertDialogHeader>
          <div className="icon-badge icon-badge-success h-11 w-11"><CheckCircle2 className="h-5 w-5" /></div>
          <AlertDialogTitle>
            {step === "RECOMMEND" ? "Recommend approval?" : step === "SECOND" ? "Give the second approval?" : "Approve this application?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {step === "RECOMMEND"
              ? "This is a high-risk application, so two people must approve it. Your recommendation is recorded, and a different senior admin decides. You can't act on it afterwards."
              : CREATES[kind]}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="max-h-[50vh] space-y-4 overflow-y-auto pr-1">
          {toJustify.map((f) => (
            <div key={f.code} className="space-y-1.5 rounded-xl border border-warning/30 bg-warning-bg p-3">
              <Label className="text-xs" htmlFor={`override-${f.code}`}>{f.message}</Label>
              <Textarea id={`override-${f.code}`} value={reasons[f.code] ?? ""} className="min-h-16 text-sm"
                placeholder="Why it is right to approve without this (at least 10 characters)…"
                onChange={(e) => setReasons((r) => ({ ...r, [f.code]: e.target.value }))} />
            </div>
          ))}
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="approve-note">Internal note (optional)</Label>
            <Textarea id="approve-note" value={note} onChange={(e) => setNote(e.target.value)} className="min-h-16 text-sm" placeholder="Never shown to the applicant" />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        <AlertDialogFooter>
          <Button type="button" variant="outline" className="rounded-full" disabled={pending} onClick={onClose}>Cancel</Button>
          <Button type="button" className="gap-1.5 rounded-full" disabled={pending || !ready} onClick={submit}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" />}{step === "RECOMMEND" ? "Recommend" : "Approve"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
