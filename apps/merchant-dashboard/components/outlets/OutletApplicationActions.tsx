"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ApplicationDocumentCard } from "@/components/applications/ApplicationDocumentCard"
import { ConfirmAction } from "@/components/applications/ConfirmAction"
import { ClientApiError, clientFetch } from "@/lib/api/client"
import type { ApplicationRequirement, OutletApplicationDetail } from "@repo/types/merchant-app"

const path = (id: string) => `/api/outlets/applications/${id}`

function fail(err: unknown, fallback: string) {
  const known = err instanceof ClientApiError ? err : null
  toast.error(known?.message ?? fallback, { description: known?.errors?.map((e) => e.message).join(", ") || undefined })
}

export function OutletApplicationDocuments({ id, requirements, canEdit }: {
  id: string; requirements: ApplicationRequirement[]; canEdit: boolean
}) {
  const router = useRouter()
  return (
    <div className="space-y-3">
      {requirements.map((r) => (
        <ApplicationDocumentCard key={r.documentTypeId} api={`${path(id)}/documents`} requirement={r} disabled={!canEdit} onChanged={() => router.refresh()} />
      ))}
    </div>
  )
}

/** Submit and withdraw. Which of them applies is the backend's answer. */
export function OutletApplicationActions({ id, canEdit, canSubmit, canWithdraw, resubmitting }: {
  id: string; canEdit: boolean; canSubmit: boolean; canWithdraw: boolean; resubmitting: boolean
}) {
  const router = useRouter()

  async function act(action: "submit" | "withdraw", done: string): Promise<boolean> {
    try {
      await clientFetch(`${path(id)}/${action}`, { method: "POST" })
      toast.success(done)
      return true
    } catch (err) {
      fail(err, "That didn't work. Please try again.")
      return false
    } finally {
      router.refresh() // on failure too: a review may have started meanwhile
    }
  }

  if (!canEdit && !canWithdraw) return null
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      {canWithdraw && (
        <ConfirmAction
          trigger={<Button type="button" variant="ghost">Withdraw application</Button>}
          title="Withdraw this application?"
          description="We won't review it. This can't be undone, but you can start a new application afterwards."
          confirm="Withdraw"
          onConfirm={() => act("withdraw", "Application withdrawn")}
        />
      )}
      {canEdit && (
        <ConfirmAction
          trigger={<Button type="button" size="lg" disabled={!canSubmit}>{resubmitting ? "Submit again" : "Submit for review"}</Button>}
          title={resubmitting ? "Submit your changes?" : "Submit this outlet for review?"}
          description="You can't edit the application while it's being reviewed."
          confirm="Submit"
          onConfirm={() => act("submit", "Application submitted")}
        />
      )}
    </div>
  )
}

/** Asks to reopen a closed outlet: a new application, starting from its details. */
export function ReopenOutletButton({ outletId }: { outletId: string }) {
  const router = useRouter()
  const [busy, setBusy] = React.useState(false)
  async function start() {
    setBusy(true)
    try {
      const a = await clientFetch<OutletApplicationDetail>("/api/outlets/applications", { method: "POST", body: JSON.stringify({ outletId }) })
      router.push(`/outlets/applications/${a.id}`)
    } catch (err) {
      fail(err, "Couldn't start the application.")
      setBusy(false)
    }
  }
  return (
    <Button type="button" variant="outline" disabled={busy} onClick={start}>
      <RotateCcw className="size-4" />{busy ? "Starting…" : "Apply to reopen"}
    </Button>
  )
}
