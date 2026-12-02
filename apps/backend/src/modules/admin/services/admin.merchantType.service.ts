import { prisma, GeoStatus, MerchantStatus, MerchantTypeStatus } from "@repo/db"
import type { AdminScopeContext } from "@repo/types/backend"
import { ApiError } from "@/middleware/error"
import { UUID_RE } from "@/constants/system"
import { logger } from "@/lib/pino/logger"
import { auditService } from "@/services/audit"

const serviceLog = logger.child({ module: "admin-merchant-type-service" })

function assertCountryInScope(countryId: string, scope: AdminScopeContext): void {
  if (!scope.isGlobal && !scope.countryIds.includes(countryId)) {
    throw new ApiError(403, "This country is outside your scope", "SCOPE_FORBIDDEN")
  }
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
}

/*
 * Appends a numeric suffix on collision, same defensive approach as the
 * migration's backfill — name is already unique, but two distinct names
 * can still normalize to the same slug (e.g. "Café" vs "Cafe").
 */
async function ensureUniqueSlug(base: string, excludeId?: string): Promise<string> {
  let candidate = base
  let attempt = 1
  while (true) {
    const clash = await prisma.merchantType.findFirst({
      where : { slug: candidate, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { id: true },
    })
    if (!clash) return candidate
    attempt += 1
    candidate = `${base}-${attempt}`
  }
}

/*
 * UUID-or-slug resolution — same convention as resolveCountryId/
 * resolveRegionId elsewhere in the admin module. The detail page URL now
 * uses the slug, but existing callers/links passing a raw id keep working.
 */
async function resolveMerchantTypeId(idOrSlug: string): Promise<string> {
  const isUuid = UUID_RE.test(idOrSlug)
  const merchantType = await prisma.merchantType.findFirst({
    where : isUuid ? { id: idOrSlug } : { slug: idOrSlug },
    select: { id: true },
  })
  if (!merchantType) throw new ApiError(404, "Merchant type not found", "NOT_FOUND")
  return merchantType.id
}

/*
 * :countryRef on the shared country router (see admin.country.routes.ts)
 * is UUID-or-slug everywhere else (resolveCountryId in
 * admin.country.service.ts) — these merchant-type-country endpoints hang
 * off the same router/param and need the same resolution, otherwise a
 * slug like "be" fails a bare findUnique({ where: { id } }) and 404s.
 */
async function resolveCountryId(idOrSlug: string): Promise<string> {
  const isUuid = UUID_RE.test(idOrSlug)
  const country = await prisma.country.findFirst({
    where : isUuid ? { id: idOrSlug } : { slug: idOrSlug },
    select: { id: true },
  })
  if (!country) throw new ApiError(404, "Country not found", "NOT_FOUND")
  return country.id
}

/*
 * MerchantType is a global entity (Restaurant, Bakery, ...), not owned by
 * any single country — see MerchantTypeCountry for the per-country join.
 * Mutating the global definition is therefore global-scope-only, same
 * as country activation — this isn't a new rule, it mirrors
 * admin.country.service.ts's activateCountry exactly.
 */
function assertGlobalScope(scope: AdminScopeContext): void {
  if (!scope.isGlobal) {
    throw new ApiError(403, "Operation beyond your current scope", "SCOPE_FORBIDDEN")
  }
}

export interface ListMerchantTypesParams {
  page?    : number
  pageSize?: number
  search?  : string
  status?  : MerchantTypeStatus
  /**
   * Narrow to merchant types available in one country. Ignored for
   * non-global admins — their own scope.countryIds is always used
   * instead, so a country-tier admin can never widen their own view by
   * passing a different countryId.
   */
  countryId?: string
}

/*
 * Scope-aware catalog list. Country-tier admins only ever see merchant
 * types enabled (MerchantTypeCountry.status ACTIVE) in their own
 * country/countries — the same "merchant types available where I am"
 * framing as listMerchantTypesForCountry, just folded into the one list
 * endpoint the frontend calls regardless of tier. Global admins see the
 * full catalog unless they explicitly narrow via countryId.
 */
export async function listMerchantTypes(scope: AdminScopeContext, params: ListMerchantTypesParams = {}) {
  const { page = 1, pageSize = 10, search, status } = params
  const skip = (page - 1) * pageSize

  const scopedCountryIds = scope.isGlobal
    ? (params.countryId ? [params.countryId] : undefined)
    : scope.countryIds

  const where: any = {
    ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
    ...(status ? { status } : {}),
    ...(scopedCountryIds
      ? { countries: { some: { countryId: { in: scopedCountryIds }, status: GeoStatus.ACTIVE } } }
      : {}),
  }

  const [merchantTypes, total] = await Promise.all([
    prisma.merchantType.findMany({
      where,
      skip,
      take   : pageSize,
      orderBy: { name: "asc" },
      select : {
        id              : true,
        name            : true,
        slug            : true,
        description     : true,
        status          : true,
        createdAt       : true,
        _count          : { select: { countries: true } },
      },
    }),
    prisma.merchantType.count({ where }),
  ])

  return { merchantTypes, total, page, pageSize, totalPages: Math.ceil(total / pageSize) }
}

/*
 * Real merchant-account counts for one merchant type, scope-filtered — used
 * by the merchant-type detail page's headline stats. No revenue here (no
 * Order/Payment model exists yet); revenue stays mock, generated
 * separately in lib/mock on the frontend.
 */
export async function getMerchantTypeStats(merchantTypeIdOrSlug: string, scope: AdminScopeContext) {
  const merchantTypeId = await resolveMerchantTypeId(merchantTypeIdOrSlug)
  const where: any = {
    merchantTypeId,
    deletedAt: null,
    ...(scope.isGlobal ? {} : { countryId: { in: scope.countryIds } }),
  }

  const grouped = await prisma.merchantAccount.groupBy({
    by: ["status"],
    where,
    _count: { _all: true },
  })

  const total = grouped.reduce((sum, g) => sum + g._count._all, 0)
  const active = grouped.find((g) => g.status === MerchantStatus.ACTIVE)?._count._all ?? 0
  const suspended = grouped.find((g) => g.status === MerchantStatus.SUSPENDED)?._count._all ?? 0

  return { total, active, suspended }
}

/*
 * Merchant counts per country this type is assigned to — "list all the
 * countries with the number of merchants who use this category" on the
 * detail page. Only assigned countries are listed (a merchant can only pick
 * this category if their country has it assigned in the first place, so
 * an unassigned country would only ever read 0 and add noise). Same
 * groupBy shape as listMerchantTypesForCountry's per-country counts, just
 * inverted (one type, many countries instead of one country, many types).
 *
 * `scope` narrows the *country breakdown* the same way every other merchant
 * service function narrows list results: a country-scoped admin only ever
 * sees their own country's row(s), never every country this global catalog
 * entry happens to be assigned to elsewhere. The category record itself
 * (name, status, description) stays visible to any actor holding
 * SETTINGS_MERCHANT_TYPES_READ — it's the per-country data that's scoped,
 * not the catalog entry's existence.
 */
export async function getMerchantType(idOrSlug: string, scope: AdminScopeContext) {
  const id = await resolveMerchantTypeId(idOrSlug)
  const merchantType = await prisma.merchantType.findUnique({
    where  : { id },
    include: {
      countries: {
        where  : scope.isGlobal ? undefined : { countryId: { in: scope.countryIds } },
        include: { country: { select: { id: true, name: true, code: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  })

  if (!merchantType) throw new ApiError(404, "Merchant type not found", "NOT_FOUND")

  if (merchantType.countries.length === 0) {
    return { ...merchantType, countries: [] }
  }

  const counts = await prisma.merchantAccount.groupBy({
    by    : ["countryId"],
    where : { merchantTypeId: id, countryId: { in: merchantType.countries.map((c) => c.countryId) }, deletedAt: null },
    _count: true,
  })
  const countByCountryId = new Map(counts.map((c) => [c.countryId, c._count]))

  return {
    ...merchantType,
    countries: merchantType.countries.map((link) => ({
      ...link,
      merchantAccountCount: countByCountryId.get(link.countryId) ?? 0,
    })),
  }
}

/*
 * Top merchant types by adoption (active merchant accounts) — powers the
 * catalog page's donut chart. Real data (unlike revenue, which stays
 * mock — no Orders/Payments model). Scope-aware: a country-scoped actor
 * only ever gets their own country's breakdown, and a global actor can
 * narrow to one country the same way listMerchantTypes does.
 */
export async function getMerchantTypeAdoption(
  scope: AdminScopeContext,
  params: { countryId?: string; limit?: number } = {},
) {
  const { limit = 5 } = params
  const scopedCountryIds = scope.isGlobal
    ? (params.countryId ? [params.countryId] : undefined)
    : scope.countryIds

  const where: any = {
    deletedAt: null,
    ...(scopedCountryIds ? { countryId: { in: scopedCountryIds } } : {}),
  }

  const grouped = await prisma.merchantAccount.groupBy({
    by    : ["merchantTypeId"],
    where,
    _count: true,
    orderBy: { _count: { merchantTypeId: "desc" } },
  })

  const total = grouped.reduce((sum, g) => sum + g._count, 0)
  const top = grouped.slice(0, limit)

  const merchantTypes = await prisma.merchantType.findMany({
    where : { id: { in: top.map((g) => g.merchantTypeId) } },
    select: { id: true, name: true, slug: true },
  })
  const merchantTypeById = new Map(merchantTypes.map((v) => [v.id, v]))

  const others = total - top.reduce((sum, g) => sum + g._count, 0)

  return {
    total,
    items: top.map((g) => ({
      merchantType: merchantTypeById.get(g.merchantTypeId) ?? null,
      count      : g._count,
      percentage : total > 0 ? Math.round((g._count / total) * 1000) / 10 : 0,
    })),
    others: others > 0 ? { count: others, percentage: total > 0 ? Math.round((others / total) * 1000) / 10 : 0 } : null,
  }
}

export async function createMerchantType(
  input  : { name: string; description?: string },
  actorId: string,
  scope  : AdminScopeContext,
) {
  assertGlobalScope(scope)

  const duplicate = await prisma.merchantType.findUnique({ where: { name: input.name } })
  if (duplicate) throw new ApiError(409, "A merchant type with this name already exists", "DUPLICATE_MERCHANT_TYPE")

  const slug = await ensureUniqueSlug(slugify(input.name))

  const merchantType = await prisma.merchantType.create({
    data: {
      name            : input.name,
      slug,
      description     : input.description ?? null,
      createdByAdminId: actorId,
    },
  })

  serviceLog.info({ merchantTypeId: merchantType.id, actorId }, "Merchant type created")
  auditService.log({
    adminUserId: actorId,
    action     : "merchant_type.created",
    entityType : "MerchantType",
    entityId   : merchantType.id,
    changes    : { after: { name: merchantType.name, slug: merchantType.slug } },
  })

  return merchantType
}

export async function updateMerchantType(
  idOrSlug: string,
  input   : { name?: string; description?: string },
  actorId : string,
  scope   : AdminScopeContext,
) {
  assertGlobalScope(scope)

  const id = await resolveMerchantTypeId(idOrSlug)
  const existing = await prisma.merchantType.findUnique({ where: { id } })
  if (!existing) throw new ApiError(404, "Merchant type not found", "NOT_FOUND")

  let slug: string | undefined
  if (input.name && input.name !== existing.name) {
    const duplicate = await prisma.merchantType.findFirst({ where: { name: input.name, id: { not: id } } })
    if (duplicate) throw new ApiError(409, "A merchant type with this name already exists", "DUPLICATE_MERCHANT_TYPE")
    // Renaming regenerates the slug (and the URL it appears in) — same
    // trade-off City/Country slugs already accept elsewhere in this codebase.
    slug = await ensureUniqueSlug(slugify(input.name), id)
  }

  const updated = await prisma.merchantType.update({
    where: { id },
    data : {
      ...(input.name != null ? { name: input.name } : {}),
      ...(slug ? { slug } : {}),
      ...(input.description != null ? { description: input.description } : {}),
    },
  })

  serviceLog.info({ merchantTypeId: id, actorId }, "Merchant type updated")
  auditService.log({
    adminUserId: actorId,
    action     : "merchant_type.updated",
    entityType : "MerchantType",
    entityId   : id,
    changes    : { before: { name: existing.name, slug: existing.slug }, after: { name: updated.name, slug: updated.slug } },
  })

  return updated
}

export async function activateMerchantType(idOrSlug: string, actorId: string, scope: AdminScopeContext) {
  assertGlobalScope(scope)

  const id = await resolveMerchantTypeId(idOrSlug)
  const existing = await prisma.merchantType.findUnique({ where: { id } })
  if (!existing) throw new ApiError(404, "Merchant type not found", "NOT_FOUND")
  if (existing.status === MerchantTypeStatus.ACTIVE) {
    throw new ApiError(400, "Merchant type is already active", "ALREADY_ACTIVE")
  }

  await prisma.merchantType.update({ where: { id }, data: { status: MerchantTypeStatus.ACTIVE } })

  serviceLog.info({ merchantTypeId: id, actorId }, "Merchant type activated")
  auditService.log({
    adminUserId: actorId,
    action     : "merchant_type.activated",
    entityType : "MerchantType",
    entityId   : id,
    changes    : { before: { status: existing.status }, after: { status: MerchantTypeStatus.ACTIVE } },
  })

  return { success: true }
}

/*
 * "Suspend" — the merchant type can no longer be selected during onboarding
 * or re-enabled for a country, but existing merchant accounts keep their
 * merchantTypeId untouched (MerchantAccount.merchantTypeId has no cascading
 * status coupling — see schema). This is deliberate: suspending a
 * category must not retroactively disrupt merchants already operating
 * under it.
 */
export async function deactivateMerchantType(idOrSlug: string, actorId: string, scope: AdminScopeContext) {
  assertGlobalScope(scope)

  const id = await resolveMerchantTypeId(idOrSlug)
  const existing = await prisma.merchantType.findUnique({ where: { id } })
  if (!existing) throw new ApiError(404, "Merchant type not found", "NOT_FOUND")
  if (existing.status === MerchantTypeStatus.SUSPENDED) {
    throw new ApiError(400, "Merchant type is already suspended", "ALREADY_SUSPENDED")
  }

  await prisma.merchantType.update({ where: { id }, data: { status: MerchantTypeStatus.SUSPENDED } })

  serviceLog.warn({ merchantTypeId: id, actorId }, "Merchant type suspended")
  auditService.log({
    adminUserId: actorId,
    action     : "merchant_type.deactivated",
    entityType : "MerchantType",
    entityId   : id,
    changes    : { before: { status: existing.status }, after: { status: MerchantTypeStatus.SUSPENDED } },
  })

  return { success: true }
}

//* ─── Country associations ───────────────────────────────────────────────

export async function listMerchantTypesForCountry(countryIdOrSlug: string, scope: AdminScopeContext) {
  const countryId = await resolveCountryId(countryIdOrSlug)
  assertCountryInScope(countryId, scope)

  const links = await prisma.merchantTypeCountry.findMany({
    where  : { countryId },
    include: { merchantType: { select: { id: true, name: true, description: true, status: true } } },
    orderBy: { createdAt: "asc" },
  })

  if (links.length === 0) return links

  // How many merchant accounts of each category actually operate in this
  // country — the "grouped and numbered by merchant type" figure shown
  // alongside each category on /countries/[slug]/merchant-categories.
  const counts = await prisma.merchantAccount.groupBy({
    by     : ["merchantTypeId"],
    where  : { countryId, merchantTypeId: { in: links.map((l) => l.merchantTypeId) }, deletedAt: null },
    _count : true,
  })
  const countByMerchantTypeId = new Map(counts.map((c) => [c.merchantTypeId, c._count]))

  return links.map((link) => ({ ...link, merchantAccountCount: countByMerchantTypeId.get(link.merchantTypeId) ?? 0 }))
}

export async function assignMerchantTypeToCountry(
  merchantTypeId    : string,
  countryIdOrSlug : string,
  actorId         : string,
  scope           : AdminScopeContext,
) {
  const countryId = await resolveCountryId(countryIdOrSlug)
  assertCountryInScope(countryId, scope)

  const [merchantType, country] = await Promise.all([
    prisma.merchantType.findUnique({ where: { id: merchantTypeId } }),
    prisma.country.findUnique({ where: { id: countryId } }),
  ])
  if (!merchantType) throw new ApiError(404, "Merchant type not found", "NOT_FOUND")
  if (!country) throw new ApiError(404, "Country not found", "NOT_FOUND")

  const existing = await prisma.merchantTypeCountry.findUnique({
    where: { countryId_merchantTypeId: { countryId, merchantTypeId } },
  })
  if (existing) {
    if (existing.status === GeoStatus.ACTIVE) {
      throw new ApiError(409, "This merchant type is already available in this country", "ALREADY_ASSIGNED")
    }
    // Re-enable a previously removed association instead of creating a duplicate row.
    const reactivated = await prisma.merchantTypeCountry.update({
      where: { id: existing.id },
      data : { status: GeoStatus.ACTIVE },
    })

    serviceLog.info({ merchantTypeId, countryId, actorId }, "Merchant type re-enabled for country")
    auditService.log({
      adminUserId: actorId,
      action     : "merchant_type_country.assigned",
      entityType : "MerchantTypeCountry",
      entityId   : reactivated.id,
      changes    : { before: { status: "INACTIVE" }, after: { status: "ACTIVE" } },
    })

    return reactivated
  }

  const created = await prisma.merchantTypeCountry.create({
    data: { countryId, merchantTypeId, createdByAdminId: actorId },
  })

  serviceLog.info({ merchantTypeId, countryId, actorId }, "Merchant type assigned to country")
  auditService.log({
    adminUserId: actorId,
    action     : "merchant_type_country.assigned",
    entityType : "MerchantTypeCountry",
    entityId   : created.id,
    changes    : { after: { countryId, merchantTypeId } },
  })

  return created
}

export async function removeMerchantTypeFromCountry(
  merchantTypeId    : string,
  countryIdOrSlug : string,
  actorId         : string,
  scope           : AdminScopeContext,
) {
  const countryId = await resolveCountryId(countryIdOrSlug)
  assertCountryInScope(countryId, scope)

  const existing = await prisma.merchantTypeCountry.findUnique({
    where: { countryId_merchantTypeId: { countryId, merchantTypeId } },
  })
  if (!existing) throw new ApiError(404, "This merchant type is not assigned to this country", "NOT_FOUND")
  if (existing.status === GeoStatus.INACTIVE) {
    throw new ApiError(400, "This merchant type is already inactive for this country", "ALREADY_INACTIVE")
  }

  await prisma.merchantTypeCountry.update({ where: { id: existing.id }, data: { status: GeoStatus.INACTIVE } })

  serviceLog.warn({ merchantTypeId, countryId, actorId }, "Merchant type removed from country")
  auditService.log({
    adminUserId: actorId,
    action     : "merchant_type_country.removed",
    entityType : "MerchantTypeCountry",
    entityId   : existing.id,
    changes    : { before: { status: "ACTIVE" }, after: { status: "INACTIVE" } },
  })

  return { success: true }
}
