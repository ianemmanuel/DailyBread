import type { ReactNode } from "react"
import Link from "next/link"
import { ImageOff } from "lucide-react"
import { outletTime } from "@/lib/merchants/outletCodes"
import type { AdminMenu } from "@/types"
import { SharedReview } from "./GroupCard"
import { MENU_STATE, itemsPhrase, localTimeText, scheduleText } from "./catalogue-words"

/** One menu as an admin reads it. `here`: shown on its outlet, so the outlet is not named again. */
export function MenuFacts({ menu, here = false, children }: { menu: AdminMenu; here?: boolean; children?: ReactNode }) {
  const { label, badge } = MENU_STATE[menu.status]
  return (
    <div className="flex items-start gap-3">
      <div className="relative size-12 shrink-0 overflow-hidden rounded-lg border border-border bg-muted">
        {menu.image?.url
          // eslint-disable-next-line @next/next/no-img-element -- public derivative
          ? <img src={menu.image.url} alt="" className="absolute inset-0 size-full object-cover" />
          : <ImageOff aria-hidden className="absolute inset-0 m-auto size-4 text-muted-foreground" />}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-medium text-foreground">{menu.name}</h3>
          <span className={badge}>{label}</span>
          <SharedReview of={menu} />
          {children}
        </div>
        {menu.description && <p className="text-sm text-foreground">{menu.description}</p>}
        {menu.heading !== menu.name && <p className="text-xs text-muted-foreground">Customers read “{menu.heading}” in place of its name while its words are held.</p>}
        <p className="text-xs text-muted-foreground">Served: {scheduleText(menu.schedule)}</p>
        {menu.pendingChange && (
          <p className="text-xs text-muted-foreground">
            Scheduled by the merchant: {menu.pendingChange.kind === "MENU_RETIRE" ? "retired" : "published"} on {localTimeText(menu.pendingChange)}.
          </p>
        )}

        {menu.outlets.length > 0 && (
          <ul className="space-y-1">
            {menu.outlets.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-x-2 text-xs">
                {!here && <Link href={`/outlets/${o.id}`} className="text-primary hover:underline">{o.name}</Link>}
                {o.schedule && <span className="text-foreground">{here ? "At this outlet" : "Its own times"}: {scheduleText(o.schedule)}</span>}
                <span className="text-muted-foreground">{servingText(o)}</span>
              </li>
            ))}
          </ul>
        )}
        {!here && menu.outlets.length === 0 && menu.outsideScopeOutletCount === 0 && (
          <p className="text-xs text-muted-foreground">Not given to any outlet yet.</p>
        )}
        {menu.outsideScopeOutletCount > 0 && (
          <p className="text-xs text-muted-foreground">
            {here ? "Also at " : "At "}{menu.outsideScopeOutletCount} {menu.outsideScopeOutletCount === 1 ? "outlet" : "outlets"} outside your area.
          </p>
        )}

        <details className="text-xs">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">{itemsPhrase(menu.items.length)}</summary>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {menu.items.map((i) => (
              <li key={i.id} className="rounded-full border border-border/70 px-2 py-0.5">
                <Link href={`/meals/dishes/${i.id}`} className="text-foreground hover:underline">{i.name}</Link>
                {i.isCombo && <span className="ml-1 text-muted-foreground">combo</span>}
                {i.status !== "ACTIVE" && <span className="ml-1 text-muted-foreground">({i.status.toLowerCase()})</span>}
              </li>
            ))}
          </ul>
        </details>
      </div>
    </div>
  )
}

/** Whether its hours say it is served now. The outlet may still be closed, so this never says customers can order. */
export function servingText(o: Pick<AdminMenu["outlets"][number], "serving" | "timezone">): string {
  if (o.timezone === null) return "Local time not set up for this country"
  if (!o.serving) return ""
  const at = (iso: string) => outletTime(iso, o.timezone!)
  if (o.serving.now) return o.serving.until ? `In its hours until ${at(o.serving.until)}` : "In its hours now"
  return o.serving.nextAt ? `Next from ${at(o.serving.nextAt)}` : "No hours coming up"
}
