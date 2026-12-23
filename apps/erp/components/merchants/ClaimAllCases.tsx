"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, UserCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { send } from "@/lib/api/send"
import type { ClaimAllComplianceResult } from "@/types"

/** Takes every case of a merchant and its outlets that nobody holds, so one person sees them through. */
export function ClaimAllCases({ merchantId }: { merchantId: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)

  async function claimAll() {
    setPending(true)
    const res = await send<ClaimAllComplianceResult>(`/api/merchants/compliance/merchant/${merchantId}/claim-all`, "POST")
    setPending(false)
    if (!res.ok) return toast.error("The cases were not claimed", { description: res.message })
    const { claimed, skipped } = res.data
    toast.success(claimed.length > 0 ? `Claimed ${claimed.length} case${claimed.length === 1 ? "" : "s"}` : "Nothing left to claim")
    if (skipped.length > 0) {
      toast.warning(`${skipped.length} could not be claimed`, { description: skipped.map((s) => `${s.documentTypeName}: ${s.reason}`).join("; ") })
    }
    router.refresh()
  }

  return (
    <Button type="button" variant="outline" size="sm" className="gap-1.5 rounded-full" disabled={pending} onClick={claimAll}>
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5" />}Claim all
    </Button>
  )
}
