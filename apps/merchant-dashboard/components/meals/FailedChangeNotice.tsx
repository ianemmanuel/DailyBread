import Link from "next/link"
import { TriangleAlert } from "lucide-react"
import type { ScheduledChange } from "@/lib/queries/menus"

const WEEK = 7 * 24 * 60 * 60 * 1000

/** The newest scheduled change that could not happen, for a week after: the
 *  Portal shows no notifications yet, and nobody looks for what they don't know. */
export function FailedChangeNotice({ change, now = Date.now() }: { change: ScheduledChange | undefined; now?: number }) {
  if (change?.status !== "FAILED" || !change.endedAt || now - Date.parse(change.endedAt) > WEEK) return null
  return (
    <p role="alert" className="flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-foreground">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
      <span>
        A scheduled change to {(change.menu ?? change.item)?.name}{change.outlet && ` at ${change.outlet.name}`} didn&apos;t happen, so nothing was changed.{" "}
        <Link href="/meals/scheduled?status=FAILED" className="font-medium text-primary hover:underline">See why</Link>
      </span>
    </p>
  )
}
