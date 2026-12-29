import { MenuItemCard } from "./MenuItemCard"
import { MenuSectionRail } from "./MenuSectionRail"
import type { Storefront, StorefrontMenu } from "@repo/types/customer-app"
import { formatWhen } from "@/lib/format/when"

/*
 * The menu.
 *
 * A Server Component that renders the whole menu in one pass — sections in the
 * order the merchant arranged them, dishes in the order they placed them inside
 * each. That ordering is authored, never alphabetical, which is the whole
 * reason MenuSection.position and MenuItem.position exist; rendering it any
 * other way would quietly discard a decision the merchant made.
 *
 * No tabs and no lazy loading of sections. A menu is read by scrolling, the
 * whole thing is one request, and anchor links are free — so the rail scrolls
 * rather than swapping content, and every section is on the page for search and
 * for ctrl-F.
 */
export function StoreMenu({ store }: { store: Storefront }) {
  const sections = store.sections.filter((section) => section.items.length > 0)

  if (sections.length === 0) {
    return (
      <div className="surface px-6 py-12 text-center">
        <p className="font-medium text-foreground">This menu is empty right now</p>
        <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">
          There is nothing on sale here at the moment. Try another restaurant, or check back later.
        </p>
      </div>
    )
  }

  const closed = !store.isAcceptingOrders

  return (
    <div className="space-y-8">
      {store.menus.length > 0 && <ServingTimes menus={store.menus} timeZone={store.city.timezone} />}

      {/* Only when there is something to navigate between. */}
      {sections.length > 1 && <MenuSectionRail sections={sections} />}

      {sections.map((section) => (
        <section key={section.id} id={`section-${section.id}`} className="scroll-mt-32 space-y-3">
          <h2 className="heading-lg text-foreground">{section.name}</h2>

          {/* Two columns from lg. A menu list is read down, so one column on a
              phone and a tablet; a third column would make the rows too narrow
              for a dish name plus its description. */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {section.items.map((item) => (
              <MenuItemCard
                key={item.id}
                item={item}
                currency={store.currency}
                timeZone={store.city.timezone}
                disabled={closed}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

/** The outlet's published menus and when each is served. The dishes are not split by
 *  menu: one may be on several, and each says when it can be had. */
function ServingTimes({ menus, timeZone }: { menus: StorefrontMenu[]; timeZone: string }) {
  return (
    <ul aria-label="Menus" className="grid gap-3 sm:grid-cols-2">
      {menus.map((menu) => (
        <li key={menu.id} className="surface flex items-start justify-between gap-3 px-4 py-3">
          <span className="min-w-0">
            <span className="block break-words font-medium text-foreground">{menu.name}</span>
            {menu.description && <span className="clamp-2 text-sm text-muted-foreground">{menu.description}</span>}
          </span>
          <span className={`chip shrink-0 ${menu.isServing ? "bg-success-bg text-success" : "bg-muted text-muted-foreground"}`}>
            {menu.isServing
              ? menu.servedUntil ? `Until ${formatWhen(menu.servedUntil, timeZone)}` : "Serving now"
              : menu.nextServedAt ? `From ${formatWhen(menu.nextServedAt, timeZone)}` : "Not served now"}
          </span>
        </li>
      ))}
    </ul>
  )
}
