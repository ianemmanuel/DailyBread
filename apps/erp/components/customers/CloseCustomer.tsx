"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, UserX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { send } from "@/lib/api/send"
import type { CustomerDetail } from "@/types"

type Subject = Pick<CustomerDetail, "id" | "email" | "holdsBackNewAccounts" | "capabilities">

/**
 * Closes an account for a customer, for good. Whether it is offered is the server's
 * `capabilities.canClose`.
 */
export function CloseCustomer({ customer: c }: { customer: Subject }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!c.capabilities.canClose) return null

  async function confirm() {
    setBusy(true)
    setError(null)
    const res = await send(`/api/customers/${c.id}/close`, "POST", { reason: reason.trim() })
    setBusy(false)
    // Closed meanwhile, by them or another admin: it is what was wanted.
    if (!res.ok && res.code !== "CUSTOMER_DELETED") {
      setError(res.message)
      return
    }
    if (res.ok) toast.success("Account closed")
    else toast.error(res.message)
    setOpen(false)
    setReason("")
    router.refresh()
  }

  return (
    <>
      <Button size="sm" variant="destructive" className="gap-1.5 rounded-full" onClick={() => { setError(null); setOpen(true) }}>
        <UserX className="h-4 w-4" />
        Close account
      </Button>

      <AlertDialog open={open} onOpenChange={(o) => { if (!busy) setOpen(o) }}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Close account: {c.email}</AlertDialogTitle>
            <AlertDialogDescription>
              This cannot be undone. Their name, email, phone, saved addresses and markets are erased, and their sign-in is deleted.
              {c.holdsBackNewAccounts
                ? " The suspension stays on record with its email, so a new account that verifies that email still starts suspended."
                : " They can sign up again with the same email, as a new customer."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="close-reason" className="text-xs">Reason (internal, kept in the history)</Label>
            <Textarea id="close-reason" value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)}
              aria-describedby="close-reason-hint" className="min-h-24 text-sm" />
            <p id="close-reason-hint" className="text-xs text-muted-foreground">
              It outlives the account, so leave out their name, email, phone and address.
            </p>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          <AlertDialogFooter>
            <Button variant="outline" className="rounded-full" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="destructive" className="gap-1.5 rounded-full" disabled={busy || reason.trim() === ""} onClick={confirm}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {busy ? "Closing…" : "Close for good"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
