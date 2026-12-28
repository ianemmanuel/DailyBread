import Link from "next/link"
import { BookOpen } from "lucide-react"
import { MenuFacts } from "@/components/meals/MenuFacts"
import type { AdminMenuList } from "@/types"

/**
 * The merchant's menus served at one outlet: read only. A menu is the merchant's
 * own arrangement of items the ERP moderates one by one, so there is nothing to
 * decide here. `list` is null when the read failed, which is never "no menus".
 */
export function OutletMenusPanel({ list, outletId }: { list: AdminMenuList | null; outletId: string }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="mb-3 flex items-center gap-2">
        <BookOpen className="size-4 text-muted-foreground" aria-hidden />
        <h2 className="text-sm font-semibold text-foreground">Menus</h2>
        <span className="text-xs text-muted-foreground">· set by the merchant, view only</span>
      </div>

      {list === null ? (
        <p role="alert" className="text-sm text-destructive">Couldn&apos;t load this outlet&apos;s menus. The request failed: this is not an empty list.</p>
      ) : list.menus.length === 0 ? (
        <p className="text-sm text-muted-foreground">The merchant has no menu for this outlet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {list.menus.map((menu) => (
            <li key={menu.id} className="py-3">
              <MenuFacts menu={{ ...menu, outlets: menu.outlets.filter((o) => o.id === outletId) }} here />
            </li>
          ))}
        </ul>
      )}
      {list && list.total > list.menus.length && (
        <Link href={`/meals/menus?outlet=${outletId}`} className="view-all-link text-xs">All {list.total} menus</Link>
      )}
    </section>
  )
}
