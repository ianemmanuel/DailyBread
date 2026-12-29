import type { Metadata } from "next"
import { redirect, notFound } from "next/navigation"
import { BackButton } from "@/components/shared/BackButton"
import Link from "next/link"
import {
  Flag, Undo2, ImageOff, Store, ExternalLink, Ban, ShieldAlert,
} from "lucide-react"
import { adminFetch, ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { AdminPermissions } from "@repo/types/admin-app"
import { MealModerationActions } from "@/components/merchants/MealModerationActions"
import { GroupCard } from "@/components/meals/GroupCard"
import { SharedVerdict } from "@/components/meals/SharedVerdict"
import { ComboSlots } from "@/components/meals/ComboSlots"
import { ITEM_FLAG, MENU_STATUS, allergenText, changeText, localTimeText, priceRuleText } from "@/components/meals/catalogue-words"
import { outletTime } from "@/lib/merchants/outletCodes"
import { formatMenuPrice, type AdminItemDetail } from "@/types"

export const metadata: Metadata = { title: "Item" }

interface Props { params: Promise<{ menuItemId: string }> }

/**
 * One item, and the decision about it.
 *
 * Photo-led, because an item is judged on what a customer would see and half of
 * that is the image — which is exactly what a table row cannot show, and why
 * moderating from the queue was never the right shape.
 */
export default async function ItemDetailPage({ params }: Props) {
  const { menuItemId: itemId } = await params
  const session = await getAdminSession()

  // /overview, not a section this admin may also lack (every signed-in admin reaches it).
  if (!session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_READ)) redirect("/overview")
  const hasModerate = session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_MODERATE)
  const hasEnforce  = session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_ENFORCE)

  let item: AdminItemDetail
  try {
    // Uncached: a decision made here is on the version shown (the actions send it back).
    item = await adminFetch<AdminItemDetail>(`/admin/v1/catalogue/items/${encodeURIComponent(itemId)}`, { cache: "no-store" })
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }

  const price = (minor: number) => formatMenuPrice(minor, item.currency)
  // Every action on this page changes the item at every outlet. The server
  // says whether this admin may do that (canActItemWide) and refuses it
  // otherwise; the page only stops offering what would be refused.
  const canModerate = hasModerate && item.canActItemWide
  const menuStatus  = MENU_STATUS[item.status]
  const canEnforce  = hasEnforce && item.canActItemWide
  const reach = item.outletCount === 1 ? "1 outlet" : `${item.outletCount} outlets`

  return (
    <div className="page-content animate-slide-up">
      <div>
        <BackButton href="/meals/dishes">Back to items</BackButton>
        <p className="mt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.isCombo ? "Combo" : "Item"}</p>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">{item.name}</h1>
          <span className={menuStatus.badge}>{menuStatus.label}</span>
        </div>
        <p className="text-sm text-muted-foreground">
          By{" "}
          <Link href={`/merchants/accounts/${item.merchant.id}`} className="text-primary hover:underline">
            {item.merchant.legalBusinessName}
          </Link>
          {` · sold at ${item.outletCount} ${item.outletCount === 1 ? "outlet" : "outlets"}`}
          {` · ${item.type?.name ?? "No type yet"}`}
          {item.section && ` · ${item.section.name}`}
          {item.prepTimeMinutes != null && ` · ${item.prepTimeMinutes} min to prepare`}
        </p>
        <Link href={`/meals/history/items/${item.id}`} className="text-xs text-primary hover:underline">History</Link>
        {menuStatus.hint && <p className="mt-1 text-xs text-muted-foreground">{menuStatus.hint}</p>}
      </div>

      {/* Evidence left, decision right — never a scroll apart. */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4">
          <div className="admin-card overflow-hidden p-0">
            <div className="relative aspect-[16/9] w-full bg-muted">
              {item.mainImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- public derivative
                <img src={item.mainImageUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-muted-foreground">
                  <ImageOff className="h-5 w-5" />
                  <span className="text-xs">No photo</span>
                </div>
              )}
            </div>

            {item.images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto border-b border-border/70 p-3">
                {item.images.slice(1).map((img) => (
                  <div key={img.id} className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                    {img.url ? (
                      // eslint-disable-next-line @next/next/no-img-element -- public derivative
                      <img src={img.url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <ImageOff className="h-3.5 w-3.5" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-4 p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="font-display text-lg font-semibold text-foreground">{item.name}</h2>
                <span className="font-display text-lg font-semibold tabular-nums text-foreground">
                  {price(item.basePriceMinor)}
                </span>
              </div>

              {item.pendingChange && (
                <p className="text-xs text-muted-foreground">
                  Scheduled by the merchant: {changeText(item.pendingChange, item.currency)} on {localTimeText(item.pendingChange)}.
                </p>
              )}

              {item.description && (
                <p className="whitespace-pre-line break-words text-sm text-foreground">{item.description}</p>
              )}

              {(item.cuisines.length > 0 || item.dietaryTags.length > 0 || item.portionSize) && (
                <div className="flex flex-wrap gap-1.5">
                  {item.portionSize && <span className="badge-neutral">{item.portionSize}</span>}
                  {item.cuisines.map((c) => <span key={c.id} className="badge-neutral">{c.name}</span>)}
                  {item.dietaryTags.map((d) => (
                    <span
                      key={d.id}
                      className="rounded-full border border-success/30 bg-success-bg px-2.5 py-0.5 text-xs font-medium text-success"
                    >
                      {d.name}
                    </span>
                  ))}
                </div>
              )}

              <dl className="space-y-1.5 border-t border-border/60 pt-3 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Ingredients</dt>
                  <dd className="whitespace-pre-line text-foreground">{item.ingredients ?? "Not given"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Allergens, for the item and its own choices</dt>
                  <dd className="text-foreground">{allergenText(item.allergens)}</dd>
                </div>
              </dl>
            </div>
          </div>

          {item.isCombo && <div className="admin-card"><ComboSlots slots={item.slots} currency={item.currency} /></div>}

          {item.groups.length > 0 && (
            <div className="admin-card space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-foreground">What a customer can choose</h2>
                <span className="text-xs text-muted-foreground">Prices are added to the item&apos;s</span>
              </div>
              {item.groups.map((g) => (
                <GroupCard key={g.id} group={g} currency={item.currency} held={g.blocksItem}>
                  {g.usedByCount > 1 && (
                    <p className="text-xs text-muted-foreground">
                      Shared with {g.usedByCount - 1} other {g.usedByCount === 2 ? "item" : "items"}
                    </p>
                  )}
                  {canModerate && <SharedVerdict kind="modifier-groups" target={g} usedBy={g.usedByCount} countryId={item.merchant.countryId} />}
                </GroupCard>
              ))}
            </div>
          )}

          <div className="admin-card space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">
                Sold at {item.outletCount} {item.outletCount === 1 ? "outlet" : "outlets"}
              </h2>
              <span className="text-xs text-muted-foreground">Each is a listing — act on one outlet from its listing</span>
            </div>
            {item.outsideScopeOutletCount > 0 && (
              <p className="text-xs text-muted-foreground">
                Also listed at {item.outsideScopeOutletCount}{" "}
                {item.outsideScopeOutletCount === 1 ? "outlet" : "outlets"} outside your area.
              </p>
            )}
            {item.outlets.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Not sold at any location right now, so no customer can see it.
              </p>
            ) : (
              <ul className="space-y-2">
                {item.outlets.map((o) => (
                  <li
                    key={o.offeringId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 px-4 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <Store className="h-3.5 w-3.5 shrink-0" />
                        {o.outletName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {o.outletCity ? `${o.outletCity} · ` : ""}{o.outletAddress}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-x-3">
                        <Link href={`/meals/listings/${o.offeringId}`} className="text-xs font-medium text-primary hover:underline">
                          View listing →
                        </Link>
                        <Link href={`/outlets/${o.outletId}`} className="text-xs font-medium text-muted-foreground hover:text-primary hover:underline">
                          View outlet →
                        </Link>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {/* The outlet's own state, read-only — an item hidden
                          because of where it is sold is a different problem
                          from one hidden for itself, and is fixed elsewhere. */}
                      {o.outletStatus !== "ACTIVE" && (
                        <span className="badge-danger">outlet {o.outletStatus.toLowerCase().replaceAll("_", " ")}</span>
                      )}
                      {o.outletClearance !== "CLEARED" && (
                        <span className="badge-warning">outlet not cleared</span>
                      )}
                      {(o.outletReviewStatus === "FLAGGED" || o.outletReviewStatus === "MANUALLY_REJECTED") && (
                        <span className="badge-warning">outlet under review</span>
                      )}
                      {o.adminStatus !== "ACTIVE" && (
                        <span className="badge-danger">{o.adminStatus.toLowerCase()} here</span>
                      )}
                      {o.adminHiddenAt && <span className="badge-warning">hidden here</span>}
                      {o.price.mode !== "INHERITED" && (
                        <span className="text-xs tabular-nums text-foreground" title={priceRuleText(o.price, item.currency) ?? undefined}>
                          {price(o.listPriceMinor)}
                        </span>
                      )}
                      <span className={o.isAvailable ? "badge-success" : "badge-warning"}>
                        {o.isAvailable ? "Available" : o.soldOutUntil ? `Sold out until ${outletTime(o.soldOutUntil, "UTC")} UTC` : "Sold out"}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="admin-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">Item-wide decision</h2>
              <span className={item.adminStatus === "ACTIVE" ? "badge-success" : "badge-danger"}>
                {item.adminStatus.toLowerCase()}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Applies to this item at every outlet that sells it ({reach}). To act on one outlet only, open its
              listing under “Listings at outlets”.
            </p>
            {(hasModerate || hasEnforce) && !item.canActItemWide ? (
              <p className="text-sm text-muted-foreground">
                Item-wide decisions reach outlets outside your city, so a country or global admin makes them. You
                can hide or suspend the listings in your city from their own pages.
              </p>
            ) : (
              <MealModerationActions
                item={item}
                canModerate={canModerate}
                canEnforce={canEnforce}
              />
            )}
          </div>

          {item.flagReasons.length > 0 && (
            <div className="rounded-2xl border border-warning/30 bg-warning-bg px-5 py-4">
              <div className="flex items-center gap-2">
                <Flag className="h-4 w-4 shrink-0 text-warning" />
                <p className="text-sm font-semibold text-foreground">
                  {item.flagReasons.length === 1 ? "1 finding" : `${item.flagReasons.length} findings`}
                </p>
              </div>
              <ul className="mt-2 space-y-1.5">
                {item.flagReasons.map((r) => (
                  <li key={r} className="flex gap-2 text-sm text-foreground">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-warning" />
                    <span>Inappropriate content in {ITEM_FLAG[r]?.long ?? r}</span>
                  </li>
                ))}
              </ul>
              {item.flaggedAt && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Detected {new Date(item.flaggedAt).toLocaleDateString()}
                </p>
              )}
            </div>
          )}

          {item.rejectionReason && (
            <div className="rounded-2xl border border-destructive/30 bg-destructive-bg px-5 py-4">
              <div className="flex items-center gap-2">
                <Undo2 className="h-4 w-4 shrink-0 text-destructive" />
                <p className="text-sm font-semibold text-destructive">What the merchant was told</p>
              </div>
              <p className="mt-1 whitespace-pre-line text-sm text-foreground">{item.rejectionReason}</p>
            </div>
          )}

          {item.adminStatus === "SUSPENDED" && (
            <div className="rounded-2xl border border-warning/30 bg-warning-bg px-5 py-4">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0 text-warning" />
                <p className="text-sm font-semibold text-warning">Suspended</p>
              </div>
              <p className="mt-0.5 text-sm text-foreground">
                Off the marketplace at every location. The merchant can still edit it.
              </p>
            </div>
          )}

          {item.adminStatus === "BANNED" && (
            <div className="rounded-2xl border border-destructive/30 bg-destructive-bg px-5 py-4">
              <div className="flex items-center gap-2">
                <Ban className="h-4 w-4 shrink-0 text-destructive" />
                <p className="text-sm font-semibold text-destructive">Banned</p>
              </div>
              <p className="mt-0.5 text-sm text-foreground">
                Removed permanently, and the merchant cannot edit it.
              </p>
            </div>
          )}

          <div className="admin-card space-y-2">
            <h2 className="text-sm font-semibold text-foreground">Merchant</h2>
            <p className="text-sm text-foreground">{item.merchant.legalBusinessName}</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <Link
                href={`/merchants/accounts/${item.merchant.id}`}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
              >
                Open the merchant account
                <ExternalLink className="h-3 w-3" />
              </Link>
              <Link
                href={`/meals/dishes?merchant=${item.merchant.id}&merchantName=${encodeURIComponent(item.merchant.legalBusinessName)}&status=all`}
                className="text-xs font-medium text-primary hover:underline"
              >
                All their items →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
