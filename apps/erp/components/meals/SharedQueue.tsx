import { redirect } from "next/navigation"
import Link from "next/link"
import { ListChecks, CirclePlus, Tag } from "lucide-react"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getFilterableCountries } from "@/lib/countries/filterable-countries"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { TableFilterBar } from "@/components/shared/TableFilterBar"
import { TablePagination } from "@/components/shared/TablePagination"
import { EmptyState } from "@/components/shared/EmptyState"
import { AdminPermissions } from "@repo/types/admin-app"
import {
  formatMenuPrice, type AdminAddOnList, type AdminAddOnRow, type AdminGroupList, type AdminGroupRow, type AdminLabelList, type AdminLabelRow, type CatalogueMerchant,
} from "@/types"
import { GroupCard, SharedReview } from "./GroupCard"
import { SharedVerdict } from "./SharedVerdict"
import { REVIEW_TABS, allergenText, itemsPhrase } from "./catalogue-words"

/*
 * The review queue of what items share: option groups, add-ons, or the names of
 * the menus and sections they are under. One screen for all, because the work is the same: read the words, see who is affected,
 * decide. Each card holds everything there is to judge, so there is no second
 * page to open.
 */

const PAGE_SIZE = 10

const KINDS = {
  "modifier-groups": {
    path: "/meals/options", title: "Option groups", noun: "group", icon: ListChecks,
    description: "Sizes, sides and extras. A merchant writes a group once and any of their items can use it: while one is held, every item using it is off the menu.",
  },
  "add-ons": {
    path: "/meals/add-ons", title: "Add-ons", noun: "add-on", icon: CirclePlus,
    description: "Extras a merchant prices once. While one is held, customers are not offered it; the items that use it stay on sale.",
  },
  "labels": {
    path: "/meals/names", title: "Menu names", noun: "name", icon: Tag,
    description: "The names of published menus and of sections. While one is held, customers read a general heading in its place; everything in it stays on sale.",
  },
} as const

export type QueueParams = Promise<{ page?: string; search?: string; country?: string; status?: string; merchant?: string; merchantName?: string }>

export async function SharedQueue({ kind, searchParams }: { kind: keyof typeof KINDS; searchParams: QueueParams }) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_READ)) redirect("/overview")
  const canModerate = session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_MODERATE)

  const meta = KINDS[kind]
  const { page = "1", search = "", country = "", merchant = "", merchantName = "", status } = await searchParams
  // One merchant's is a "show me everything" view, not the work queue.
  const tab = status ?? (merchant ? "all" : "FLAGGED")
  const { countries, showFilter } = await getFilterableCountries(session.scope.isGlobal)

  const filters: Record<string, string> = {
    ...(search && { search }), ...(country && { country }), ...(merchant && { merchant }),
  }
  const kept: Record<string, string> = { ...filters, ...(merchant && merchantName && { merchantName }) }
  const qs = new URLSearchParams({ ...filters, page, pageSize: String(PAGE_SIZE), ...(tab !== "all" && { reviewStatus: tab }) })
  // Uncached: a verdict is given on the words shown here.
  const result = await adminFetch<AdminGroupList | AdminAddOnList | AdminLabelList>(`/admin/v1/catalogue/${kind}?${qs}`, { cache: "no-store" }).catch(() => null)

  const tabHref = (value: string) => `${meta.path}?${new URLSearchParams({ ...kept, status: value })}`
  const cards = !result ? [] : "groups" in result
    ? result.groups.map((g) => <GroupQueueCard key={g.id} group={g} canModerate={canModerate} />)
    : "labels" in result ? result.labels.map((l) => <LabelQueueCard key={`${l.kind}:${l.id}`} label={l} canModerate={canModerate} />)
    : result.addOns.map((a) => <AddOnQueueCard key={a.id} addOn={a} canModerate={canModerate} />)
  const waiting = result?.counts ?? { flagged: 0, rejected: 0 }

  return (
    <div className="page-content animate-slide-up">
      <PageHeader icon={meta.icon} title={meta.title} description={meta.description} />

      {merchant && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm">
          <span className="text-foreground">Showing <span className="font-medium">{merchantName || "one merchant"}</span> only.</span>
          <Link href={meta.path} className="view-all-link text-xs">Clear filter</Link>
        </div>
      )}

      <div className="flex w-fit flex-wrap items-center gap-1.5 rounded-full border border-border/70 bg-muted/30 p-1">
        {REVIEW_TABS.map(({ value, label }) => (
          <Link
            key={value} href={tabHref(value)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              tab === value ? "bg-card text-foreground shadow-[var(--shadow-xs)]" : "text-muted-foreground hover:text-foreground"}`}
          >
            {label}
            {value === "FLAGGED" && waiting.flagged > 0 && ` (${waiting.flagged})`}
            {value === "MANUALLY_REJECTED" && waiting.rejected > 0 && ` (${waiting.rejected})`}
          </Link>
        ))}
      </div>

      <TableFilterBar
        searchPlaceholder={`Search ${meta.noun} or merchant…`}
        defaultSearch={search}
        {...(showFilter ? { countryOptions: countries.map((c) => ({ value: c.slug, label: c.name })), defaultCountry: country } : {})}
      />

      {!result ? (
        <div className="admin-card text-sm text-destructive">
          Couldn&apos;t load {meta.title.toLowerCase()}. Reload the page, or check that your account still has access to Meals.
        </div>
      ) : cards.length === 0 ? (
        <EmptyState
          icon={meta.icon}
          title={tab === "FLAGGED" && !search && !country ? "Nothing waiting for review" : `No ${meta.title.toLowerCase()} match these filters`}
          description={tab === "all"
            ? "Clear the search or country filter to widen the view."
            : `Your scope has ${waiting.flagged} flagged and ${waiting.rejected} sent back.`}
          {...(tab === "all" ? {} : { actionLabel: "View all", actionHref: tabHref("all") })}
        />
      ) : <div className="space-y-3">{cards}</div>}

      {result && (
        <TablePagination
          total={result.total} page={result.page} totalPages={result.totalPages} basePath={meta.path}
          params={{ ...kept, status: tab }} itemLabel={meta.title.toLowerCase()}
        />
      )}
    </div>
  )
}

function Byline({ merchant, flaggedAt }: { merchant: CatalogueMerchant; flaggedAt: string | null }) {
  return (
    <p className="text-xs text-muted-foreground">
      <Link href={`/merchants/accounts/${merchant.id}`} className="text-primary hover:underline">{merchant.legalBusinessName}</Link>
      {flaggedAt && ` · flagged ${new Date(flaggedAt).toLocaleDateString()}`}
    </p>
  )
}

function Decision({ canModerate, wide, children }: { canModerate: boolean; wide: boolean; children: React.ReactNode }) {
  if (!canModerate) return null
  return wide ? children : (
    <p className="border-t border-border/60 pt-3 text-xs text-muted-foreground">
      This reaches outlets outside your city, so a country or global admin decides it.
    </p>
  )
}

function GroupQueueCard({ group: g, canModerate }: { group: AdminGroupRow; canModerate: boolean }) {
  return (
    <article className="admin-card space-y-3">
      <Byline merchant={g.merchant} flaggedAt={g.flaggedAt} />
      <GroupCard group={g} currency={g.currency} held={g.blocksItem} />
      <p className="text-xs text-muted-foreground">
        {g.usedBy.length === 0 ? "Not used by any item." : <>Used by {itemsPhrase(g.usedBy.length)}: {g.usedBy.map((i, n) => (
          <span key={i.id}>{n > 0 && ", "}<Link href={`/meals/dishes/${i.id}`} className="text-primary hover:underline">{i.name}</Link></span>
        ))}</>}
        {" · "}<Link href={`/meals/history/modifier-groups/${g.id}`} className="text-primary hover:underline">History</Link>
      </p>
      <Decision canModerate={canModerate} wide={g.canActItemWide}>
        <SharedVerdict kind="modifier-groups" target={g} usedBy={g.usedBy.length} countryId={g.merchant.countryId} />
      </Decision>
    </article>
  )
}

function AddOnQueueCard({ addOn: a, canModerate }: { addOn: AdminAddOnRow; canModerate: boolean }) {
  return (
    <article className="admin-card space-y-3">
      <Byline merchant={a.merchant} flaggedAt={a.flaggedAt} />
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-medium text-foreground">{a.name}</h2>
          <span className="text-sm tabular-nums text-muted-foreground">{formatMenuPrice(a.priceMinor, a.currency)}</span>
          <SharedReview of={a} />
          {a.archived && <span className="badge-neutral">archived</span>}
        </div>
        {a.description && <p className="text-sm text-foreground">{a.description}</p>}
        <p className="text-xs text-muted-foreground">Allergens: {allergenText(a.allergens)}</p>
        <p className="text-xs text-muted-foreground">
          {a.groups.length === 0 ? "Not used by any group." : `Used by: ${a.groups.map((g) => g.name).join(", ")}`}
          {" · "}<Link href={`/meals/history/add-ons/${a.id}`} className="text-primary hover:underline">History</Link>
        </p>
        {a.rejectionReason && a.reviewStatus === "MANUALLY_REJECTED" && (
          <p className="whitespace-pre-line text-xs text-foreground"><span className="font-medium">Merchant was told:</span> {a.rejectionReason}</p>
        )}
      </div>
      <Decision canModerate={canModerate} wide={a.canActItemWide}>
        <SharedVerdict kind="add-ons" target={a} countryId={a.merchant.countryId} />
      </Decision>
    </article>
  )
}

function LabelQueueCard({ label: l, canModerate }: { label: AdminLabelRow; canModerate: boolean }) {
  return (
    <article className="admin-card space-y-3">
      <Byline merchant={l.merchant} flaggedAt={l.flaggedAt} />
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-medium text-foreground">{l.name}</h2>
          <span className="badge-neutral">{l.kind === "MENU" ? "Menu" : "Section"}</span>
          <SharedReview of={l} />
        </div>
        {l.description && <p className="text-sm text-foreground">{l.description}</p>}
        <p className="text-xs text-muted-foreground">
          {l.shownAs !== l.name && `Customers read “${l.shownAs}” for now. `}
          {itemsPhrase(l.itemCount)} in it, at {l.outletCount} {l.outletCount === 1 ? "outlet" : "outlets"}.
        </p>
        {l.rejectionReason && l.reviewStatus === "MANUALLY_REJECTED" && (
          <p className="whitespace-pre-line text-xs text-foreground"><span className="font-medium">Merchant was told:</span> {l.rejectionReason}</p>
        )}
      </div>
      <Decision canModerate={canModerate} wide={l.canActItemWide}>
        <SharedVerdict kind={`labels/${l.kind}`} target={l} countryId={l.merchant.countryId} />
      </Decision>
    </article>
  )
}
