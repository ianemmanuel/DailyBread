import type { ReactNode } from "react"
import Link from "next/link"
import { ShieldAlert, Undo2 } from "lucide-react"
import { formatMenuPrice, type AdminGroup, type MenuCurrency } from "@/types"
import { SHARED_FLAG, KIND_LABEL, choiceNote, ruleText } from "./catalogue-words"

/** What is wrong with something shared: flagged, sent back, or cleared by hand. */
export function SharedReview({ of }: { of: Pick<AdminGroup, "reviewStatus" | "flagReasons"> }) {
  if (of.reviewStatus === "FLAGGED") {
    return (
      <span className="badge-danger inline-flex items-center gap-1">
        <ShieldAlert className="h-3 w-3" />
        flagged{of.flagReasons.length > 0 && ` · ${of.flagReasons.map((r) => SHARED_FLAG[r] ?? r).join(", ")}`}
      </span>
    )
  }
  if (of.reviewStatus === "MANUALLY_REJECTED") {
    return <span className="badge-danger inline-flex items-center gap-1"><Undo2 className="h-3 w-3" />sent back · waiting on the merchant</span>
  }
  return of.reviewStatus === "MANUALLY_APPROVED" ? <span className="badge-success">approved</span> : null
}

/** One option group as an admin reads it. Read-only: the words are the merchant's. */
export function GroupCard({ group, currency, held, children }: {
  group: AdminGroup; currency: MenuCurrency
  /** Keeps its items off the marketplace. */
  held: boolean
  children?: ReactNode
}) {
  const price = (minor: number) => formatMenuPrice(minor, currency)
  const heldAddOns = group.choices.filter((c) => c.addOn && !c.addOn.archived && c.addOn.withheld)
  return (
    <div className={`space-y-2 rounded-xl border px-4 py-3 ${held ? "border-destructive/40 bg-destructive/5" : "border-border/70"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-foreground">{group.name}</span>
        <span className="badge-neutral">{KIND_LABEL[group.kind]}</span>
        <span className="text-xs text-muted-foreground">{ruleText(group)}</span>
        <SharedReview of={group} />
      </div>
      {group.description && <p className="text-xs text-muted-foreground">{group.description}</p>}
      <ul className="flex flex-wrap gap-1.5">
        {group.choices.map((c) => {
          const note = choiceNote(c)
          return (
            <li key={c.id} className={`rounded-full border px-2 py-0.5 text-xs ${note ? "border-border/40 text-muted-foreground" : "border-border/70 text-foreground"}`}>
              {c.name}
              {c.priceMinor !== 0 && (
                <span className="ml-1 tabular-nums text-muted-foreground">{c.priceMinor > 0 ? "+" : "−"}{price(Math.abs(c.priceMinor))}</span>
              )}
              {note && <span className="ml-1">({note})</span>}
            </li>
          )
        })}
      </ul>
      {heldAddOns.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Customers are not offered{" "}
          {heldAddOns.map((c, i) => (
            <span key={c.id}>
              {i > 0 && ", "}
              <Link href={`/meals/add-ons?status=all&search=${encodeURIComponent(c.name)}`} className="text-primary hover:underline">{c.name}</Link>
            </span>
          ))}{" "}
          until review is settled. The item stays on sale.
        </p>
      )}
      {group.rejectionReason && group.reviewStatus === "MANUALLY_REJECTED" && (
        <p className="whitespace-pre-line text-xs text-foreground"><span className="font-medium">Merchant was told:</span> {group.rejectionReason}</p>
      )}
      {children}
    </div>
  )
}
