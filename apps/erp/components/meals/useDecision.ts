"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { send } from "@/lib/api/send"

/** Refusals that mean the page shows something that is no longer so. */
const STALE = new Set([
  "CATALOGUE_CHANGED", "STATUS_CHANGED", "INVALID_STATUS_TRANSITION", "ALREADY_APPROVED",
  "ESCALATION_ALREADY_PENDING", "ESCALATION_ALREADY_RESOLVED",
])

/**
 * One decision on the catalogue. Every request carries the state it was made
 * on. When the server says that state is gone, the dialog closes and the page
 * reloads what is there now: the admin reads it before deciding again, and the
 * same press can never become a verdict on words they have not seen.
 */
export function useDecision() {
  const router = useRouter()
  const [pending, setPending] = useState(false)

  async function decide(url: string, body: Record<string, unknown>, success: string, close: () => void = () => {}) {
    setPending(true)
    const r = await send(url, "POST", body)
    setPending(false)
    if (r.ok) toast.success(success)
    else toast.error(r.message)
    if (r.ok || STALE.has(r.code ?? "")) { close(); router.refresh() }
  }

  return { pending, decide }
}
