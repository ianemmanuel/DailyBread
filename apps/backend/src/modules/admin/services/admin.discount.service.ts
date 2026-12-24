import { prisma } from "@repo/db"
import type { Prisma } from "@repo/db"
import type { AdminScopeContext } from "@repo/types/backend"
import { ApiError } from "@/errors/ApiError"
import { logger } from "@/lib/pino/logger"
import { auditService } from "@/services/audit"
import { deriveDiscountState, type DiscountState } from "@/lib/pricing/discount"
import { sellingMerchants } from "@/lib/outlets"
import { loadOutletClocks, offerAppliesAtAnyOutlet, type OfferRow, type OutletClock } from "@/modules/meals"
import { isFilterableState } from "@/lib/pricing/discount-state-filter"

/*
 * Admin oversight of merchant offers.
 *
 * Governance, NOT authoring. Merchants self-serve their own promotions with no
 * approval queue — that is how Uber Eats, DoorDash and Bolt Food all work, and
 * an approval step on "10% off Tuesdays" would be an ops bottleneck nobody
 * else accepts. What an admin gets is visibility and a stop button.
 *
 * COUNTRY-SCOPED, like every other merchant surface in this module: a merchant
 * belongs to exactly one country, so scope filters on the merchant's country and
 * a global admin sees everything. `finance:discounts:create` is deliberately
 * NOT wired — it describes platform-funded campaigns, which are deferred, and
 * repurposing it for someone else's offer would misrepresent what it grants.
 */

const serviceLog = logger.child({ module: "admin-discount-service" })

const LIST_SELECT = {
  id: true, name: true, type: true, fundingSource: true,
  percentBps: true, amountMinor: true, minSubtotalMinor: true,
  startsAt: true, endsAt: true, daysOfWeek: true, startTime: true, endTime: true,
  budgetMinor: true, spentMinor: true,
  maxRedemptions: true, redemptionCount: true,
  isPaused: true, suspendedAt: true, suspendedByAdminId: true, suspensionReason: true,
  appliesToAllOutlets: true, appliesToAllItems: true,
  createdAt: true,
  merchant: {
    select: {
      id: true, legalBusinessName: true, countryId: true,
      country      : { select: { name: true, currencyCode: true } },
    },
  },
  _count: { select: { outlets: true, items: true } },
  // Targeting, for "applies now" — read through the shared evaluator.
  outlets: { select: { outletId: true } },
  items  : { select: { menuItemId: true } },
} as const

type Row = Prisma.DiscountGetPayload<{ select: typeof LIST_SELECT }>

function present(
  row   : Row,
  now   : Date,
  /** The merchants selling now (Merchant Management's answer). */
  selling: ReadonlySet<string>,
  /** The merchant's live outlets, each on its own city's clock. */
  clocks: readonly OutletClock[],
) {
  const { merchant, _count, outlets: _outlets, items: _items, ...rest } = row
  const live = selling.has(merchant.id)
  const state = deriveDiscountState(row, now, live)

  return {
    ...rest,
    state,
    /* Applying this minute at ANY outlet it targets, each on its own clock —
     * the evaluator the storefront and cart use, never the server's clock. */
    appliesNow: offerAppliesAtAnyOutlet(row as unknown as OfferRow, clocks, live, now),
    merchant    : {
      id          : merchant.id,
      businessName: merchant.legalBusinessName,
      countryName : merchant.country?.name ?? null,
      currencyCode: merchant.country?.currencyCode ?? null,
      isLive      : live,
    },
    outletCount: _count.outlets,
    itemCount  : _count.items,
    /** Stated rather than implied by counters that never move. */
    capsEnforced: false,
  }
}

export interface ListDiscountsParams {
  search?    : string
  state?     : string
  countryId? : string
  merchantId?  : string
  page?      : number
  pageSize?  : number
}

/*
 * The derived state, as query conditions.
 *
 * `state` is computed rather than stored, which normally forces a scan-and-
 * filter. Every input it uses is on the row or on the clock, though, and
 * Prisma supports field references, so the whole thing expresses in SQL and the
 * list paginates properly.
 *
 * This is a TRANSCRIPTION of deriveDiscountState and the pair can drift, which
 * is the real cost of doing it this way. The guard is
 * lib/pricing/discount-state-filter.ts: `matchesState` states the same
 * conditions against an in-memory row and the test asserts it agrees with the
 * pure function for every state. Change the precedence in one and the suite
 * fails.
 *
 * Precedence is identical to the pure function — suspended, paused, expired,
 * exhausted, scheduled, awaiting-go-live, running — so each clause excludes the
 * ones above it.
 */
function stateWhere(state: DiscountState, now: Date, selling: ReadonlySet<string>): Prisma.DiscountWhereInput {
  const notSuspended = { suspendedAt: null }
  const notPaused = { isPaused: false }
  const notExpired: Prisma.DiscountWhereInput = {
    OR: [{ endsAt: null }, { endsAt: { gt: now } }],
  }
  /* Exhausted needs column-to-column comparison, which is exactly what Prisma
   * field references are for. Either cap being met is enough. */
  const exhausted: Prisma.DiscountWhereInput = {
    OR: [
      { AND: [{ budgetMinor: { not: null } }, { spentMinor: { gte: prisma.discount.fields.budgetMinor } }] },
      { AND: [{ maxRedemptions: { not: null } }, { redemptionCount: { gte: prisma.discount.fields.maxRedemptions } }] },
    ],
  }
  const notExhausted: Prisma.DiscountWhereInput = { NOT: exhausted }
  const started = { startsAt: { lte: now } }
  const live: Prisma.DiscountWhereInput = { merchantId: { in: [...selling] } }
  const notLive: Prisma.DiscountWhereInput = { NOT: live }

  switch (state) {
    case "SUSPENDED":
      return { suspendedAt: { not: null } }
    case "PAUSED":
      return { AND: [notSuspended, { isPaused: true }] }
    case "EXPIRED":
      return { AND: [notSuspended, notPaused, { endsAt: { lte: now } }] }
    case "EXHAUSTED":
      return { AND: [notSuspended, notPaused, notExpired, exhausted] }
    case "SCHEDULED":
      return { AND: [notSuspended, notPaused, notExpired, notExhausted, { startsAt: { gt: now } }] }
    case "AWAITING_GO_LIVE":
      return { AND: [notSuspended, notPaused, notExpired, notExhausted, started, notLive] }
    case "RUNNING":
      return { AND: [notSuspended, notPaused, notExpired, notExhausted, started, live] }
  }
}

/** Of the merchants whose offers the list could hold, those selling now. Only
 *  the two states that differ by it ask, before paging and counting. */
async function sellersAmong(state: DiscountState, where: Prisma.DiscountWhereInput, now: Date): Promise<Set<string>> {
  if (state !== "RUNNING" && state !== "AWAITING_GO_LIVE") return new Set()
  const rows = await prisma.discount.findMany({
    where   : { AND: [where, { startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] }] },
    distinct: ["merchantId"],
    select  : { merchantId: true },
  })
  return sellingMerchants(rows.map((r) => r.merchantId), now)
}

/**
 * Every offer the caller is entitled to see, paginated in the database.
 */
export async function listDiscountsForAdmin(scope: AdminScopeContext, params: ListDiscountsParams = {}) {
  const page = Math.max(params.page ?? 1, 1)
  const pageSize = Math.min(Math.max(params.pageSize ?? 20, 1), 100)
  const now = new Date()

  if (params.countryId && !scope.isGlobal && !scope.countryIds.includes(params.countryId)) {
    throw new ApiError(403, "This country is outside your scope", "SCOPE_FORBIDDEN")
  }

  /*
   * Country and merchant both narrow through the `merchant` relation, so they are
   * collected into one clause rather than written twice — two `merchant` keys in
   * the same object would silently overwrite each other, which is how a scope
   * filter goes missing.
   */
  const merchantWhere: Prisma.MerchantAccountWhereInput = {
    ...(params.countryId ? { countryId: params.countryId } : {}),
    ...(scope.isGlobal ? {} : { countryId: { in: scope.countryIds } }),
  }

  const where: Prisma.DiscountWhereInput = {
    deletedAt: null,
    ...(Object.keys(merchantWhere).length > 0 ? { merchant: merchantWhere } : {}),
    ...(params.merchantId ? { merchantId: params.merchantId } : {}),
    ...(params.search
      ? {
          OR: [
            { name  : { contains: params.search, mode: "insensitive" as const } },
            { merchant: { legalBusinessName: { contains: params.search, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  }
  if (isFilterableState(params.state)) where.AND = [stateWhere(params.state, now, await sellersAmong(params.state, where, now))]

  const [rows, total] = await Promise.all([
    prisma.discount.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip   : (page - 1) * pageSize,
      take   : pageSize,
      select : LIST_SELECT,
    }),
    prisma.discount.count({ where }),
  ])

  const merchantIds = rows.map((r) => r.merchant.id)
  const [clocks, selling] = await Promise.all([loadOutletClocks(merchantIds), sellingMerchants(merchantIds, now)])
  return {
    discounts : rows.map((r) => present(r, now, selling, clocks.get(r.merchant.id) ?? [])),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  }
}

async function loadInScope(discountId: string, scope: AdminScopeContext) {
  const discount = await prisma.discount.findFirst({
    where : { id: discountId, deletedAt: null },
    select: LIST_SELECT,
  })
  /*
   * A 404 rather than a 403 for a discount outside the caller's scope: the id
   * is opaque, so a distinct "wrong country" answer would let someone probe the
   * id space and learn a record exists in a country they cannot see. Same rule
   * assertFinanceRecordVisibleOr404 states.
   */
  if (!discount) throw new ApiError(404, "Offer not found", "NOT_FOUND")
  if (!scope.isGlobal && !scope.countryIds.includes(discount.merchant.countryId)) {
    throw new ApiError(404, "Offer not found", "NOT_FOUND")
  }
  return discount
}

export async function getDiscountForAdmin(discountId: string, scope: AdminScopeContext) {
  const discount = await loadInScope(discountId, scope)
  const [clocks, selling] = await Promise.all([loadOutletClocks([discount.merchant.id]), sellingMerchants([discount.merchant.id])])
  return present(discount, new Date(), selling, clocks.get(discount.merchant.id) ?? [])
}

/**
 * Everything the detail page shows, which the list deliberately does not.
 *
 * The list is a queue: name, merchant, value, state, one way in. Targets, caps
 * and the description belong where the decision is actually made — the same
 * split /finance/payout-accounts and /merchants/meals already use.
 */
export async function getDiscountDetailForAdmin(discountId: string, scope: AdminScopeContext) {
  const base = await loadInScope(discountId, scope)

  const [detail, suspendedBy] = await Promise.all([
    prisma.discount.findUniqueOrThrow({
      where : { id: discountId },
      select: {
        description: true,
        outlets: { select: { outlet  : { select: { id: true, name: true, addressLine1: true } } } },
        items  : { select: { menuItem: { select: { id: true, name: true, basePriceMinor: true } } } },
      },
    }),
    base.suspendedByAdminId
      ? prisma.adminUser.findUnique({
          where : { id: base.suspendedByAdminId },
          select: { firstName: true, lastName: true, email: true },
        })
      : Promise.resolve(null),
  ])

  const [clocks, selling] = await Promise.all([loadOutletClocks([base.merchant.id]), sellingMerchants([base.merchant.id])])
  const presented = present(base, new Date(), selling, clocks.get(base.merchant.id) ?? [])

  return {
    ...presented,
    description: detail.description,
    outlets    : detail.outlets.map((o) => o.outlet),
    items      : detail.items.map((i) => i.menuItem),
    /** Resolved to a name so "who stopped this" is answerable without reading
     *  the audit log — the same reason the payout row records its reviewer. */
    suspendedBy: suspendedBy
      ? {
          name : [suspendedBy.firstName, suspendedBy.lastName].filter(Boolean).join(" ") || suspendedBy.email,
          email: suspendedBy.email,
        }
      : null,
  }
}

/**
 * Stops someone else's offer.
 *
 * Kept apart from the merchant's own pause so neither can silently undo the
 * other: a merchant resuming does not lift this, and lifting this does not resume
 * an offer the merchant had also paused. A reason is required because the merchant
 * is told it verbatim and "your promotion was stopped" with no explanation is
 * a support ticket by construction.
 */
export async function suspendDiscount(
  discountId: string,
  reason    : string,
  actorId   : string,
  scope     : AdminScopeContext,
) {
  const discount = await loadInScope(discountId, scope)
  if (discount.suspendedAt) {
    throw new ApiError(400, "This offer is already stopped", "ALREADY_SUSPENDED")
  }
  const clean = reason?.trim()
  if (!clean) {
    throw new ApiError(400, "Say why this offer is being stopped.", "MISSING_FIELDS")
  }

  await prisma.discount.update({
    where: { id: discountId },
    data : { suspendedAt: new Date(), suspendedByAdminId: actorId, suspensionReason: clean },
  })

  serviceLog.info({ discountId, actorId, merchantId: discount.merchant.id }, "Discount suspended")
  auditService.log({
    adminUserId: actorId,
    action     : "discount.suspended",
    entityType : "Discount",
    entityId   : discountId,
    changes    : { after: { suspensionReason: clean } },
    metadata   : { merchantId: discount.merchant.id, countryId: discount.merchant.countryId, name: discount.name },
  })
  return getDiscountForAdmin(discountId, scope)
}

/** Lifts the platform's stop. Deliberately does NOT resume the offer: if the
 *  merchant had also paused it, that stays their decision to undo. */
export async function liftDiscountSuspension(
  discountId: string,
  actorId   : string,
  scope     : AdminScopeContext,
) {
  const discount = await loadInScope(discountId, scope)
  if (!discount.suspendedAt) {
    throw new ApiError(400, "This offer isn't stopped", "NOT_SUSPENDED")
  }

  await prisma.discount.update({
    where: { id: discountId },
    data : { suspendedAt: null, suspendedByAdminId: null, suspensionReason: null },
  })

  serviceLog.info({ discountId, actorId }, "Discount suspension lifted")
  auditService.log({
    adminUserId: actorId,
    action     : "discount.suspension_lifted",
    entityType : "Discount",
    entityId   : discountId,
    changes    : { before: { suspensionReason: discount.suspensionReason }, after: { suspensionReason: null } },
    metadata   : { merchantId: discount.merchant.id, countryId: discount.merchant.countryId },
  })
  return getDiscountForAdmin(discountId, scope)
}
