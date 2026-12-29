"use client"

import { useState } from "react"
import { Loader2, ThumbsUp, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter,
} from "@/components/ui/alert-dialog"
import type { ProfileReviewStatus } from "@/types"
import { ReasonActions } from "@repo/types/enums"
import { ReasonPicker, EMPTY_REASON, reasonBody, reasonReady, type ReasonValue } from "@/components/reasons/ReasonPicker"
import { useDecision } from "./useDecision"
import { itemsPhrase } from "./catalogue-words"

/*
 * The verdict on something items SHARE: an option group or an add-on. Its
 * wording lives on it and any number of items can use it, so its verdict is its
 * own. They differ in what a hold does: a group sent back takes every item
 * using it off the menu, an add-on only stops being offered, and a menu's or a
 * section's name is only replaced by a general heading.
 */

interface Props {
  kind     : "modifier-groups" | "add-ons" | "labels/MENU" | "labels/SECTION"
  /** updatedAt is the version on this page: the verdict is on those words. */
  target   : { id: string; name: string; reviewStatus: ProfileReviewStatus; updatedAt: string }
  /** Items using a group. */
  usedBy  ?: number
  /** Which reasons (global + country) are offered. */
  countryId: string
}

const name = (what: string) => () => ({
  approve : "Approve name",
  reach   : "Customers read a general heading until it is cleared.",
  sentBack: `Customers read a general heading instead of this ${what}'s name until the merchant rewrites it. Everything in it stays on sale.`,
})

const WORDS: Record<Props["kind"], (items: string) => { approve: string; reach: string; sentBack: string }> = {
  "modifier-groups": (items) => ({
    approve : "Approve options",
    reach   : `Shared by ${items}.`,
    sentBack: `Keeps ${items} off the menu until the merchant rewrites these options.`,
  }),
  "add-ons": () => ({
    approve : "Approve add-on",
    reach   : "Applies wherever this add-on is used.",
    sentBack: "Customers are not offered this add-on until the merchant rewrites it. The items that use it stay on sale.",
  }),
  "labels/MENU"   : name("menu"),
  "labels/SECTION": name("section"),
}

export function SharedVerdict({ kind, target, usedBy = 0, countryId }: Props) {
  const [open, setOpen]     = useState(false)
  const [reason, setReason] = useState<ReasonValue>(EMPTY_REASON)
  const { pending, decide } = useDecision()

  const words    = WORDS[kind](itemsPhrase(usedBy))
  const base     = `/api/catalogue/${kind}/${target.id}`
  const approved = target.reviewStatus === "MANUALLY_APPROVED"
  const sentBack = target.reviewStatus === "MANUALLY_REJECTED"
  const seen     = { expectedUpdatedAt: target.updatedAt }

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
      <Button
        type="button" size="sm" variant="success" className="gap-1.5 rounded-full"
        disabled={pending || approved}
        onClick={() => decide(`${base}/approve`, seen, `${target.name} approved`)}
      >
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ThumbsUp className="h-3.5 w-3.5" />}
        {approved ? "Approved" : words.approve}
      </Button>
      <Button
        type="button" size="sm" variant="outline" className="gap-1.5 rounded-full"
        disabled={pending || sentBack}
        onClick={() => { setReason(EMPTY_REASON); setOpen(true) }}
      >
        <Undo2 className="h-3.5 w-3.5" />
        {sentBack ? "Awaiting the merchant" : "Send back"}
      </Button>
      <span className="text-xs text-muted-foreground">
        {words.reach}
      </span>

      <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <AlertDialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Send “{target.name}” back for revision</AlertDialogTitle>
            <AlertDialogDescription>
              {words.sentBack}{" "}
              They are told the reason&apos;s standard explanation, and an edit brings it back for review on its own.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ReasonPicker action={ReasonActions.GROUP_SEND_BACK} countryId={countryId} value={reason} onChange={setReason} />
          <AlertDialogFooter>
            <Button type="button" variant="outline" className="rounded-full" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button
              type="button" className="gap-1.5 rounded-full"
              disabled={pending || !reasonReady(reason)}
              onClick={() => decide(`${base}/send-back`, { ...seen, ...reasonBody(reason) }, `${target.name} sent back to the merchant`, () => setOpen(false))}
            >
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              Send back
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
