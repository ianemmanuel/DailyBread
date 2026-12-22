import { prisma } from "@repo/db"

/*
 * The sidebar's Appeals dot in Express's copy of the admin session. Appeals
 * are the Go backend's (merchant PLAN 2.6); this only reads. "Unassigned or
 * escalated", the same two statuses compliance's check uses.
 */
export async function hasOpenAppealIssuesForCountries(countryIds: string[]): Promise<boolean> {
  if (countryIds.length === 0) return false
  const openAppeal = await prisma.merchantAppeal.findFirst({
    where : {
      status: { in: ["OPEN", "ESCALATED"] },
      OR    : [{ application: { countryId: { in: countryIds } } }, { merchant: { countryId: { in: countryIds } } }],
    },
    select: { id: true },
  })
  return !!openAppeal
}
