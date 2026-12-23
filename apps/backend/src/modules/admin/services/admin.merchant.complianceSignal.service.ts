import { prisma } from "@repo/db"

/*
 * The sidebar's Compliance dot in Express's copy of the admin session. Cases
 * are the Go backend's (merchant PLAN Part 3); this only reads. Unassigned or
 * escalated: a claimed case already has an owner working it.
 */
export async function hasOpenComplianceIssuesForCountries(countryIds: string[]): Promise<boolean> {
  if (countryIds.length === 0) return false
  const openCase = await prisma.merchantComplianceCase.findFirst({
    where : { status: { in: ["OPEN", "ESCALATED"] }, merchant: { countryId: { in: countryIds } } },
    select: { id: true },
  })
  return !!openCase
}
