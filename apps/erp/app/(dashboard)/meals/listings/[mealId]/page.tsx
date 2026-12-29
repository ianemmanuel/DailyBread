import type { Metadata } from "next"
import { redirect, notFound } from "next/navigation"
import { BackButton } from "@/components/shared/BackButton"
import Link from "next/link"
import { CheckCircle2, CircleAlert, ArrowUpRight, Lock } from "lucide-react"
import { adminFetch, ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { AdminPermissions } from "@repo/types/admin-app"
import { REASON_ACTION_LABEL } from "@repo/types/enums"
import {
  ACTIVITY_LABEL, BLOCKER_LABEL, CONTROL_ACTION_LABEL, merchantStateOf, platformStatesOf,
} from "@/components/merchants/listings/listing-labels"
import { ListingControls } from "@/components/merchants/listings/ListingControls"
import { RelationCard } from "@/components/meals/RelationCard"
import { ListingGallery } from "@/components/meals/ListingGallery"
import { EscalationResolveButton } from "@/components/meals/EscalationResolveButton"
import { GroupCard } from "@/components/meals/GroupCard"
import { ComboSlots } from "@/components/meals/ComboSlots"
import { allergenText, priceRuleText } from "@/components/meals/catalogue-words"
import { outletTime } from "@/lib/merchants/outletCodes"
import { formatMenuPrice, type AdminOfferingDetail } from "@/types"

export const metadata: Metadata = { title: "Listing" }

interface Props { params: Promise<{ mealId: string }> }

function when(value: string | null): string {
  return value ? new Date(value).toLocaleString() : "—"
}

/** One label/value row in a dense ERP list. */
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right text-foreground">{children}</dd>
    </div>
  )
}

function SectionTitle({ children, hint }: { children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-sm font-semibold text-foreground">{children}</h2>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  )
}

/**
 * One listing — one item sold at one outlet — as an ERP workspace:
 *
 *   what it is and what the customer sees  (left: photos, words, price, options)
 *   where it exists                        (the Item / Outlet / Merchant strip)
 *   its marketplace state and what to do   (right: visibility, controls, escalation)
 *   what happened                          (right: timeline and control history)
 *
 * Everything is the server's answer; the only writes are the platform's own
 * marketplace controls. Merchant content is read-only here.
 */
export default async function MealListingDetailPage({ params }: Props) {
  const { mealId } = await params
  const session = await getAdminSession()
  // /overview, not a section this admin may also lack (every signed-in admin reaches it).
  if (!session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_READ)) redirect("/overview")
  const canModerate = session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_MODERATE)
  const canEnforce  = session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_ENFORCE)

  let listing: AdminOfferingDetail
  try {
    listing = await adminFetch<AdminOfferingDetail>(`/admin/v1/catalogue/offerings/${encodeURIComponent(mealId)}`, { cache: "no-store" })
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }

  const { item, outlet, definition } = listing
  const price          = (minor: number) => formatMenuPrice(minor, listing.currency)
  const merchantState    = merchantStateOf(listing)
  const platformStates = platformStatesOf(listing)
  const merchantName     = listing.merchant.displayName ?? listing.merchant.legalBusinessName
  const esc            = listing.escalation.latest
  const outletIssues   = [
    outlet.deletedAt                     && "Outlet deleted",
    // Whether customers can be offered the outlet is the server's answer; why
    // not is on the outlet's own page.
    !outlet.isTrading                     && "Outlet is not trading",
    outlet.isTrading && !outlet.isOpenNow && "Outlet is closed right now",
  ].filter((x): x is string => !!x)

  return (
    <div className="page-content animate-slide-up">
      {/* ── What is this? ─────────────────────────────────────────── */}
      <div>
        <BackButton href="/meals/listings">Back to listings</BackButton>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Listing</p>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
              {item.name} <span className="text-muted-foreground">— {outlet.name}</span>
            </h1>
            <p className="text-sm text-muted-foreground">
              {outlet.cityName ?? "Unknown city"}, {listing.country.name} · by {merchantName}
            </p>
            <Link href={`/meals/history/offerings/${mealId}`} className="text-xs text-primary hover:underline">History</Link>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={merchantState.badge}>{merchantState.label}</span>
            {platformStates.map((p) => <span key={p.label} className={p.badge}>{p.label}</span>)}
            {esc?.status === "PENDING" && <span className="badge-warning">Escalated</span>}
          </div>
        </div>
      </div>

      {/* ── Where does it exist? ──────────────────────────────────── */}
      <div className="grid gap-3 md:grid-cols-3">
        <RelationCard
          kind="item"
          title={item.name}
          subtitle={`Sold at ${listing.itemOutletCount} ${listing.itemOutletCount === 1 ? "outlet" : "outlets"}`}
          imageUrl={item.mainImageUrl}
          href={`/meals/dishes/${item.id}`}
          linkLabel="View item"
        />
        <RelationCard
          kind="outlet"
          title={outlet.name}
          subtitle={[outlet.cityName, listing.country.name].filter(Boolean).join(" · ")}
          href={`/outlets/${outlet.id}`}
          linkLabel="View outlet"
        />
        <RelationCard
          kind="merchant"
          title={merchantName}
          subtitle={listing.merchant.displayName && listing.merchant.displayName !== listing.merchant.legalBusinessName
            ? listing.merchant.legalBusinessName : null}
          href={`/merchants/accounts/${listing.merchant.id}`}
          linkLabel="View merchant"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start">
        {/* ── What does the customer see? ─────────────────────────── */}
        <section className="admin-card space-y-5">
          <SectionTitle hint={<span className="inline-flex items-center gap-1"><Lock className="h-3 w-3" /> Managed by the merchant</span>}>
            What the customer sees
          </SectionTitle>

          {definition ? (
            <>
              <div className="grid gap-5 md:grid-cols-2">
                <ListingGallery images={definition.images} name={item.name} />
                <div className="min-w-0 space-y-3">
                  <div>
                    <p className="font-display text-lg font-semibold text-foreground">{item.name}</p>
                    <p className="text-lg font-semibold tabular-nums text-foreground">
                      {price(listing.listPriceMinor)}
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        {listing.price.mode === "INHERITED" ? "the item's price"
                          : `${priceRuleText(listing.price, listing.currency)} · item ${price(definition.basePriceMinor)}`}
                      </span>
                    </p>
                  </div>
                  {definition.description ? (
                    <p className="whitespace-pre-line break-words text-sm leading-relaxed text-foreground">{definition.description}</p>
                  ) : (
                    <p className="text-sm text-muted-foreground">No description.</p>
                  )}
                  {(definition.cuisines.length > 0 || definition.dietaryTags.length > 0 || definition.portionSize) && (
                    <div className="flex flex-wrap gap-1.5">
                      {definition.portionSize && <span className="badge-neutral">{definition.portionSize}</span>}
                      {definition.cuisines.map((c) => <span key={c.id} className="badge-neutral">{c.name}</span>)}
                      {definition.dietaryTags.map((d) => (
                        <span key={d.id} className="rounded-full border border-success/30 bg-success-bg px-2.5 py-0.5 text-xs font-medium text-success">
                          {d.name}
                        </span>
                      ))}
                    </div>
                  )}
                  <dl className="divide-y divide-border/60 border-t border-border/60">
                    <Row label="Type">{definition.type?.name ?? "Not set"}</Row>
                    <Row label="Menu section">{definition.section?.name ?? "Unsectioned"}</Row>
                    <Row label="Prep time">{definition.prepTimeMinutes != null ? `${definition.prepTimeMinutes} min` : "Not stated"}</Row>
                    <Row label="Ingredients">{definition.ingredients ?? "Not given"}</Row>
                    <Row label="Allergens">{allergenText(definition.allergens)}</Row>
                  </dl>
                  <p className="text-xs text-muted-foreground">List price before any offer or tax.</p>
                </div>
              </div>

              {definition.isCombo && (
                <div className="border-t border-border/70 pt-4"><ComboSlots slots={definition.slots} currency={listing.currency} /></div>
              )}

              {!definition.isCombo && <div className="space-y-3 border-t border-border/70 pt-4">
                <SectionTitle hint={definition.groups.length > 0 ? "Prices are added to the item's" : undefined}>Options</SectionTitle>
                {definition.groups.length === 0 ? (
                  <p className="text-sm text-muted-foreground">This item has no options.</p>
                ) : definition.groups.map((g) => (
                  <GroupCard key={g.id} group={g} currency={listing.currency} held={g.reviewStatus === "FLAGGED" || g.reviewStatus === "MANUALLY_REJECTED"} />
                ))}
              </div>}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              The merchant deleted this item, so it is sold nowhere. What was decided about it is kept on the right.
            </p>
          )}

          <p className="border-t border-border/70 pt-3 text-xs text-muted-foreground">
            Content review and item-wide actions (country and global admins) are on the{" "}
            <Link href={`/meals/dishes/${item.id}`} className="text-primary hover:underline">item page</Link>.
          </p>
        </section>

        <div className="space-y-4">
          {/* ── Marketplace state + what I can do ─────────────────── */}
          <section className="admin-card space-y-4">
            <SectionTitle>Marketplace</SectionTitle>

            {listing.listable && outletIssues.length === 0 ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-success/30 bg-success-bg px-3 py-2.5 text-sm text-foreground">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>
                  Nothing on the listing, its item or its outlet keeps it off the marketplace.
                  {!listing.isAvailable && " It is sold out, so customers see it greyed out and cannot order it."}
                </span>
              </div>
            ) : (
              <div className="space-y-1.5 rounded-xl border border-warning/30 bg-warning-bg px-3 py-2.5">
                <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <CircleAlert className="h-4 w-4 shrink-0 text-warning" />
                  Customers cannot see this listing
                </p>
                <ul className="space-y-0.5 pl-6 text-sm text-foreground">
                  {listing.blockers.map((b) => <li key={b} className="list-disc">{BLOCKER_LABEL[b]}</li>)}
                  {outletIssues.map((i) => <li key={i} className="list-disc">{i} <span className="text-xs text-muted-foreground">(fixed on the outlet)</span></li>)}
                </ul>
              </div>
            )}

            <dl className="divide-y divide-border/60">
              <Row label="Merchant availability"><span className={merchantState.badge}>{merchantState.label}</span></Row>
              {listing.soldOutUntil && <Row label="Back on sale">{outletTime(listing.soldOutUntil, "UTC")} UTC</Row>}
              <Row label="Visibility">
                {listing.adminHiddenAt ? <>Hidden <span className="text-xs text-muted-foreground">since {when(listing.adminHiddenAt)}</span></> : "Visible"}
              </Row>
              <Row label="Suspension">
                {listing.adminStatus === "SUSPENDED"
                  ? <>Suspended <span className="text-xs text-muted-foreground">since {when(listing.adminSuspendedAt)}</span></>
                  : "None"}
              </Row>
              <Row label="Item review">{item.reviewStatus.toLowerCase().replaceAll("_", " ")}</Row>
              <Row label="Item status">{item.adminStatus.toLowerCase()}</Row>
            </dl>

            <div className="border-t border-border/70 pt-4">
              {canModerate || canEnforce ? (
                <ListingControls
                  canModerate={canModerate}
                  canEnforce={canEnforce}
                  offeringId={listing.id}
                  countryId={listing.country.id}
                  canEscalate={listing.escalation.canEscalate}
                  pendingEscalation={esc?.status === "PENDING" ? { assignedTo: esc.assignedTo.name, createdAt: esc.createdAt } : null}
                  itemName={item.name}
                  outletName={outlet.name}
                  adminStatus={listing.adminStatus}
                  hidden={!!listing.adminHiddenAt}
                  removed={!!listing.removedAt}
                />
              ) : (
                <p className="text-sm text-muted-foreground">You can view this listing but not change its marketplace state.</p>
              )}
            </div>
          </section>

          {/* ── Escalation ─────────────────────────────────────────── */}
          {esc ? (
            <section className={`admin-card space-y-3 ${esc.status === "PENDING" ? "border-warning/40" : ""}`}>
              <SectionTitle hint={<span className={esc.status === "PENDING" ? "badge-warning" : "badge-neutral"}>{esc.status === "PENDING" ? "Open" : "Resolved"}</span>}>
                <span className="inline-flex items-center gap-1.5"><ArrowUpRight className="h-4 w-4 text-muted-foreground" /> Escalation</span>
              </SectionTitle>
              <p className="whitespace-pre-line text-sm text-foreground">{esc.note}</p>
              <dl className="divide-y divide-border/60">
                <Row label="Raised by">
                  {esc.createdBy.name}<span className="text-xs text-muted-foreground"> · {esc.countryName}</span>
                </Row>
                <Row label="Sent to">{esc.assignedTo.name}</Row>
                {esc.requestedAction && <Row label="Suggested action">{REASON_ACTION_LABEL[esc.requestedAction]}</Row>}
                <Row label="Raised">{when(esc.createdAt)}</Row>
                {esc.status === "RESOLVED" && (
                  <Row label="Resolved">{esc.resolvedBy?.name ?? "—"} <span className="text-xs text-muted-foreground">· {when(esc.resolvedAt)}</span></Row>
                )}
              </dl>
              {esc.resolutionNote && (
                <p className="rounded-lg bg-muted/40 px-3 py-2 text-xs text-foreground">{esc.resolutionNote}</p>
              )}
              {esc.status === "PENDING" && canModerate && esc.canResolve && (
                <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-3">
                  <span className="text-xs text-muted-foreground">Act on the listing first; resolving changes nothing on it.</span>
                  <EscalationResolveButton id={esc.id} itemName={item.name} />
                </div>
              )}
            </section>
          ) : (
            <p className="px-1 text-xs text-muted-foreground">No escalation on this listing.</p>
          )}

          {/* ── What happened? ─────────────────────────────────────── */}
          <section className="admin-card space-y-4">
            <SectionTitle>Timeline</SectionTitle>
            <dl className="divide-y divide-border/60">
              <Row label="Listed at this outlet">{when(listing.createdAt)}</Row>
              <Row label="Listing last changed by merchant">{when(listing.merchantUpdatedAt)}</Row>
              {definition && <Row label="Item created">{when(definition.createdAt)}</Row>}
              {listing.removedAt && <Row label="Removed from this outlet">{when(listing.removedAt)}</Row>}
            </dl>

            <div className="space-y-2 border-t border-border/70 pt-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Platform actions</p>
              {listing.decisions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No platform action has been taken on this listing.</p>
              ) : (
                <ol className="space-y-3">
                  {listing.decisions.map((h) => (
                    <li key={h.id} className="relative border-l-2 border-border/70 pl-3 text-sm">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-medium text-foreground">{CONTROL_ACTION_LABEL[h.action] ?? h.action}</span>
                        <span className="text-xs text-muted-foreground">{when(h.createdAt)}</span>
                      </div>
                      {h.by && <p className="text-xs text-muted-foreground">by {h.by}</p>}
                      {h.reason.label && (
                        <p className="mt-0.5 text-foreground">
                          {h.reason.label}
                          {h.reason.isOther && <span className="badge-warning ml-1.5">exception</span>}
                        </p>
                      )}
                      {h.reason.merchantMessage && <p className="text-xs text-muted-foreground">Merchant read: {h.reason.merchantMessage}</p>}
                      {h.reason.legacyText && <p className="whitespace-pre-line text-foreground">{h.reason.legacyText}</p>}
                      {h.reason.internalNote && <p className="text-xs text-muted-foreground">Internal note: {h.reason.internalNote}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {listing.activity.length > 0 && (
              <div className="space-y-2 border-t border-border/70 pt-4">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Merchant&apos;s changes</p>
                <ul className="space-y-1.5">
                  {listing.activity.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                      <span className="text-foreground">
                        {ACTIVITY_LABEL[a.action] ?? a.action}
                        {a.by && <span className="text-xs text-muted-foreground"> by {a.by}</span>}
                      </span>
                      <span className="text-xs text-muted-foreground">{when(a.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
