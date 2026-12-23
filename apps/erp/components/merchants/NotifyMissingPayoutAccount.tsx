"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Bell, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { send } from "@/lib/api/send"

/** Finance's reminder: the merchant trades but has no verified account to be paid into. */
export function NotifyMissingPayoutAccount({ merchantId }: { merchantId: string }) {
  const [pending, setPending] = useState(false)

  async function notify() {
    setPending(true)
    const res = await send<{ sent?: boolean }>(`/api/merchants/compliance/merchant/${merchantId}/notify-payout`, "POST")
    setPending(false)
    if (!res.ok) return toast.error("The reminder was not sent", { description: res.message })
    toast.success(res.data?.sent ? "Merchant reminded by email" : "Reminder recorded; the email was not sent")
  }

  return (
    <Button type="button" variant="outline" size="sm" className="gap-1.5 rounded-full" disabled={pending} onClick={notify}>
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Bell className="h-3.5 w-3.5" />}Remind the merchant
    </Button>
  )
}
