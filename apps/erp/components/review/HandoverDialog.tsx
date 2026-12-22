"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { REVIEW_KINDS } from "@/lib/merchants/review"
import type { SendReview } from "@/components/review/ReviewPanel"
import type { EligibleReviewer } from "@/types"
import type { ReviewKind } from "@/types/review.types"

const POOL = "pool"

const COPY = {
  reassign   : { title: "Assign to a reviewer", confirm: "Assign", done: "Application reassigned", body: "The new reviewer is responsible immediately." },
  escalate   : { title: "Escalate this application", confirm: "Escalate", done: "Application escalated", body: "It goes to an admin who receives escalations in this country. You can't act on it afterwards." },
  "flag-risk": { title: "Flag as high risk", confirm: "Flag", done: "Flagged as high risk", body: "Approval will then need two different people. The flag can't be removed." },
} as const

interface Props {
  kind   : ReviewKind
  id     : string
  action : keyof typeof COPY
  pending: boolean
  send   : SendReview
  onClose: () => void
}

export function HandoverDialog({ kind, id, action, pending, send, onClose }: Props) {
  const copy  = COPY[action]
  const picks = action !== "flag-risk"
  const [people, setPeople] = useState<EligibleReviewer[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [target, setTarget] = useState(action === "escalate" ? POOL : "")
  const [reason, setReason] = useState("")
  const [error, setError]   = useState<string | null>(null)

  useEffect(() => {
    if (!picks) return
    let live = true
    fetch(`${REVIEW_KINDS[kind].api}/${id}/eligible-reviewers?for=${action}`)
      .then(async (r) => { if (!r.ok) throw new Error(); return r.json() })
      .then((d) => { if (live) setPeople(d.data ?? []) })
      .catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [picks, kind, id, action])

  const complete = action === "reassign" ? !!target : !!reason.trim()

  async function submit() {
    setError(await send(action, {
      reason       : reason.trim() || undefined,
      targetAdminId: target && target !== POOL ? target : undefined,
    }, copy.done))
  }

  return (
    <AlertDialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <AlertDialogContent className="rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.title}</AlertDialogTitle>
          <AlertDialogDescription>{copy.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-3">
          {picks && (
            <div className="space-y-1.5">
              <Label className="text-xs" htmlFor="handover-target">{action === "escalate" ? "Send to" : "Assign to *"}</Label>
              <Select value={target} onValueChange={setTarget}>
                <SelectTrigger id="handover-target" className="w-full rounded-xl text-sm">
                  <SelectValue placeholder={failed ? "Reviewers could not be loaded" : people === null ? "Loading reviewers…" : people.length ? "Select a reviewer…" : "No eligible reviewer"} />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {action === "escalate" && <SelectItem value={POOL}>Anyone who receives escalations</SelectItem>}
                  {(people ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.firstName} {p.lastName} ({p.email})</SelectItem>)}
                </SelectContent>
              </Select>
              {failed && <p className="text-xs text-destructive">The reviewer list could not be loaded. Close and try again.</p>}
            </div>
          )}
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="handover-reason">Reason {action === "reassign" ? "(optional)" : "*"}</Label>
            <Textarea id="handover-reason" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-20 text-sm" />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        <AlertDialogFooter>
          <Button type="button" variant="outline" className="rounded-full" disabled={pending} onClick={onClose}>Cancel</Button>
          <Button type="button" variant={action === "reassign" ? "default" : "warning"} className="gap-1.5 rounded-full" disabled={pending || !complete} onClick={submit}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" />}{copy.confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
