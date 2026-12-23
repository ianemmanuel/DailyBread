"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Ban, Check, Loader2, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { send } from "@/lib/api/send"
import { DOCUMENT_REASONS } from "@repo/types/admin-app"
import type { DocumentDecisionRequest } from "@repo/types/admin-app"

interface Props {
  /** The document's own ERP route, without the action. */
  base         : string
  name         : string
  /** The version on screen: the server refuses a decision about another one. */
  version      : number
  canDecide    : boolean
  canInvalidate: boolean
  /** It replaces a document in force. */
  isRenewal?   : boolean
}

const WORDS = {
  reject    : { title: "Send back",  done: "Document sent back",    cls: "icon-badge-warning", variant: "warning",     button: "Send back" },
  invalidate: { title: "Invalidate", done: "Document invalidated", cls: "icon-badge-danger",  variant: "destructive", button: "Invalidate" },
} as const

/** Approve, send back, or end the validity of one version of a document. */
export function DocumentDecisions({ base, name, version, canDecide, canInvalidate, isRenewal }: Props) {
  const router = useRouter()
  const [dialog, setDialog]   = useState<"reject" | "invalidate" | null>(null)
  const [pending, setPending] = useState(false)
  const [code, setCode]       = useState("")
  const [message, setMessage] = useState("")
  const [note, setNote]       = useState("")
  const [error, setError]     = useState<string | null>(null)
  if (!canDecide && !canInvalidate) return null

  async function decide(action: "approve" | "reject" | "invalidate", body: DocumentDecisionRequest, done: string) {
    setPending(true)
    const res = await send(`${base}/${action}`, "POST", body)
    setPending(false)
    if (!res.ok) {
      if (action === "approve") toast.error("The document was not approved", { description: res.message })
      else setError(res.message)
      if (res.code === "DOCUMENT_CHANGED" || res.code === "DOCUMENT_SUPERSEDED") router.refresh()
      return
    }
    toast.success(done)
    setDialog(null)
    router.refresh()
  }

  function open(which: "reject" | "invalidate") {
    setCode(""); setMessage(""); setNote(""); setError(null); setDialog(which)
  }
  const complete = !!code && (code !== "OTHER" || message.trim().length >= 10)

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {canDecide && (
        <>
          <Button type="button" size="sm" className="gap-1.5 rounded-full" disabled={pending} onClick={() => decide("approve", { version }, isRenewal ? "Renewal approved" : "Document approved")}>
            {pending && !dialog ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}Approve
          </Button>
          <Button type="button" size="sm" variant="outline" className="gap-1.5 rounded-full" disabled={pending} onClick={() => open("reject")}><Undo2 className="h-3.5 w-3.5" />Send back</Button>
        </>
      )}
      {canInvalidate && (
        <Button type="button" size="sm" variant="outline" className="gap-1.5 rounded-full text-destructive" disabled={pending} onClick={() => open("invalidate")}><Ban className="h-3.5 w-3.5" />Invalidate</Button>
      )}

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && !pending && setDialog(null)}>
        {dialog && (
          <DialogContent className="rounded-2xl">
            <DialogHeader>
              <div className={`icon-badge h-11 w-11 ${WORDS[dialog].cls}`}>{dialog === "reject" ? <Undo2 className="h-5 w-5" /> : <Ban className="h-5 w-5" />}</div>
              <DialogTitle>{WORDS[dialog].title} {name}?</DialogTitle>
              <DialogDescription>
                {dialog === "invalidate"
                  ? "It stops counting at once, whatever its dates say, and with no grace period. The merchant is told why and asked for a new one."
                  : isRenewal
                    ? "The merchant is told why and can upload another. The document in force stays in force until its own expiry."
                    : "The merchant is told why and can upload another."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs" htmlFor="doc-reason">Reason *</Label>
                <Select value={code} onValueChange={setCode}>
                  <SelectTrigger id="doc-reason" className="w-full rounded-xl text-sm"><SelectValue placeholder="Select a reason…" /></SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {Object.entries(DOCUMENT_REASONS).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs" htmlFor="doc-message">Message to the merchant {code === "OTHER" ? "*" : "(optional)"}</Label>
                <Textarea id="doc-message" value={message} onChange={(e) => setMessage(e.target.value)} className="min-h-16 text-sm"
                  placeholder={code === "OTHER" ? "At least 10 characters" : "Left empty, they see the reason"} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs" htmlFor="doc-note">Internal note (optional)</Label>
                <Textarea id="doc-note" value={note} onChange={(e) => setNote(e.target.value)} className="min-h-14 text-sm" placeholder="Never shown to the merchant" />
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" className="rounded-full" disabled={pending} onClick={() => setDialog(null)}>Cancel</Button>
              <Button type="button" variant={WORDS[dialog].variant} className="gap-1.5 rounded-full" disabled={pending || !complete}
                onClick={() => decide(dialog, { version, reasonCode: code, revisionNotes: message.trim() || undefined, internalNote: note.trim() || undefined }, WORDS[dialog].done)}>
                {pending && <Loader2 className="h-4 w-4 animate-spin" />}{WORDS[dialog].button}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
