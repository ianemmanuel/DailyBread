"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { SET_REASON, moment, ruleNecessity } from "@/lib/documents/labels"
import { REVIEW_KINDS } from "@/lib/merchants/review"
import { send } from "@/lib/api/send"
import type { ApplicationRequirementSets, RequirementChange } from "@repo/types/admin-app"
import type { ReviewKind } from "@/types/review.types"

const CHANGE: Record<RequirementChange["change"], string> = { ADDED: "Newly asked for", REMOVED: "No longer asked for", CHANGED: "Different terms" }

interface Props {
  kind         : ReviewKind
  id           : string
  /** null: the read failed. */
  sets         : ApplicationRequirementSets | null
  /** The viewer may re-evaluate, and the application is still open. */
  canReevaluate: boolean
}

/**
 * What the application is judged by: fixed at submission, whatever has changed
 * since. Judging it by today's requirements is a decision of its own, with a
 * justification kept on record.
 */
export function RequirementSets({ kind, id, sets, canReevaluate }: Props) {
  const router = useRouter()
  const [open, setOpen]       = useState(false)
  const [why, setWhy]         = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError]     = useState<string | null>(null)
  if (!sets) {
    return (
      <div className="admin-card">
        <h2 className="text-sm font-semibold text-foreground">What it is judged by</h2>
        <p className="mt-1 text-sm text-destructive">The requirements could not be loaded. Reload the page.</p>
      </div>
    )
  }
  const current = sets.sets.reduce<ApplicationRequirementSets["sets"][number] | null>((a, s) => (!a || s.revision > a.revision ? s : a), null)
  if (!current) return null // not submitted yet: nothing is fixed
  const earlier = sets.sets.filter((s) => s.id !== current.id)

  async function submit() {
    setPending(true); setError(null)
    const res = await send(`${REVIEW_KINDS[kind].api}/${id}/requirements`, "POST", { justification: why.trim() })
    setPending(false)
    if (!res.ok) return setError(res.message)
    toast.success("The application is now judged by today's requirements")
    setOpen(false)
    router.refresh()
  }

  return (
    <div className="admin-card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">What it is judged by</h2>
          <p className="text-xs text-muted-foreground">
            {SET_REASON[current.reason] ?? current.reason}{current.reevaluatedByName ? ` by ${current.reevaluatedByName}` : ""}, {moment(current.resolvedAt)}
          </p>
        </div>
        {canReevaluate && sets.pendingChanges.length > 0 && (
          <Button type="button" size="sm" variant="outline" className="gap-1.5 rounded-full" onClick={() => { setWhy(""); setError(null); setOpen(true) }}>
            <RefreshCw className="h-3.5 w-3.5" />Re-evaluate
          </Button>
        )}
      </div>
      {current.justification && <p className="text-xs italic text-muted-foreground">&ldquo;{current.justification}&rdquo;</p>}
      <ul className="flex flex-wrap gap-1.5">
        {current.requirements.length === 0 && <li className="text-sm text-muted-foreground">No documents are asked for.</li>}
        {current.requirements.map((r) => <li key={r.documentTypeId} className={ruleNecessity(r).cls} title={ruleNecessity(r).label}>{r.name}</li>)}
      </ul>
      {sets.pendingChanges.length > 0 && (
        <div className="rounded-xl border border-border bg-muted/30 px-3.5 py-3 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">The requirements have changed since. This application is not affected unless it is re-evaluated.</p>
          <Changes changes={sets.pendingChanges} />
        </div>
      )}
      {earlier.length > 0 && <p className="text-xs text-muted-foreground">Before that: {earlier.map((s) => `${(SET_REASON[s.reason] ?? s.reason).toLowerCase()}, ${moment(s.resolvedAt)}`).join("; ")}.</p>}

      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Judge this application by today&apos;s requirements?</DialogTitle>
            <DialogDescription>The requirements it was submitted with stay on record. From now on it is approved or sent back by these instead.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="text-xs text-muted-foreground"><Changes changes={sets.pendingChanges} /></div>
            <div className="space-y-1.5">
              <Label className="text-xs" htmlFor="reevaluate-why">Justification *</Label>
              <Textarea id="reevaluate-why" value={why} onChange={(e) => setWhy(e.target.value)} className="min-h-20 text-sm" placeholder="At least 10 characters" />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-full" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="button" className="gap-1.5 rounded-full" disabled={pending || why.trim().length < 10} onClick={submit}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}Re-evaluate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Changes({ changes }: { changes: RequirementChange[] }) {
  return (
    <ul className="mt-1 space-y-0.5">
      {changes.map((c) => <li key={c.documentTypeId}>{CHANGE[c.change]}: <span className="text-foreground">{c.name}</span>{c.change === "ADDED" && !c.isRequired ? " (optional)" : ""}</li>)}
    </ul>
  )
}
