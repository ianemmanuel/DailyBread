"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Loader2, EyeOff, Eye, ShieldAlert, RotateCcw, ArrowUpRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter,
} from "@/components/ui/alert-dialog"
import { MealReasonActions, MEAL_REASON_ACTION_LABEL } from "@repo/types/enums"
import { ReasonPicker, EMPTY_REASON, reasonBody, reasonReady, type ReasonValue } from "@/components/meals/ReasonPicker"
import { useDecision } from "@/components/meals/useDecision"
import { send } from "@/lib/api/send"
import type { CatalogueAdminStatus } from "@/types"

/*
 * Marketplace controls on ONE listing (one item at one outlet). Two
 * independent controls, never collapsed into one:
 *
 *   Visibility — hide / restore. Quiet; the merchant is not notified.
 *   Suspension — suspend / lift. Enforcement; the merchant is notified.
 *
 * Taking a listing down needs a CONTROLLED reason (ReasonPicker); lifting a
 * control takes only an optional internal note. A market admin with no fitting
 * reason ESCALATES to a country admin instead (they may not use "Other").
 * Neither control touches the merchant's content or their sold-out switch,
 * and every call sends the state this page was rendered with, so an action on
 * a stale view is refused by the server.
 */

interface Props {
  offeringId : string
  countryId  : string
  itemName   : string
  outletName : string
  adminStatus: CatalogueAdminStatus
  hidden     : boolean
  /** Removed by the merchant: nothing to take down, but controls can be lifted. */
  removed    : boolean
  /** Server-computed: may this admin escalate, and is one already open? */
  canEscalate: boolean
  /** Review — hide / unhide, escalate: merchants:meals:moderate. Display only; the backend gates each route. */
  canModerate: boolean
  /** Sanction — suspend / reinstate: merchants:meals:enforce. Display only. */
  canEnforce : boolean
  pendingEscalation: { assignedTo: string; createdAt: string } | null
}

type Action = "hide" | "unhide" | "suspend" | "reinstate"

const SUCCESS: Record<Action, string> = {
  hide     : "Listing hidden",
  unhide   : "Listing visible again",
  suspend  : "Listing suspended",
  reinstate: "Suspension lifted",
}
const REASON_ACTION = {
  hide   : MealReasonActions.LISTING_HIDE,
  suspend: MealReasonActions.LISTING_SUSPEND,
} as const

interface Recipient { id: string; name: string }

export function ListingControls(props: Props) {
  const { offeringId, countryId, itemName, outletName, adminStatus, hidden, removed, canEscalate, pendingEscalation, canModerate, canEnforce } = props
  const [dialog, setDialog]   = useState<Action | null>(null)
  const [reason, setReason]   = useState<ReasonValue>(EMPTY_REASON)
  const [note, setNote]       = useState("")
  const { pending, decide } = useDecision()

  // Escalation
  const [escOpen, setEscOpen]         = useState(false)
  const [recipients, setRecipients]   = useState<Recipient[] | null>(null)
  const [recipientId, setRecipientId] = useState("")
  const [requested, setRequested]     = useState("")
  const [escNote, setEscNote]         = useState("")

  const suspended  = adminStatus === "SUSPENDED"
  const needsReason = dialog === "hide" || dialog === "suspend"

  const base = `/api/catalogue/offerings/${offeringId}`

  const run = (action: Action) => decide(`${base}/${action}`, {
    ...(action === "hide" || action === "suspend"
      ? reasonBody(reason)
      : note.trim() ? { internalNote: note.trim() } : {}),
    expectedStatus: adminStatus,
    expectedHidden: hidden,
  }, SUCCESS[action], () => setDialog(null))

  const open = (action: Action) => { setReason(EMPTY_REASON); setNote(""); setDialog(action) }

  async function openEscalate() {
    setEscOpen(true); setRecipientId(""); setRequested(""); setEscNote(""); setRecipients(null)
    const r = await send<{ recipients: Recipient[] }>(`${base}/escalation-recipients`)
    if (r.ok) setRecipients(r.data.recipients)
    else { toast.error(r.message); setEscOpen(false) }
  }

  const escalate = () => decide(`${base}/escalate`, {
    assignedToId: recipientId,
    note        : escNote.trim(),
    ...(requested ? { requestedAction: requested } : {}),
  }, "Escalated to a country admin", () => setEscOpen(false))

  return (
    <div className="space-y-4">
      {canModerate && (
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Visibility</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {hidden ? (
            <Button type="button" variant="success" className="gap-1.5 rounded-full" disabled={pending} onClick={() => open("unhide")}>
              <Eye className="h-4 w-4" />
              Restore visibility
            </Button>
          ) : (
            <Button type="button" variant="warning" className="gap-1.5 rounded-full" disabled={pending || removed} onClick={() => open("hide")}>
              <EyeOff className="h-4 w-4" />
              Hide listing
            </Button>
          )}
        </div>
      </div>
      )}

      {canEnforce && (
      <div className={canModerate ? "border-t border-border/70 pt-4" : undefined}>
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Suspension</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {suspended ? (
            <Button type="button" variant="success" className="gap-1.5 rounded-full" disabled={pending} onClick={() => open("reinstate")}>
              <RotateCcw className="h-4 w-4" />
              Lift suspension
            </Button>
          ) : adminStatus === "ACTIVE" ? (
            <Button type="button" variant="warning" className="gap-1.5 rounded-full" disabled={pending || removed} onClick={() => open("suspend")}>
              <ShieldAlert className="h-4 w-4" />
              Suspend listing
            </Button>
          ) : null}
        </div>
      </div>
      )}

      {canModerate && canEscalate && (
        <div className="border-t border-border/70 pt-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">No reason fits?</p>
          {pendingEscalation ? (
            <p className="mt-2 text-sm text-foreground">
              Escalated to <span className="font-medium">{pendingEscalation.assignedTo}</span> on{" "}
              {new Date(pendingEscalation.createdAt).toLocaleDateString()} — waiting on them.
            </p>
          ) : (
            <Button type="button" variant="outline" className="mt-2 gap-1.5 rounded-full" disabled={pending} onClick={openEscalate}>
              <ArrowUpRight className="h-4 w-4" />
              Escalate to a country admin
            </Button>
          )}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        {removed
          ? "The merchant no longer offers this item here, so there is nothing to take down. Existing controls can still be lifted, and they stay in place if the merchant adds it back."
          : "Affects this outlet only. The merchant's content and their own sold-out switch are never changed, and they cannot lift either control themselves. Hiding is quiet; suspending notifies the merchant."}
      </p>

      {/* ── Action dialog ─────────────────────────────────────────── */}
      <AlertDialog open={dialog !== null} onOpenChange={(o) => !pending && !o && setDialog(null)}>
        <AlertDialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {dialog === "hide"      && `Hide ${itemName} at ${outletName}?`}
              {dialog === "unhide"    && `Show ${itemName} at ${outletName} again?`}
              {dialog === "suspend"   && `Suspend ${itemName} at ${outletName}?`}
              {dialog === "reinstate" && `Lift the suspension on ${itemName} at ${outletName}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dialog === "hide" && "Customers stop seeing this listing. The merchant is not notified, and you can restore it at any time."}
              {dialog === "unhide" && "The listing can appear to customers again, subject to everything else that governs it (content review, the outlet, any suspension)."}
              {dialog === "suspend" && "Takes this listing off the marketplace at this outlet and notifies the merchant."}
              {dialog === "reinstate" && "The listing can sell again at this outlet, subject to everything else that governs it. The merchant is notified."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {needsReason && dialog ? (
            <ReasonPicker action={REASON_ACTION[dialog]} countryId={countryId} value={reason} onChange={setReason} />
          ) : (
            <div className="space-y-1.5">
              <Label className="text-xs">Internal note (optional)</Label>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="min-h-20 text-sm"
                placeholder="For the audit trail — never shown to the merchant."
              />
            </div>
          )}

          <AlertDialogFooter>
            <Button type="button" variant="outline" className="rounded-full" onClick={() => setDialog(null)} disabled={pending}>
              Cancel
            </Button>
            <Button
              type="button"
              className="gap-1.5 rounded-full"
              variant={needsReason ? "warning" : "success"}
              disabled={pending || (needsReason && !reasonReady(reason))}
              onClick={() => dialog && run(dialog)}
            >
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {dialog === "hide" ? "Hide" : dialog === "unhide" ? "Restore" : dialog === "suspend" ? "Suspend" : "Lift suspension"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Escalation dialog ─────────────────────────────────────── */}
      <AlertDialog open={escOpen} onOpenChange={(o) => !pending && !o && setEscOpen(false)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Escalate {itemName} at {outletName}</AlertDialogTitle>
            <AlertDialogDescription>
              For when no predefined reason fits. A country admin for this country can act with an exception
              reason. Nothing changes on the listing until they do.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {recipients === null ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
          ) : recipients.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No country admin with meals moderation is available for this country. Raise it with your team lead.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Country admin *</Label>
                <Select value={recipientId} onValueChange={setRecipientId}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Choose who to escalate to" /></SelectTrigger>
                  <SelectContent>
                    {recipients.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">What you would do (optional)</Label>
                <Select value={requested} onValueChange={setRequested}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Just take a look" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={MealReasonActions.LISTING_HIDE}>{MEAL_REASON_ACTION_LABEL["meal.hidden"]}</SelectItem>
                    <SelectItem value={MealReasonActions.LISTING_SUSPEND}>{MEAL_REASON_ACTION_LABEL["meal.suspended"]}</SelectItem>
                    <SelectItem value={MealReasonActions.DISH_SUSPEND}>{MEAL_REASON_ACTION_LABEL["menu_item.suspended"]}</SelectItem>
                    <SelectItem value={MealReasonActions.DISH_BAN}>{MEAL_REASON_ACTION_LABEL["menu_item.banned"]}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Why *</Label>
                <Textarea
                  value={escNote}
                  onChange={(e) => setEscNote(e.target.value)}
                  className="min-h-24 text-sm"
                  placeholder="What you saw, and why no standard reason covers it. Internal only."
                />
              </div>
            </div>
          )}

          <AlertDialogFooter>
            <Button type="button" variant="outline" className="rounded-full" onClick={() => setEscOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button
              type="button"
              className="gap-1.5 rounded-full"
              disabled={pending || !recipientId || escNote.trim().length < 10}
              onClick={escalate}
            >
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              Escalate
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
