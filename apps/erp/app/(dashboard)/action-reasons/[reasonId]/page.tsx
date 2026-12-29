import type { Metadata } from "next"
import { redirect, notFound } from "next/navigation"
import { BackButton } from "@/components/shared/BackButton"
import Link from "next/link"
import { Globe2, MapPin, MessageSquareQuote, ArrowRight } from "lucide-react"
import { adminFetch, ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { mayReadReasons } from "@/lib/reasons"
import { REASON_ACTION_LABEL, ReasonActions, type ReasonAction } from "@repo/types/enums"
import { ReasonForm } from "@/components/reasons/ReasonForm"
import type { ReasonDetail } from "@/types"

export const metadata: Metadata = { title: "Action Reason" }

const LISTING_ACTIONS: ReasonAction[] = [ReasonActions.LISTING_HIDE, ReasonActions.LISTING_SUSPEND]
const REVIEW_ACTIONS: ReasonAction[] = [
  ReasonActions.MERCHANT_REJECT, ReasonActions.MERCHANT_NEEDS_REVISION, ReasonActions.OUTLET_REJECT, ReasonActions.OUTLET_NEEDS_REVISION,
]

/**
 * One Action Reason: what admins pick, what the merchant reads, which actions
 * it can justify, and how it relates to its platform reason or country
 * versions. Editing is the same sheet the list uses; the system identifier is
 * shown last, read-only.
 */
export default async function ActionReasonDetailPage({ params }: { params: Promise<{ reasonId: string }> }) {
  const { reasonId } = await params
  const session = await getAdminSession()
  if (!mayReadReasons(session.permissions)) redirect("/overview")

  let reason: ReasonDetail
  try {
    reason = await adminFetch<ReasonDetail>(`/admin/v1/action-reasons/${encodeURIComponent(reasonId)}`, { cache: "no-store" })
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }

  const listing = reason.appliesTo.filter((a) => LISTING_ACTIONS.includes(a))
  const reviews = reason.appliesTo.filter((a) => REVIEW_ACTIONS.includes(a))
  const dish    = reason.appliesTo.filter((a) => !LISTING_ACTIONS.includes(a) && !REVIEW_ACTIONS.includes(a))

  return (
    <div className="page-content animate-slide-up">
      <div>
        <BackButton href="/action-reasons">Back to action reasons</BackButton>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Action reason</p>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
              {reason.label}
              {!reason.isActive && <span className="badge-neutral ml-2 align-middle text-xs font-normal">Inactive</span>}
            </h1>
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
              {reason.countryName ? <MapPin className="h-3.5 w-3.5" /> : <Globe2 className="h-3.5 w-3.5" />}
              {reason.countryName
                ? reason.replacesPlatformId
                  ? `Country version — replaces the platform reason in ${reason.countryName}`
                  : `${reason.countryName} only`
                : "Available platform-wide"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {reason.canAddCountryVersion && reason.canCreateCountry && (
              <ReasonForm mode="override" authorableActions={reason.authorableActions} base={reason} countryId={reason.canCreateCountry.id} countryName={reason.canCreateCountry.name} />
            )}
            {reason.canManage && <ReasonForm mode="edit" authorableActions={reason.authorableActions} reason={reason} />}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4">
          <section className="admin-card space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <MessageSquareQuote className="h-4 w-4 text-muted-foreground" />
              What the merchant reads
            </h2>
            {reason.merchantMessage ? (
              <blockquote className="rounded-xl border-l-2 border-primary/50 bg-muted/30 px-4 py-3 text-sm leading-relaxed text-foreground">
                {reason.merchantMessage}
              </blockquote>
            ) : (
              <p className="text-sm text-destructive">No explanation is set, so this reason cannot be used until one is added.</p>
            )}
            <p className="text-xs text-muted-foreground">
              Used as written whenever an admin chooses this reason. Only a reviewer of an application may write their own words instead.
            </p>
          </section>

          <section className="admin-card space-y-4">
            <h2 className="text-sm font-semibold text-foreground">Can justify</h2>
            {reason.appliesTo.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing that takes a reason today, so it is not offered anywhere.</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  { title: "One listing", items: listing },
                  { title: "The whole item", items: dish },
                  { title: "Applications", items: reviews },
                ].map((g) => (
                  <div key={g.title} className="space-y-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{g.title}</p>
                    {g.items.length === 0 ? (
                      <p className="text-xs text-muted-foreground">—</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {g.items.map((a) => (
                          <span key={a} className="rounded-md border border-border/80 bg-muted/40 px-2 py-0.5 text-xs font-medium text-foreground">
                            {REASON_ACTION_LABEL[a]}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-4">
          <section className="admin-card space-y-3">
            <h2 className="text-sm font-semibold text-foreground">Versions</h2>
            {reason.platform ? (
              <div className="space-y-2">
                <p className="text-sm text-foreground">
                  Replaces this platform reason in {reason.countryName}:
                </p>
                <Link
                  href={`/action-reasons/${reason.platform.id}`}
                  className="block rounded-xl border border-border/70 px-3 py-2.5 transition-colors hover:border-primary/40"
                >
                  <span className="flex items-center justify-between gap-2 text-sm font-medium text-foreground">
                    {reason.platform.label} <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </span>
                  {reason.platform.merchantMessage && (
                    <span className="mt-0.5 block text-xs text-muted-foreground">{reason.platform.merchantMessage}</span>
                  )}
                </Link>
              </div>
            ) : reason.countryId ? (
              <p className="text-sm text-muted-foreground">A reason of {reason.countryName}&apos;s own; there is no platform version.</p>
            ) : reason.countryVersions.length === 0 ? (
              <p className="text-sm text-muted-foreground">Every country uses this platform wording.</p>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-foreground">These countries use their own version:</p>
                <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70">
                  {reason.countryVersions.map((v) => (
                    <li key={v.id}>
                      <Link href={`/action-reasons/${v.id}`} className="flex items-center justify-between gap-2 px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted/40">
                        <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-muted-foreground" />{v.countryName}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="admin-card space-y-2">
            <h2 className="text-sm font-semibold text-foreground">Technical</h2>
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">System identifier</dt>
                <dd className="font-mono text-xs text-foreground">{reason.code}</dd>
                <dd className="text-xs text-muted-foreground">Generated when the reason was created; never changes.</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Created</dt>
                <dd className="text-foreground">{new Date(reason.createdAt).toLocaleDateString()}</dd>
              </div>
              {reason.otherUses.length > 0 && (
                <div>
                  <dt className="text-xs text-muted-foreground">Also written for</dt>
                  <dd className="text-xs text-foreground">{reason.otherUses.length} other {reason.otherUses.length === 1 ? "action" : "actions"}</dd>
                </div>
              )}
            </dl>
          </section>
        </div>
      </div>
    </div>
  )
}
