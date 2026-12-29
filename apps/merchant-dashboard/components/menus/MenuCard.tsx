import Link from "next/link"
import { CalendarClock, ImageOff, MapPin, UtensilsCrossed } from "lucide-react"
import { describeSchedule, MENU_STATUS } from "@/lib/menu/schedule"
import { needsAttention } from "@/components/meals/ReviewNote"
import type { MerchantMenu } from "@/lib/queries/menus"

/** One menu in the list. The picture is contained in a fixed frame, never
 *  cropped: a logo's edges are part of the logo. */
export function MenuCard({ menu }: { menu: MerchantMenu }) {
  return (
    <Link href={`/menus/${menu.id}`} className="dash-card group flex min-w-0 items-center gap-4 p-4 transition-shadow hover:shadow-md">
      <div className="relative size-20 shrink-0 overflow-hidden rounded-xl border border-border bg-muted">
        {menu.image?.url
          // eslint-disable-next-line @next/next/no-img-element -- public master
          ? <img src={menu.image.url} alt="" loading="lazy" className="absolute inset-0 size-full object-contain p-1" />
          : <ImageOff aria-hidden className="absolute inset-0 m-auto size-5 text-muted-foreground" />}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span className="truncate group-hover:underline">{menu.name}</span>
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{MENU_STATUS[menu.status].label}</span>
        </h3>
        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{describeSchedule(menu.schedule)}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          <span className="inline-flex min-w-0 items-center gap-1"><MapPin aria-hidden className="size-3 shrink-0" /><span className="truncate">
            {menu.outlets.length === 0 ? "No location yet" : menu.outlets.length === 1 ? menu.outlets[0]!.name : `${menu.outlets.length} locations`}
          </span></span>
          <span className="inline-flex items-center gap-1"><UtensilsCrossed aria-hidden className="size-3" />{menu.items.length} item{menu.items.length === 1 ? "" : "s"}</span>
          {needsAttention(menu.reviewStatus) && <span className="font-medium text-warning">{menu.reviewStatus === "FLAGGED" ? "Name in review" : "Name needs changes"}</span>}
          {menu.pendingChange && <span className="inline-flex items-center gap-1"><CalendarClock aria-hidden className="size-3" />Change scheduled</span>}
        </p>
      </div>
    </Link>
  )
}
