"use client"

import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { ConfirmAction } from "@/components/applications/ConfirmAction"
import { useWithdrawApplication } from "@/lib/queries/onboarding"
import { ClientApiError } from "@/lib/api/client"

export function WithdrawApplicationButton() {
  const router = useRouter()
  const withdraw = useWithdrawApplication()
  return (
    <ConfirmAction
      trigger={<Button type="button" variant="outline">Withdraw application</Button>}
      title="Withdraw your application?"
      description="We'll stop here and won't review it. This can't be undone, but you can start a new application afterwards."
      confirm="Withdraw"
      onConfirm={async () => {
        try {
          await withdraw.mutateAsync()
          toast.success("Application withdrawn")
          router.push("/application/status")
          router.refresh()
          return true
        } catch (err) {
          toast.error(err instanceof ClientApiError ? err.message : "Couldn't withdraw your application.")
          router.refresh() // a review may have started meanwhile
          return false
        }
      }}
    />
  )
}
