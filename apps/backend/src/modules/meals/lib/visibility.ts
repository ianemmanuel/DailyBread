import { Prisma, MealStatus, MenuItemStatus } from "@repo/db"
import { CUSTOMER_VISIBLE_REVIEW_STATUSES } from "@/lib/moderation/customerVisibility"

/*
 * Which dishes a customer may see — the meals half of marketplace visibility.
 *
 * Owned here because every condition is a fact about a MenuItem or a Meal and
 * its lifecycle. The OUTLET half (merchant live, outlet cleared, zone may trade)
 * is composed by whoever reads for customers, and embeds SELLABLE_MEAL_WHERE
 * rather than restating it. One definition, so a dish a customer can add to a
 * basket is always a dish the storefront shows.
 */

/**
 * A dish that may be shown at all.
 *
 * Note what is NOT here: Meal.isAvailable and soldOutUntil (isInStock). A dish that is 86'd today is still
 * SHOWN, greyed out with a reason — exactly as Uber Eats and DoorDash do —
 * because hiding it makes a regular think the restaurant stopped selling their
 * usual. Availability is a presentation flag, not a visibility one. The cart is
 * where it becomes a refusal.
 */
export const SELLABLE_MENU_ITEM_WHERE = {
  deletedAt   : null,
  // A combo is made of other dishes to pick from, which no customer page can show
  // yet: it is sold from Part 3 of the Go backend's docs/menu/PLAN.md on.
  isCombo     : false,
  // Drafts are not on the menu yet, and archived items are off it.
  status      : MenuItemStatus.ACTIVE,
  adminStatus : MealStatus.ACTIVE,
  reviewStatus: { in: CUSTOMER_VISIBLE_REVIEW_STATUSES },
  /*
   * No live option group whose review hides it: an item cannot sell with a
   * choice silently missing. Mirrored by the Go backend's own rule
   * (catalogue/internal/store, checked by TestCatalogueBlockersAgree there). An
   * add-on's review is not here: an add-on is always optional, so it is
   * dropped from the choices instead (choices.ts).
   */
  modifierGroups: {
    none: { group: { deletedAt: null, reviewStatus: { notIn: CUSTOMER_VISIBLE_REVIEW_STATUSES } } },
  },
} satisfies Prisma.MenuItemWhereInput

/**
 * One dish AT one outlet. The outlet-level row plus its catalog entry.
 *
 * Two ERP controls live on this row, and both gate visibility here: the
 * listing's own adminStatus (a suspension at this outlet) and adminHiddenAt (a
 * quiet delisting). Neither is the merchant's isAvailable, which stays a
 * presentation flag (see above) — the merchant's switch and the platform's
 * verdict are separate columns so neither can overwrite the other.
 */
export const SELLABLE_MEAL_WHERE = {
  deletedAt    : null,
  adminStatus  : MealStatus.ACTIVE,
  adminHiddenAt: null,
  menuItem     : SELLABLE_MENU_ITEM_WHERE,
} satisfies Prisma.MealWhereInput
