"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Flag, Gavel, Loader2, UserCheck, UserCog } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import type { AppealSubjectType, EligibleReviewer, MerchantAppeal } from "@/types"

type Dialog  = "resolve" | "escalate" | "reassign" | null
type Outcome = "UPHELD" | "OVERTURNED"

const MIN_JUSTIFICATION = 20

/** What overturning does, as the backend applies it. */
const OVERTURN_EFFECT: Record<AppealSubjectType, string> = {
  APPLICATION_REJECTION: "The rejected application stays closed. The applicant can start a new one, filled in with what they sent before.",
  ACCOUNT_SUSPENSION   : "The platform suspension is lifted now. A suspension by Compliance or by the merchant stays.",
  ACCOUNT_BAN          : "This merchant stays banned, with the ban and this appeal on record, and its members lose access to it. The business can apply again as a new merchant with its original login, email and phone. That application is high risk, so two people must approve it.",
}

const COPY: Record<Exclude<Dialog, null>, { title: string; body: string; confirm: string }> = {
  resolve : { title: "Resolve appeal",   body: "The outcome is final.", confirm: "Resolve" },
  escalate: { title: "Escalate appeal",  body: "It goes to the admins who receive escalations in this country. You can't act on it afterwards.", confirm: "Escalate" },
  reassign: { title: "Assign appeal",    body: "The new owner is responsible immediately.", confirm: "Assign" },
}

/** One appeal's actions. Which ones show comes from the backend's `capabilities`. */
export function MerchantAppealActions({ appeal }: { appeal: MerchantAppeal }) {
  const router = useRouter()
  const can    = appeal.capabilities
  const [dialog, setDialog]   = useState<Dialog>(null)
  const [outcome, setOutcome] = useState<Outcome>("UPHELD")
  const [text, setText]       = useState("")
  const [why, setWhy]         = useState("")
  const [target, setTarget]   = useState("")
  const [people, setPeople]   = useState<EligibleReviewer[] | null>(null)
  const [error, setError]     = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  // No recorded decider: the resolver may be the one who decided, so they justify it too.
  const deciderUnknown = !appeal.originalDecisionByAdminId

  const inPool = appeal.status === "ESCALATED" && !appeal.assignedReviewerId

  useEffect(() => {
    if (dialog !== "reassign") return
    let live = true
    fetch(`/api/merchants/appeals/eligible-targets?appealId=${appeal.id}&for=${inPool ? "escalate" : "reassign"}`)
      .then(async (r) => { if (!r.ok) throw new Error(); return r.json() })
      .then((d) => { if (live) setPeople(d.data ?? []) })
      .catch(() => { if (live) setError("The admin list could not be loaded. Close and try again.") })
    return () => { live = false }
  }, [dialog, appeal.id, inPool])

  function open(d: Exclude<Dialog, null>) {
    setText(""); setWhy(""); setTarget(""); setPeople(null); setError(null); setOutcome("UPHELD")
    setDialog(d)
  }

  async function send(action: string, method: string, body: object | undefined, done: string) {
    setPending(true)
    setError(null)
    try {
      const res  = await fetch(`/api/merchants/appeals/${appeal.id}/${action}`, {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        toast.success(done)
        setDialog(null)
        router.refresh()
      } else {
        setError(data.message ?? "The action failed.")
        if (action === "claim") toast.error("Claim failed", { description: data.message })
      }
    } catch {
      setError("Network error. Please try again.")
      if (action === "claim") toast.error("Network error")
    } finally {
      setPending(false)
    }
  }

  function submit() {
    const words = text.trim() || undefined
    if (dialog === "resolve") return send("resolve", "PATCH", { outcome, resolutionNote: words, sameReviewerJustification: why.trim() || undefined }, "Appeal resolved")
    if (dialog === "escalate") return send("escalate", "POST", { reason: words }, "Appeal escalated")
    return send("reassign", "POST", { targetAdminId: target, reason: words }, "Appeal assigned")
  }

  const complete = dialog === "resolve"
    ? !can.needsJustification || why.trim().length >= MIN_JUSTIFICATION
    : dialog === "escalate" ? !!text.trim() : !!target

  const btn = "gap-1.5 rounded-full"
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {can.canClaim && (
        <Button type="button" size="sm" className={btn} disabled={pending} onClick={() => send("claim", "POST", undefined, "Appeal claimed")}>
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5" />}Claim
        </Button>
      )}
      {can.canResolve && (
        <Button type="button" size="sm" className={btn} disabled={pending} onClick={() => open("resolve")}><Gavel className="h-3.5 w-3.5" />Resolve</Button>
      )}
      {can.canEscalate && (
        <Button type="button" variant="outline" size="sm" className={btn} disabled={pending} onClick={() => open("escalate")}><Flag className="h-3.5 w-3.5" />Escalate</Button>
      )}
      {can.canReassign && (
        <Button type="button" variant="outline" size="sm" className={btn} disabled={pending} onClick={() => open("reassign")}>
          <UserCog className="h-3.5 w-3.5" />{appeal.assignedReviewerId ? "Reassign" : "Assign"}
        </Button>
      )}

      {dialog && (
        <AlertDialog open onOpenChange={(o) => !o && !pending && setDialog(null)}>
          <AlertDialogContent className="rounded-2xl text-left">
            <AlertDialogHeader>
              <AlertDialogTitle>{COPY[dialog].title}</AlertDialogTitle>
              <AlertDialogDescription>{appeal.subjectName}. {COPY[dialog].body}</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-3">
              {dialog === "resolve" && (
                <>
                  <div className="space-y-1.5">
                    <Label className="text-xs" htmlFor="appeal-outcome">Outcome *</Label>
                    <Select value={outcome} onValueChange={(v) => setOutcome(v as Outcome)}>
                      <SelectTrigger id="appeal-outcome" className="w-full rounded-xl text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="UPHELD">Upheld: the decision stands</SelectItem>
                        <SelectItem value="OVERTURNED" disabled={!can.canOverturn}>Overturned: the decision was wrong</SelectItem>
                      </SelectContent>
                    </Select>
                    {outcome === "OVERTURNED" && <p className="text-xs text-muted-foreground">{OVERTURN_EFFECT[appeal.subjectType]}</p>}
                    {!can.canOverturn && <p className="text-xs text-muted-foreground">Overturning needs the permission to reinstate merchants. Reassign the appeal if it should be overturned.</p>}
                  </div>
                  {can.needsJustification && (
                    <div className="space-y-1.5 rounded-xl border border-warning/30 bg-warning-bg p-3">
                      <Label className="text-xs" htmlFor="appeal-why">
                        {deciderUnknown ? "There is no record of who took the decision under appeal." : "You took the decision under appeal."} Why are you the one resolving it? *
                      </Label>
                      <Textarea id="appeal-why" value={why} onChange={(e) => setWhy(e.target.value)} className="min-h-16 text-sm" placeholder={`At least ${MIN_JUSTIFICATION} characters`} />
                    </div>
                  )}
                </>
              )}
              {dialog === "reassign" && (
                <div className="space-y-1.5">
                  <Label className="text-xs" htmlFor="appeal-target">Assign to *</Label>
                  <Select value={target} onValueChange={setTarget}>
                    <SelectTrigger id="appeal-target" className="w-full rounded-xl text-sm">
                      <SelectValue placeholder={people === null ? "Loading admins…" : people.length ? "Select an admin…" : "No eligible admin"} />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      {(people ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.firstName} {p.lastName} ({p.email})</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-1.5">
                <Label className="text-xs" htmlFor="appeal-text">{dialog === "resolve" ? "Resolution note (optional)" : dialog === "escalate" ? "Reason *" : "Reason (optional)"}</Label>
                <Textarea id="appeal-text" value={text} onChange={(e) => setText(e.target.value)} className="min-h-20 text-sm" />
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            </div>
            <AlertDialogFooter>
              <Button type="button" variant="outline" className="rounded-full" disabled={pending} onClick={() => setDialog(null)}>Cancel</Button>
              <Button type="button" variant={dialog === "escalate" ? "warning" : "default"} className={btn} disabled={pending || !complete} onClick={submit}>
                {pending && <Loader2 className="h-4 w-4 animate-spin" />}{COPY[dialog].confirm}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  )
}
