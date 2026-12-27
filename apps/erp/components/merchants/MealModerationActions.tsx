"use client"

import { useState } from "react"
import { Loader2, ThumbsUp, Undo2, ShieldAlert, Ban, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter,
} from "@/components/ui/alert-dialog"
import type { AdminItemDetail } from "@/types"
import { MealReasonActions } from "@repo/types/enums"
import { ReasonPicker, EMPTY_REASON, reasonBody, reasonReady, type ReasonValue } from "@/components/meals/ReasonPicker"
import { useDecision } from "@/components/meals/useDecision"

/*
 * Two independent axes, never collapsed into one control.
 *
 *   Review — a verdict about the words: approve, or send back for revision.
 *   Status — the platform's operational call: suspend, reinstate, ban, unban.
 *
 * Sending an item back does NOT suspend it, and suspending one does NOT mark it
 * rejected. Same rule outlet moderation follows, and it matters here because
 * the two answer different questions: "is this description acceptable" and "may
 * this item be sold at all" have different answers and different remedies.
 *
 * "Send back for revision" rather than "reject", because that is genuinely what
 * happens next: the merchant edits, screening re-runs, and it returns to this
 * queue with no admin action.
 *
 * The status buttons offered are exactly the backend's transitions
 * (mealStatusTransition): a banned item offers "Lift ban" and nothing else,
 * because a ban is never undone by an ordinary reactivation. Every status call
 * sends the status this page was rendered with, and every verdict the version it
 * was read at, so a decision made on a stale view is refused rather than
 * silently becoming a different act (useDecision).
 */

interface Props {
  item       : AdminItemDetail
  /** Review (approve / send back): merchants:meals:moderate AND the server's canActItemWide. */
  canModerate: boolean
  /** Sanctions (suspend / reinstate / ban / unban): merchants:meals:enforce AND canActItemWide.
   *  Display only — the backend's route gate is the authority. */
  canEnforce : boolean
}

/** The reason-backed dialogs and the action each one justifies. */
const REASON_ACTION = {
  "send-back": MealReasonActions.DISH_SEND_BACK,
  suspend    : MealReasonActions.DISH_SUSPEND,
  ban        : MealReasonActions.DISH_BAN,
} as const

type Dialog = null | "send-back" | "suspend" | "ban" | "unban"

export function MealModerationActions({ item, canModerate, canEnforce }: Props) {
  const [dialog, setDialog]   = useState<Dialog>(null)
  const [reason, setReason]   = useState<ReasonValue>(EMPTY_REASON)
  const [note, setNote]       = useState("")
  const { pending, decide } = useDecision()

  if (!canModerate && !canEnforce) {
    return <p className="text-sm text-muted-foreground">You can view this item but not moderate it.</p>
  }

  const base = `/api/catalogue/items/${item.id}`
  const run  = (path: string, body: Record<string, unknown>, success: string) => decide(`${base}/${path}`, body, success, () => setDialog(null))
  // A verdict is on the words this page shows.
  const seen = { expectedUpdatedAt: item.updatedAt }

  const approved  = item.reviewStatus === "MANUALLY_APPROVED"
  const sentBack  = item.reviewStatus === "MANUALLY_REJECTED"
  const suspended = item.adminStatus === "SUSPENDED"
  const banned    = item.adminStatus === "BANNED"
  // Server-computed per group. The backend refuses the approve anyway
  // (MODIFIER_GROUP_UNRESOLVED); this only says so before the click.
  const blockingGroups = item.groups.filter((g) => g.blocksItem)
  const status = (to: string, extra: Record<string, unknown> = {}) => ({
    status: to, expectedStatus: item.adminStatus, ...extra,
  })
  const openDialog = (d: Exclude<Dialog, null>) => { setReason(EMPTY_REASON); setNote(""); setDialog(d) }
  const needsReason = dialog === "send-back" || dialog === "suspend" || dialog === "ban"

  return (
    <div className="space-y-4">
      {canModerate && item.status === "DRAFT" && (
        <p className="text-sm text-muted-foreground">A draft is reviewed once the merchant puts it on the menu.</p>
      )}
      {canModerate && item.status !== "DRAFT" && (
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Content review</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button
            type="button"
            className="gap-1.5 rounded-full"
            disabled={pending || approved || blockingGroups.length > 0}
            onClick={() => run("approve", seen, "Item approved")}
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ThumbsUp className="h-4 w-4" />}
            {approved ? "Approved" : "Approve"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="gap-1.5 rounded-full"
            disabled={pending || sentBack}
            onClick={() => openDialog("send-back")}
          >
            <Undo2 className="h-4 w-4" />
            {sentBack ? "Awaiting the merchant" : "Send back for revision"}
          </Button>
        </div>
        {sentBack && (
          <p className="mt-1.5 text-xs text-muted-foreground">
            It returns here automatically once they edit it.
          </p>
        )}
        {!approved && blockingGroups.length > 0 && (
          <p className="mt-1.5 text-xs text-muted-foreground">
            Resolve {blockingGroups.map((g) => `“${g.name}”`).join(", ")} under the options first — a group&apos;s
            verdict is its own, because other items can share it.
          </p>
        )}
      </div>
      )}

      {canEnforce && (
      <div className={canModerate ? "border-t border-border/70 pt-4" : undefined}>
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Marketplace status</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {suspended && (
            <Button
              type="button"
              variant="success"
              className="gap-1.5 rounded-full"
              disabled={pending}
              onClick={() => run("status", status("ACTIVE"), "Item reinstated")}
            >
              <RotateCcw className="h-4 w-4" />
              Reinstate
            </Button>
          )}
          {banned && (
            <Button
              type="button"
              variant="success"
              className="gap-1.5 rounded-full"
              disabled={pending}
              onClick={() => openDialog("unban")}
            >
              <RotateCcw className="h-4 w-4" />
              Lift ban
            </Button>
          )}
          {!suspended && !banned && (
            <Button
              type="button"
              variant="warning"
              className="gap-1.5 rounded-full"
              disabled={pending}
              onClick={() => openDialog("suspend")}
            >
              <ShieldAlert className="h-4 w-4" />
              Suspend
            </Button>
          )}
          {!banned && (
            <Button
              type="button"
              variant="destructive"
              className="gap-1.5 rounded-full"
              disabled={pending}
              onClick={() => openDialog("ban")}
            >
              <Ban className="h-4 w-4" />
              Ban
            </Button>
          )}
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          Separate from the content verdict. Suspending is reversible; a ban also blocks the merchant from
          editing it, and only lifting the ban restores it. The merchant is notified either way.
        </p>
      </div>
      )}

      <AlertDialog open={dialog !== null} onOpenChange={(o) => !pending && !o && setDialog(null)}>
        <AlertDialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {dialog === "send-back" && "Send back for revision"}
              {dialog === "suspend"   && `Suspend ${item.name}?`}
              {dialog === "ban"       && `Ban ${item.name}?`}
              {dialog === "unban"     && `Lift the ban on ${item.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dialog === "send-back" && (
                <>
                  {item.name} stays off the menu at every outlet until it is fixed. The merchant is told the
                  reason&apos;s standard explanation shown below.
                </>
              )}
              {dialog === "suspend" && (
                <>
                  Takes the item off the marketplace at every location. The merchant can still edit it, and you
                  can reinstate it at any time.
                </>
              )}
              {dialog === "ban" && (
                <>
                  Takes the item off the marketplace and blocks the merchant from editing it until the ban is
                  lifted. Use suspend if this is likely to be temporary.
                </>
              )}
              {dialog === "unban" && (
                <>
                  The merchant can edit it again and it can sell wherever they offer it, subject to its content
                  review. Recorded in the audit trail as an unban.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {needsReason && dialog ? (
            <ReasonPicker
              action={REASON_ACTION[dialog as keyof typeof REASON_ACTION]}
              countryId={item.merchant.countryId}
              value={reason}
              onChange={setReason}
            />
          ) : (
            <div className="space-y-1.5">
              <Label className="text-xs">Internal note (optional)</Label>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="min-h-24 text-sm"
                placeholder="For the audit trail — never shown to the merchant."
              />
            </div>
          )}

          <AlertDialogFooter>
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => setDialog(null)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="gap-1.5 rounded-full"
              variant={
                dialog === "ban" ? "destructive"
                  : dialog === "suspend" ? "warning"
                  : dialog === "unban" ? "success"
                  : "default"
              }
              disabled={pending || (needsReason && !reasonReady(reason))}
              onClick={() => {
                if (dialog === "send-back") return run("send-back", { ...seen, ...reasonBody(reason) }, "Sent back to the merchant")
                if (dialog === "suspend")   return run("status", status("SUSPENDED", reasonBody(reason)), "Item suspended")
                if (dialog === "ban")       return run("status", status("BANNED", reasonBody(reason)), "Item banned")
                if (dialog === "unban")     return run("status", status("ACTIVE", note.trim() ? { internalNote: note.trim() } : {}), "Ban lifted")
              }}
            >
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {dialog === "send-back" ? "Send back" : dialog === "suspend" ? "Suspend" : dialog === "unban" ? "Lift ban" : "Ban"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
