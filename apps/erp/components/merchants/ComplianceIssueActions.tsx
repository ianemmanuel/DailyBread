"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Bell, Flag, History, Loader2, ShieldCheck, ShieldOff, UserCheck, UserCog } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { moment } from "@/lib/documents/labels"
import { send } from "@/lib/api/send"
import type { ComplianceIssueItem, EligibleReviewer } from "@/types"

type Kind = "waive" | "revoke" | "escalate" | "reassign" | "history"
interface CaseEvent { id: string; action: string; byName: string | null; bySystem: boolean; at: string; metadata: Record<string, unknown> | null }

const EVENT: Record<string, string> = {
  opened: "Opened", updated: "Updated", resolved: "Resolved", claimed: "Claimed", escalated: "Escalated", reassigned: "Assigned", merchant_notified: "Merchant reminded",
}
/** "compliance_case.claimed" → "Claimed"; an event without its own words shows its name. */
const eventLabel = (action: string) => {
  const key = action.split(".").pop() ?? action
  return EVENT[key] ?? key.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase())
}

function daysAhead(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

const COPY: Record<Exclude<Kind, "history">, { title: string; done: string; reason: string; required: boolean; min: number; button: string }> = {
  waive   : { title: "Waive this requirement for a while", done: "Requirement waived", reason: "Reason *",          required: true,  min: 10, button: "Waive" },
  revoke  : { title: "End the waiver",                     done: "Waiver ended",       reason: "Reason *",          required: true,  min: 1,  button: "End waiver" },
  escalate: { title: "Escalate this case",                 done: "Case escalated",     reason: "Reason *",          required: true,  min: 1,  button: "Escalate" },
  reassign: { title: "Assign this case",                   done: "Case assigned",      reason: "Note (optional)",   required: false, min: 0,  button: "Assign" },
}

/** What the viewer may do with one compliance case: every button comes from the server's capabilities. */
export function ComplianceIssueActions({ issue }: { issue: ComplianceIssueItem }) {
  const router = useRouter()
  const can = issue.capabilities
  const [dialog, setDialog]   = useState<Kind | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [reason, setReason]   = useState("")
  const [until, setUntil]     = useState("")
  const [target, setTarget]   = useState("")
  const [targets, setTargets] = useState<EligibleReviewer[] | null>(null)
  const [events, setEvents]   = useState<CaseEvent[] | null>(null)
  const [error, setError]     = useState<string | null>(null)
  const whose = issue.outlet ? `${issue.outlet.name} (${issue.merchant.legalBusinessName})` : issue.merchant.legalBusinessName

  async function act(key: string, url: string, body: object, done: string) {
    setPending(key)
    const res = await send(url, "POST", body)
    setPending(null)
    if (!res.ok) {
      if (key === "claim" || key === "notify") toast.error("The action failed", { description: res.message })
      else setError(res.message)
      return
    }
    toast.success(done)
    setDialog(null)
    router.refresh()
  }

  async function open(kind: Kind) {
    setDialog(kind); setReason(""); setError(null); setTarget(""); setUntil(daysAhead(14))
    if (kind === "reassign") {
      setTargets(null)
      const res = await send<EligibleReviewer[]>(`/api/merchants/compliance/cases/eligible-targets?caseId=${issue.id}&for=reassign`)
      setTargets(res.ok ? res.data : [])
      if (!res.ok) setError(res.message)
    }
    if (kind === "history") {
      setEvents(null)
      const res = await send<CaseEvent[]>(`/api/merchants/compliance/cases/${issue.id}/history`)
      if (res.ok) setEvents(res.data)
      else setError(res.message)
    }
  }

  function submit() {
    const words = reason.trim() || undefined
    if (dialog === "waive")    return act(dialog, "/api/merchants/compliance/waivers", { caseId: issue.id, reason: words, expiresAt: new Date(`${until}T23:59:59`).toISOString() }, COPY.waive.done)
    if (dialog === "revoke")   return act(dialog, `/api/merchants/compliance/waivers/${issue.waiver?.id}/revoke`, { reason: words }, COPY.revoke.done)
    if (dialog === "escalate") return act(dialog, "/api/merchants/compliance/cases/escalate", { caseId: issue.id, reason: words }, COPY.escalate.done)
    if (dialog === "reassign") return act(dialog, "/api/merchants/compliance/cases/reassign", { caseId: issue.id, targetAdminId: target, reason: words }, COPY.reassign.done)
  }

  const copy     = dialog && dialog !== "history" ? COPY[dialog] : null
  const complete = !!copy && (!copy.required || reason.trim().length >= copy.min) && (dialog !== "waive" || !!until) && (dialog !== "reassign" || !!target)
  const pill     = "gap-1.5 rounded-full"

  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {can.canClaim && (
        <Button type="button" variant="outline" size="sm" className={pill} disabled={!!pending} onClick={() => act("claim", "/api/merchants/compliance/cases/claim", { caseId: issue.id }, "Case claimed")}>
          {pending === "claim" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5" />}Claim
        </Button>
      )}
      {can.canNotify && (
        <Button type="button" variant="outline" size="sm" className={pill} disabled={!!pending} onClick={() => act("notify", "/api/merchants/compliance/notify", { caseId: issue.id }, "Merchant reminded")}>
          {pending === "notify" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bell className="h-3.5 w-3.5" />}Remind
        </Button>
      )}
      {can.canWaive && <Button type="button" variant="warning" size="sm" className={pill} disabled={!!pending} onClick={() => open("waive")}><ShieldOff className="h-3.5 w-3.5" />Waive</Button>}
      {can.canRevokeWaiver && issue.waiver && <Button type="button" variant="outline" size="sm" className={pill} disabled={!!pending} onClick={() => open("revoke")}><ShieldCheck className="h-3.5 w-3.5" />End waiver</Button>}
      {can.canEscalate && <Button type="button" variant="outline" size="sm" className={pill} disabled={!!pending} onClick={() => open("escalate")}><Flag className="h-3.5 w-3.5" />Escalate</Button>}
      {can.canReassign && <Button type="button" variant="outline" size="sm" className={pill} disabled={!!pending} onClick={() => open("reassign")}><UserCog className="h-3.5 w-3.5" />{issue.case?.assignedReviewerId ? "Reassign" : "Assign"}</Button>}
      <Button type="button" variant="ghost" size="sm" className={pill} onClick={() => open("history")}><History className="h-3.5 w-3.5" />History</Button>

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && !pending && setDialog(null)}>
        <DialogContent className="rounded-2xl text-left">
          {dialog === "history" && (
            <>
              <DialogHeader>
                <DialogTitle>{issue.documentType.name}: case history</DialogTitle>
                <DialogDescription>{whose}</DialogDescription>
              </DialogHeader>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              {!events && !error && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />}
              <ol className="max-h-[55vh] space-y-2 overflow-y-auto">
                {events?.map((e) => (
                  <li key={e.id} className="rounded-xl bg-muted/40 px-3.5 py-2.5 text-xs">
                    <p className="font-medium text-foreground">{eventLabel(e.action)} {e.bySystem ? "automatically" : `by ${e.byName ?? "an admin"}`}</p>
                    {typeof e.metadata?.reason === "string" && <p className="mt-0.5 text-foreground">{e.metadata.reason}</p>}
                    <p className="mt-0.5 text-muted-foreground">{moment(e.at)}</p>
                  </li>
                ))}
              </ol>
            </>
          )}
          {copy && dialog && dialog !== "history" && (
            <>
              <DialogHeader>
                <DialogTitle>{copy.title}</DialogTitle>
                <DialogDescription>
                  {issue.documentType.name}, {whose}.{" "}
                  {dialog === "waive" && "The document is still missing or out of date; only its consequence is lifted, until the day you choose."}
                  {dialog === "revoke" && "The requirement counts again at once."}
                  {dialog === "escalate" && "It goes to the admins who receive escalations in this country, and you can no longer act on it."}
                  {dialog === "reassign" && "They become responsible for it at once."}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                {dialog === "reassign" && (
                  <div className="space-y-1.5">
                    <Label className="text-xs" htmlFor="case-target">Assign to *</Label>
                    <Select value={target} onValueChange={setTarget} disabled={!targets?.length}>
                      <SelectTrigger id="case-target" className="w-full rounded-xl text-sm">
                        <SelectValue placeholder={!targets ? "Loading admins…" : targets.length === 0 ? "Nobody else can take it" : "Select an admin…"} />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {targets?.map((t) => <SelectItem key={t.id} value={t.id}>{t.firstName} {t.lastName} — {t.email}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {dialog === "waive" && (
                  <div className="space-y-1.5">
                    <Label className="text-xs" htmlFor="case-until">Until *</Label>
                    <Input id="case-until" type="date" value={until} min={daysAhead(1)} onChange={(e) => setUntil(e.target.value)} className="rounded-xl text-sm" />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label className="text-xs" htmlFor="case-reason">{copy.reason}</Label>
                  <Textarea id="case-reason" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-20 text-sm" placeholder={copy.min > 1 ? `At least ${copy.min} characters` : undefined} />
                </div>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" className="rounded-full" disabled={!!pending} onClick={() => setDialog(null)}>Cancel</Button>
                <Button type="button" className="gap-1.5 rounded-full" disabled={!!pending || !complete} onClick={submit}>
                  {pending && <Loader2 className="h-4 w-4 animate-spin" />}{copy.button}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
