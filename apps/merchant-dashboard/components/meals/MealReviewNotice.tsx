import Link from "next/link"
import { AlertTriangle, Undo2 } from "lucide-react"
import type { MenuItem } from "@/lib/queries/menu"
import { MealOptionGroupIssues } from "./MealOptionGroupIssues"
import { needsAttention } from "./ReviewNote"

/*
 * Why a dish is not selling, said where the merchant can act on it.
 *
 * Screening is non-blocking — the meal saved either way — so without this the
 * merchant would have a dish that exists, looks fine, and quietly never reaches a
 * customer. Editing a flagged field re-runs the checks automatically, which is
 * exactly what the notice tells them to do.
 *
 * A dish can also be held back by one of its OPTION GROUPS (the modifier
 * reason). The notice names the group and its own verdict — "under review",
 * or "changes needed" with the admin's reason — and links down to the meal's
 * Options section, where the group is edited.
 */

const OPTIONS_REASON = "INAPPROPRIATE_MODIFIER"

const REASON_COPY: Record<string, string> = {
  INAPPROPRIATE_NAME       : "the name",
  INAPPROPRIATE_DESCRIPTION: "the description",
  INAPPROPRIATE_PORTION    : "the portion size",
  INAPPROPRIATE_INGREDIENTS: "the ingredients",
}

export function MealReviewNotice({ item }: { item: MenuItem }) {
  // The platform's own decision comes first: nothing the merchant edits lifts it.
  if (item.adminStatus !== "ACTIVE") {
    return (
      <div className="rounded-2xl border border-destructive/30 bg-destructive/5 px-5 py-4">
        <p className="text-sm font-semibold text-destructive">{item.adminStatus === "BANNED" ? "Removed by DailyBread" : "Suspended by DailyBread"}</p>
        <p className="mt-1 text-sm text-foreground">
          {item.adminStatus === "BANNED" ? "This item can't be sold or changed." : "Customers can't order it anywhere until DailyBread lifts this."}
        </p>
      </div>
    )
  }

  const heldByOptions = item.flagReasons.includes(OPTIONS_REASON)

  if (item.reviewStatus === "MANUALLY_REJECTED") {
    return (
      <div className="rounded-2xl border border-destructive/30 bg-destructive/5 px-5 py-4">
        <div className="flex items-center gap-2">
          <Undo2 className="size-4 shrink-0 text-destructive" />
          <p className="text-sm font-semibold text-destructive">Changes needed before this can sell</p>
        </div>
        <p className="mt-1 whitespace-pre-line text-sm text-foreground">
          {item.rejectionReason ?? "An admin asked for changes to this item."}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          {heldByOptions
            ? "If the change is to its options, edit that group in Options below — this item goes back in for review. Otherwise, edit it here and save."
            : "Edit it below and save — that puts it straight back in for review."}
        </p>
        {heldByOptions && <MealOptionGroupIssues groups={item.groups} />}
      </div>
    )
  }

  if (item.reviewStatus !== "FLAGGED") return <HeldAddOns item={item} />

  const fields = item.flagReasons
    .filter((r) => r !== OPTIONS_REASON)
    .map((r) => REASON_COPY[r] ?? "some of the wording")

  return (
    <div className="rounded-2xl border border-warning/30 bg-warning/5 px-5 py-4">
      <div className="flex items-center gap-2">
        <AlertTriangle className="size-4 shrink-0 text-warning" />
        <p className="text-sm font-semibold text-foreground">
          {heldByOptions && fields.length === 0 ? "Held back by one of its option groups" : "Waiting on a quick review"}
        </p>
      </div>
      {fields.length > 0 && (
        <p className="mt-1 text-sm text-foreground">
          Our automatic checks flagged {fields.join(" and ")}. {item.status === "DRAFT"
            ? "Someone looks at it once you put it on the menu."
            : "Someone will look at it shortly, and it stays off the menu until they do."}
        </p>
      )}
      {heldByOptions && (
        <p className="mt-1 text-sm text-foreground">
          It stays off the menu until the option group below is cleared.
        </p>
      )}
      {!heldByOptions && fields.length === 0 && (
        // Back in the queue with nothing flagged in its own words — what a
        // dish looks like after its option group was fixed.
        <p className="mt-1 text-sm text-foreground">
          Your changes are with us for a quick review, and it stays off the menu until then.
        </p>
      )}
      {heldByOptions && <MealOptionGroupIssues groups={item.groups} />}
      <p className="mt-2 text-xs text-muted-foreground">
        If you spot the problem yourself, editing and saving re-runs the checks immediately.
      </p>
    </div>
  )
}

/** An add-on held in review is only left out: the item itself keeps selling. */
function HeldAddOns({ item }: { item: MenuItem }) {
  const held = item.groups.flatMap((g) => g.choices).filter((c) => c.addOn && !c.addOn.archived && needsAttention(c.addOn.reviewStatus))
  if (held.length === 0) return null
  const names = [...new Set(held.map((c) => `“${c.name}”`))].join(", ")
  return (
    <p className="flex items-start gap-2 rounded-2xl border border-warning/30 bg-warning-bg px-5 py-3 text-sm text-foreground">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
      <span>
        Customers aren&apos;t offered {names} right now: {held.length === 1 ? "it is" : "they are"} held in review. The item itself is not affected.{" "}
        <Link href="/meals/add-ons" className="font-medium text-primary hover:underline">See your add-ons</Link>
      </span>
    </p>
  )
}
