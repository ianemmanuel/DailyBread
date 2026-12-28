import { ModifierGroupKind, type Prisma } from "@repo/db"
import { CUSTOMER_VISIBLE_REVIEW_STATUSES } from "@/lib/moderation/customerVisibility"

/*
 * What a customer may choose on a dish: the ONE reading of a dish's groups,
 * used by the storefront (which shows it) and the cart (which prices it), so a
 * choice that can be seen is a choice that can be bought, at the price shown.
 *
 * A choice is either the group's own words, or an ADD-ON the merchant sells in
 * several groups. An add-on's choice takes its name from the add-on, and its
 * price too unless this group sets its own.
 */

/** Everything a reader must fetch for `customerGroups`. */
export const CUSTOMER_GROUPS_SELECT = {
  orderBy: { position: "asc" },
  select : {
    group: {
      select: {
        id: true, name: true, description: true, kind: true,
        minSelect: true, maxSelect: true, deletedAt: true, reviewStatus: true,
        options: {
          where  : { deletedAt: null },
          orderBy: { position: "asc" },
          select : {
            id: true, name: true, priceDeltaMinor: true, isAvailable: true,
            addOn: { select: { id: true, name: true, priceMinor: true, isAvailable: true, archivedAt: true, reviewStatus: true } },
          },
        },
      },
    },
  },
} satisfies Prisma.MenuItem$modifierGroupsArgs

type GroupLink  = Prisma.MenuItemModifierGroupGetPayload<{ select: typeof CUSTOMER_GROUPS_SELECT["select"] }>
type ChoiceRow  = GroupLink["group"]["options"][number]

/** What ONE outlet is out of (services/outletSoldOut.service.ts). */
export interface SoldOutHere {
  optionIds: ReadonlySet<string>
  addOnIds : ReadonlySet<string>
}

export interface CustomerChoice {
  id             : string
  name           : string
  priceDeltaMinor: number
  /** False = sold out, everywhere or at this outlet: shown and marked, never hidden. */
  isAvailable    : boolean
}

export interface CustomerGroup {
  id         : string
  name       : string
  description: string | null
  minSelect  : number
  maxSelect  : number
  options    : CustomerChoice[]
}

/** One choice as a customer of an outlet meets it, or null when it is not theirs to see: its
 *  add-on is archived, or has not passed review. */
export function presentChoice(choice: ChoiceRow, soldOut: SoldOutHere): CustomerChoice | null {
  const { addOn } = choice
  if (addOn && (addOn.archivedAt !== null || !CUSTOMER_VISIBLE_REVIEW_STATUSES.includes(addOn.reviewStatus))) return null
  const name  = addOn?.name ?? choice.name
  const price = choice.priceDeltaMinor ?? addOn?.priceMinor
  // The database refuses such a row (ModifierOption's CHECK); never guess a price.
  if (name == null || price == null) return null
  return {
    id             : choice.id,
    name,
    priceDeltaMinor: price,
    isAvailable    : choice.isAvailable && !soldOut.optionIds.has(choice.id)
      && (!addOn || (addOn.isAvailable && !soldOut.addOnIds.has(addOn.id))),
  }
}

/**
 * The dish's groups in the merchant's order. A group whose review hides it is
 * left out; so is an add-on group with nothing left to offer. Losing an add-on
 * lowers how many a customer may pick; it never makes a dish impossible to
 * order, because an add-on group is always optional.
 */
export function customerGroups(links: readonly GroupLink[], soldOut: SoldOutHere): CustomerGroup[] {
  return links.flatMap(({ group }) => {
    if (group.deletedAt !== null || !CUSTOMER_VISIBLE_REVIEW_STATUSES.includes(group.reviewStatus)) return []
    const options = group.options.map((o) => presentChoice(o, soldOut)).filter((c): c is CustomerChoice => c !== null)
    const isAddOns = group.kind === ModifierGroupKind.ADD_ON
    if (isAddOns && options.length === 0) return []
    return [{
      id: group.id, name: group.name, description: group.description, minSelect: group.minSelect,
      maxSelect: isAddOns ? Math.min(group.maxSelect, options.length) : group.maxSelect,
      options,
    }]
  })
}

/** Whether every group a customer must choose from still has enough to choose:
 *  a dish that fails this is sold out, whatever its own switch says. */
export function canBeChosen(groups: readonly CustomerGroup[]): boolean {
  return groups.every((g) => g.options.filter((o) => o.isAvailable).length >= g.minSelect)
}
