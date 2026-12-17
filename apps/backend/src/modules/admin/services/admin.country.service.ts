
import type { AdminScopeContext } from "@repo/types/backend"
import type { CountryMerchantSnapshot, CountryOnboardingLeaderboardEntry } from "@repo/types/backend"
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
