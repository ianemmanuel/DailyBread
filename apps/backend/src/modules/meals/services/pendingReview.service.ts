import { prisma, CatalogueMenuStatus, MenuItemStatus, ProfileReviewStatus } from "@repo/db"

/**
 * Whether anything of the catalogue waits for a review in these countries: the
 * admin session's sidebar dot. The Go backend's session asks the same question
 * (catalogue/internal/store/queries/nav.sql); a draft is in no queue.
 */
export async function hasFlaggedMealsForCountries(countryIds: string[]): Promise<boolean> {
  if (countryIds.length === 0) return false
  const flagged = {
    reviewStatus: ProfileReviewStatus.FLAGGED,
    merchant    : { deletedAt: null, countryId: { in: countryIds } },
  }
  const select = { id: true } as const
  const found = await Promise.all([
    prisma.menuItem.findFirst({ where: { ...flagged, deletedAt: null, status: { not: MenuItemStatus.DRAFT } }, select }),
    prisma.modifierGroup.findFirst({ where: { ...flagged, deletedAt: null }, select }),
    prisma.addOn.findFirst({ where: { ...flagged, archivedAt: null }, select }),
    prisma.catalogueMenu.findFirst({ where: { ...flagged, status: CatalogueMenuStatus.PUBLISHED }, select }),
    prisma.menuSection.findFirst({ where: { ...flagged, deletedAt: null }, select }),
  ])
  return found.some(Boolean)
}
