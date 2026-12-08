
import type { AdminScopeContext } from "@repo/types/backend"
import type { CountryMerchantSnapshot, CountryOnboardingLeaderboardEntry } from "@repo/types/backend"
import type { CityOutletLeaderboardEntry } from "@repo/types/backend"
import { getCountryIdFromSlug } from "../helpers/get-country-id.helper"
import { prisma, GeoStatus } from "@repo/db"
import { ApiError } from "@/middleware/error"
import { UUID_RE } from "@/constants/system"
import { buildCountrySlug } from "@/utils/geo-slug.utils"


async function resolveCountryId(idOrSlug: string): Promise<string> {
  const isUuid = UUID_RE.test(idOrSlug)
  const country = await prisma.country.findFirst({
    where : isUuid ? { id: idOrSlug } : { slug: idOrSlug },
    select: { id: true },
  })
  if (!country) throw new ApiError(404, "Country not found", "NOT_FOUND")
  return country.id
}

function assertCountryInScope(countryId: string, scope: AdminScopeContext): void {
  if (!scope.isGlobal && !scope.countryIds.includes(countryId)) {
    throw new ApiError(403, "This country is outside your scope", "SCOPE_FORBIDDEN")
  }
}

export async function listCitiesForCountry(
  idOrSlug: string,
  scope: AdminScopeContext,
  params: {
    page?    : number
    pageSize?: number
    status?  : "ACTIVE" | "INACTIVE"
    search?  : string
    sort?    : "name" | "status" | "outletCount"
    dir?     : "asc" | "desc"
  } = {},
){
  const countryId = await resolveCountryId(idOrSlug)
  assertCountryInScope(countryId, scope)

  // A city-scoped admin's countryIds includes the country their city sits
  // in (so assertCountryInScope above passes), but that doesn't mean they
  // should see every city in the country — only the one(s) they're
  // actually scoped to. Country/global admins have an empty cityIds and
  // are unaffected by this filter.
  const cityScopeFilter = scope.cityIds.length > 0 ? { id: { in: scope.cityIds } } : {}

  const { page = 1, pageSize = 10, status, search, sort = "name", dir = "asc" } = params
  const where = {
    countryId,
    ...cityScopeFilter,
    ...(status ? { status } : {}),
    ...(search ? { name: { contains: search, mode: "insensitive" as const } } : {}),
  }

  // outletCount isn't a DB column (it's a groupBy over Outlet), so sorting
  // by it can't happen in the DB query — fetch every matching city (city
  // counts per country are small, not paginated-at-scale data), enrich,
  // sort in JS, then paginate the sorted array. Keeps one code path for
  // every sort column instead of branching DB-orderBy vs JS-sort.
  const cities = await prisma.city.findMany({
    where,
    orderBy: { name: "asc" },
    select : {
      id                  : true,
      name                : true,
      slug                : true,
      code                : true,
      timezone            : true,
      countryId           : true,
      status              : true,
      latitude            : true,
      longitude           : true,
      osmId               : true,
      boundarySource      : true,
      boundarySetAt       : true,
      boundingBox         : true,
      createdAt           : true,
      deactivatedByAdminId: true,
      deactivatedAt       : true,
      deactivationReason  : true,
    },
  })

  // City has no back-relation array for Outlet (only Outlet.cityId), so
  // counts come from a groupBy — same technique as getCityOutletLeaderboard.
  const outletGroups = cities.length > 0
    ? await prisma.outlet.groupBy({
        by    : ["cityId"],
        where : { cityId: { in: cities.map((c) => c.id) }, deletedAt: null },
        _count: true,
      })
    : []
  const outletCountByCity = new Map(outletGroups.map((g) => [g.cityId, g._count]))

  // deactivatedByAdminId is a plain id, not a Prisma relation — resolve
  // display names in one batch (same technique as listDocumentTypesForCountry).
  const deactivatorIds = [...new Set(cities.map((c) => c.deactivatedByAdminId).filter((id): id is string => !!id))]
  const deactivatorMap = deactivatorIds.length > 0
    ? new Map(
        (await prisma.adminUser.findMany({ where: { id: { in: deactivatorIds } }, select: { id: true, firstName: true, lastName: true } }))
          .map((a) => [a.id, `${a.firstName} ${a.lastName}`.trim()]),
      )
    : new Map<string, string>()

  const enriched = cities.map((c) => ({
    ...c,
    outletCount      : outletCountByCity.get(c.id) ?? 0,
    deactivatedByName: c.deactivatedByAdminId ? deactivatorMap.get(c.deactivatedByAdminId) ?? null : null,
  }))

  enriched.sort((a, b) => {
    const cmp = sort === "status" ? a.status.localeCompare(b.status)
      : sort === "outletCount" ? a.outletCount - b.outletCount
      : a.name.localeCompare(b.name)
    return dir === "desc" ? -cmp : cmp
  })

  const total = enriched.length
  const skip  = (page - 1) * pageSize

  return {
    cities: enriched.slice(skip, skip + pageSize),
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  }
}

/**
 * Ranks active cities within a country by outlet count (outlets, not
 * merchant accounts — see the comment on CityOutletSnapshot for why).
 * Same "return everything ranked, let the frontend slice" contract as
 * getMerchantOnboardingLeaderboard.
 */
export async function getCityOutletLeaderboard(
  idOrSlug: string,
  scope: AdminScopeContext,
): Promise<CityOutletLeaderboardEntry[]> {
  const countryId = await resolveCountryId(idOrSlug)
  assertCountryInScope(countryId, scope)

  const cityScopeFilter = scope.cityIds.length > 0 ? { id: { in: scope.cityIds } } : {}

  const cities = await prisma.city.findMany({
    where : { countryId, ...cityScopeFilter, status: GeoStatus.ACTIVE },
    select: { id: true, name: true, slug: true },
  })
  if (cities.length === 0) return []

  const groups = await prisma.outlet.groupBy({
    by    : ["cityId"],
    where : { cityId: { in: cities.map((c) => c.id) }, deletedAt: null },
    _count: true,
  })
  const countByCity = new Map(groups.map((g) => [g.cityId, g._count]))

  return cities
    .map((c) => ({ cityId: c.id, name: c.name, slug: c.slug, count: countByCity.get(c.id) ?? 0 }))
    .sort((a, b) => b.count - a.count)
}

export async function getCountryMerchantSnapshot(
  countrySlug: string,
  adminScope:  AdminScopeContext,
): Promise<CountryMerchantSnapshot> {
  const countryId = await getCountryIdFromSlug(countrySlug, adminScope)

  const [applicationGroups, accountGroups, bannedCount, merchantTypeGroups] = await Promise.all([
    prisma.merchantApplication.groupBy({
      by    : ["status"],
      where : { countryId },
      _count: true,
    }),
    prisma.merchantAccount.groupBy({
      by    : ["status"],
      where : { countryId, deletedAt: null },
      _count: true,
    }),
    // Banning is identity-level (MerchantUser.isBanned), not a MerchantAccount
    // status — MerchantStatus only has ACTIVE/SUSPENDED, so "BANNED" never
    // appears in accountGroups above.
    prisma.merchantAccount.count({
      where: { countryId, deletedAt: null, user: { isBanned: true } },
    }),
    prisma.merchantAccount.groupBy({
      by    : ["merchantTypeId"],
      where : { countryId, deletedAt: null },
      _count: true,
    }),
  ])

  // Resolve merchant type names in a single query
  const typeMap = new Map(
    (
      await prisma.merchantType.findMany({
        where : { id: { in: merchantTypeGroups.map((v) => v.merchantTypeId) } },
        select: { id: true, name: true },
      })
    ).map((t) => [t.id, t.name]),
  )

  // Helper: find count for a given status string in a groupBy result
  const findCount = <T extends { status: string; _count: number }>(
    rows: T[],
    status: string,
  ): number => rows.find((r) => r.status === status)?._count ?? 0

  const appTotal = applicationGroups.reduce((s, r) => s + r._count, 0)
  const accTotal = accountGroups.reduce((s, r) => s + r._count, 0)

  return {
    applications: {
      total:       appTotal,
      draft:       findCount(applicationGroups, "DRAFT"),
      submitted:   findCount(applicationGroups, "SUBMITTED"),
      underReview: findCount(applicationGroups, "UNDER_REVIEW"),
      approved:    findCount(applicationGroups, "APPROVED"),
      rejected:    findCount(applicationGroups, "REJECTED"),
    },
    accounts: {
      total:     accTotal,
      active:    findCount(accountGroups, "ACTIVE"),
      suspended: findCount(accountGroups, "SUSPENDED"),
      banned:    bannedCount,
    },
    merchantTypes: merchantTypeGroups.map((v) => ({
      name : typeMap.get(v.merchantTypeId) ?? "Unknown",
      count: v._count,
    })),
  }
}

function getQuarterRange(which: "current" | "previous"): { start: Date; end: Date } {
  const now = new Date()
  const quarterStartMonth = Math.floor(now.getUTCMonth() / 3) * 3

  const currentStart = new Date(Date.UTC(now.getUTCFullYear(), quarterStartMonth, 1))
  const currentEnd   = new Date(Date.UTC(now.getUTCFullYear(), quarterStartMonth + 3, 1))

  if (which === "current") return { start: currentStart, end: currentEnd }

  const previousStart = new Date(Date.UTC(currentStart.getUTCFullYear(), currentStart.getUTCMonth() - 3, 1))
  return { start: previousStart, end: currentStart }
}

/**
 * Ranks active countries within scope by merchant applications submitted in
 * the given quarter. Always returns every in-scope active country (ranked
 * highest-first, zero-count countries included) — the frontend decides
 * whether to slice to a top-5 or display the full (short) list.
 */
export async function getMerchantOnboardingLeaderboard(
  scope:   AdminScopeContext,
  quarter: "current" | "previous" = "current",
): Promise<CountryOnboardingLeaderboardEntry[]> {
  const { start, end } = getQuarterRange(quarter)
  const scopeFilter = scope.isGlobal ? {} : { id: { in: scope.countryIds } }

  const countries = await prisma.country.findMany({
    where : { ...scopeFilter, status: GeoStatus.ACTIVE },
    select: { id: true, name: true, slug: true },
  })
  if (countries.length === 0) return []

  const groups = await prisma.merchantApplication.groupBy({
    by    : ["countryId"],
    where : { countryId: { in: countries.map((c) => c.id) }, submittedAt: { gte: start, lt: end } },
    _count: true,
  })
  const countByCountry = new Map(groups.map((g) => [g.countryId, g._count]))

  return countries
    .map((c) => ({ countryId: c.id, name: c.name, slug: c.slug, count: countByCountry.get(c.id) ?? 0 }))
    .sort((a, b) => b.count - a.count)
}
