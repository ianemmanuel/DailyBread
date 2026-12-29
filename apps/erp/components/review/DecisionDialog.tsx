"use client"

import { useState } from "react"
import { AlertTriangle, Loader2, Plus, Trash2, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useReasonChoices } from "@/lib/queries/reasons"
import { REVIEW_KINDS } from "@/lib/merchants/review"
import type { SendReview } from "@/components/review/ReviewPanel"
import { OTHER_REASON_CODE as OTHER } from "@repo/types/enums"
import type { ReviewKind, ReviewRequirement } from "@/types/review.types"

interface Item { key: number; about: string; message: string }

interface Props {
  kind        : ReviewKind
  action      : "reject" | "needs-revision"
  submissionId: string | null
  /** The applicant's country, whose reasons apply. */
  countryId   : string
  requirements: ReviewRequirement[]
  pending     : boolean
  send        : SendReview
  onClose     : () => void
}

/** "field:taxId", "doc:<id>" or "general", as the backend's item. */
function toItem({ about, message }: Item) {
  const text = message.trim()
  if (about.startsWith("field:")) return { target: "FIELD", field: about.slice(6), message: text }
  if (about.startsWith("doc:"))   return { target: "DOCUMENT", documentTypeId: about.slice(4), message: text }
  return { target: "GENERAL", message: text }
}

/** Rejects the application, or sends it back with an itemised list of what to change. */
export function DecisionDialog({ kind, action, submissionId, countryId, requirements, pending, send, onClose }: Props) {
  const reject = action === "reject"
  const { data: offer, error: failed, isLoading } = useReasonChoices(REVIEW_KINDS[kind].reasons[action], countryId)
  const reasons = offer?.reasons ?? []
  const least   = offer?.otherMinLength ?? 0
  const [code, setCode]   = useState("")
  const [words, setWords] = useState("")
  const [note, setNote]   = useState("")
  const [items, setItems] = useState<Item[]>([])
  const [error, setError] = useState<string | null>(null)

  const picked   = reasons.find((r) => r.code === code)
  const complete = !!code && (code !== OTHER || words.trim().length >= least) && items.every((i) => i.message.trim())
  const update   = (key: number, patch: Partial<Item>) => setItems((all) => all.map((i) => (i.key === key ? { ...i, ...patch } : i)))

  async function submit() {
    setError(await send(action, {
      reasonCode  : code,
      submissionId: submissionId ?? undefined,
      internalNote: note.trim() || undefined,
      ...(reject
        ? { rejectionReason: words.trim() || undefined }
        : { revisionNotes: words.trim() || undefined, items: items.map(toItem) }),
    }, reject ? "Application rejected" : "Revision requested"))
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent className="rounded-2xl sm:max-w-xl">
        <DialogHeader>
          <div className={`icon-badge h-11 w-11 ${reject ? "icon-badge-danger" : "icon-badge-warning"}`}>
            {reject ? <XCircle className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
          </div>
          <DialogTitle>{reject ? "Reject this application?" : "Request a revision"}</DialogTitle>
          <DialogDescription>
            {reject
              ? "This is final: the application is closed. The applicant is told why, and can start a new one or appeal."
              : "The applicant can change and resubmit the application. It comes back to you."}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[55vh] space-y-4 overflow-y-auto pr-1">
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="decision-reason">Reason *</Label>
            <Select value={code} onValueChange={setCode} disabled={!offer}>
              <SelectTrigger id="decision-reason" className="w-full rounded-xl text-sm">
                <SelectValue placeholder={isLoading ? "Loading reasons…" : "Select a reason…"} />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {reasons.map((r) => <SelectItem key={r.code} value={r.code}>{r.label}</SelectItem>)}
                {offer?.canUseOther && <SelectItem value={OTHER}>Other (explain below)</SelectItem>}
              </SelectContent>
            </Select>
            {failed && <p role="alert" className="text-xs text-destructive">{failed.message}</p>}
            {picked && <p className="text-xs text-muted-foreground">{picked.merchantMessage}</p>}
            {offer?.canEscalate && <p className="text-xs text-muted-foreground">None of these fits? Close this and escalate the application to a country admin.</p>}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="decision-words">Message to the applicant {code === OTHER ? "*" : "(optional)"}</Label>
            <Textarea id="decision-words" value={words} onChange={(e) => setWords(e.target.value)} className="min-h-20 text-sm"
              placeholder={code === OTHER ? `At least ${least} characters` : "Left empty, the applicant sees the reason's own text"} />
          </div>

          {!reject && (
            <fieldset className="space-y-2">
              <legend className="text-xs font-medium">What must change</legend>
              {items.map((item) => (
                <div key={item.key} className="flex flex-col gap-2 rounded-xl border border-border p-2 sm:flex-row">
                  <Select value={item.about} onValueChange={(v) => update(item.key, { about: v })}>
                    <SelectTrigger className="w-full rounded-lg text-sm sm:w-48" aria-label="What the item is about"><SelectValue /></SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="general">General</SelectItem>
                      <SelectGroup>
                        <SelectLabel>Details</SelectLabel>
                        {Object.entries(REVIEW_KINDS[kind].fields).map(([k, label]) => <SelectItem key={k} value={`field:${k}`}>{label}</SelectItem>)}
                      </SelectGroup>
                      {requirements.length > 0 && (
                        <SelectGroup>
                          <SelectLabel>Documents</SelectLabel>
                          {requirements.map((r) => <SelectItem key={r.documentTypeId} value={`doc:${r.documentTypeId}`}>{r.name}</SelectItem>)}
                        </SelectGroup>
                      )}
                    </SelectContent>
                  </Select>
                  <Input value={item.message} onChange={(e) => update(item.key, { message: e.target.value })} placeholder="What to change"
                    aria-label="What to change" className="flex-1 rounded-lg text-sm" />
                  <Button type="button" variant="ghost" size="icon" aria-label="Remove item" onClick={() => setItems((all) => all.filter((i) => i.key !== item.key))}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" className="gap-1.5 rounded-full" disabled={items.length >= 50}
                onClick={() => setItems((all) => [...all, { key: (all.at(-1)?.key ?? 0) + 1, about: "general", message: "" }])}>
                <Plus className="h-3.5 w-3.5" />Add item
              </Button>
            </fieldset>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="decision-note">Internal note (optional)</Label>
            <Textarea id="decision-note" value={note} onChange={(e) => setNote(e.target.value)} className="min-h-16 text-sm" placeholder="Never shown to the applicant" />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" className="rounded-full" disabled={pending} onClick={onClose}>Cancel</Button>
          <Button type="button" variant={reject ? "destructive" : "warning"} className="gap-1.5 rounded-full" disabled={pending || !complete} onClick={submit}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" />}{reject ? "Reject application" : "Send back"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
