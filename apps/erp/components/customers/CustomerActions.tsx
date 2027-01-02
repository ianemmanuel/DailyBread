"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, RefreshCw, ShieldAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { send } from "@/lib/api/send"
import type { CustomerDetail } from "@/types"

/** The account is no longer as the page shows it. */
const MOVED_ON = ["STATUS_CHANGED", "ALREADY_SUSPENDED", "NOT_SUSPENDED", "CUSTOMER_DELETED"]

type Subject = Pick<CustomerDetail, "id" | "email" | "status" | "emailVerified" | "capabilities">

/**
 * Suspend, reinstate, or, of an account already deleted, lift what its email still
 * holds back. Which of them is offered is the server's `capabilities`.
 */
export function CustomerActions({ customer: c }: { customer: Subject }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const suspend = c.capabilities.canSuspend
  if (!suspend && !c.capabilities.canReinstate) return null

  const deleted = c.status === "DELETED"
  const act = suspend ? "Suspend" : deleted ? "Lift email restriction" : "Reinstate"
  const says = suspend
    ? "They are stopped from using DailyBread at once, on every device. They can still sign in, and are told only that the account is suspended and who to contact, never the reason." +
      (c.emailVerified ? " A new account that verifies this email will be suspended too, until it is reviewed." : "")
    : deleted
      ? "The account stays deleted. A new account with its email will no longer be suspended because of it."
      : "They can use DailyBread again at once, and new accounts are no longer suspended because of this email."

  async function confirm() {
    setBusy(true)
    setError(null)
    const res = await send(`/api/customers/${c.id}/${suspend ? "suspend" : "reinstate"}`, "POST", suspend ? { reason: reason.trim() } : {})
    setBusy(false)
    if (!res.ok && !(res.code && MOVED_ON.includes(res.code))) {
      setError(res.message)
      return
    }
    // Decided, or someone else decided first. Either way the dialog closes before the
    // page shows what is true now: left open, it would become the opposite action.
    if (res.ok) toast.success(suspend ? "Customer suspended" : deleted ? "Email restriction lifted" : "Customer reinstated")
    else toast.error(res.message)
    setOpen(false)
    setReason("")
    router.refresh()
  }

  const Icon = suspend ? ShieldAlert : RefreshCw
  return (
    <>
      <Button size="sm" variant={suspend ? "warning" : "success"} className="gap-1.5 rounded-full" onClick={() => { setError(null); setOpen(true) }}>
        <Icon className="h-4 w-4" />
        {act}
      </Button>

      <AlertDialog open={open} onOpenChange={(o) => { if (!busy) setOpen(o) }}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{c.email ? `${act}: ${c.email}` : act}</AlertDialogTitle>
            <AlertDialogDescription>{says}</AlertDialogDescription>
          </AlertDialogHeader>

          {suspend && (
            <div className="space-y-1.5">
              <Label htmlFor="customer-reason" className="text-xs">Reason (internal, kept in the history)</Label>
              <Textarea id="customer-reason" value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} className="min-h-24 text-sm" />
            </div>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          <AlertDialogFooter>
            <Button variant="outline" className="rounded-full" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant={suspend ? "warning" : "success"} className="gap-1.5 rounded-full"
              disabled={busy || (suspend && reason.trim() === "")} onClick={confirm}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {busy ? "Saving…" : act}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
