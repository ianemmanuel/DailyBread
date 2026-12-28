import { prisma } from "@repo/db"
import { ApiError } from "@/middleware/error"
import { getCountryTaxProfile, resolveRateBps } from "@/modules/tax"
import { getCurrencyForCountry } from "@/modules/finance"
import { deriveDiscountState } from "@/lib/pricing/discount"
import { computeTax, formatRateBps } from "@/lib/pricing/tax"
import {
  effectivePercentBps, offerAppliesAtAnyOutlet, offerCoversItem, offerLabel, priceAtOutlet,
  sortOffersStable, type OutletClock, type MerchantOffers,
} from "../lib/pricing/offers"
import { OUTLET_PRICE_SELECT } from "../lib/menu.rules"
import { loadOutletClocks } from "./outletClocks.service"

/*
 * What the merchant's items COST: tax, and the offers on them, per outlet.
 *
 * The items themselves are the Go backend's (/merchant/v1/catalogue). Offers and
 * tax are still here, so this is the one read the Merchant Portal joins to
 * them by id. Every figure is computed exactly as the storefront computes it:
 * a merchant is never shown a price their customer does not pay.
 */

/** One page of items. */
export const MAX_PRICED_ITEMS = 200

/** `?menuItemIds=a,b` (or repeated). Absent = the tax settings alone. */
export function menuItemIdsFrom(raw: unknown): string[] {
  if (raw === undefined || raw === "") return []
  const parts = Array.isArray(raw) ? raw : [raw]
  if (!parts.every((p): p is string => typeof p === "string")) {
    throw new ApiError(400, "menuItemIds must be a list of ids", "INVALID_FIELD")
  }
  const ids = [...new Set(parts.flatMap((p) => p.split(",")).map((id) => id.trim()).filter(Boolean))]
  if (ids.length > MAX_PRICED_ITEMS) {
    throw new ApiError(400, `Ask about up to ${MAX_PRICED_ITEMS} items at a time.`, "TOO_MANY_ITEMS")
  }
  return ids
}

/** The merchant's tax settings, and the figures of the items asked about. An id
 *  that is not one of the merchant's live items is simply not in the answer. */
export async function getMenuPricing(merchantId: string, itemIds: readonly string[], source: () => Promise<MerchantOffers>) {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: { countryId: true },
  })
  if (!merchant) throw new ApiError(404, "Merchant account not found", "NOT_FOUND")

  const [taxProfile, rates] = await Promise.all([
    getCountryTaxProfile(merchant.countryId),
    prisma.countryTaxRate.findMany({
      where  : { countryId: merchant.countryId, status: "ACTIVE", taxCategory: { deletedAt: null } },
      orderBy: [{ isStandard: "desc" }, { taxCategory: { name: "asc" } }],
      select : {
        rateBps    : true,
        isStandard : true,
        taxCategory: { select: { id: true, name: true, description: true } },
      },
    }),
  ])
  const tax = {
    /** Whether a typed price already contains tax; never assumed. */
    pricesIncludeTax: taxProfile.pricesIncludeTax,
    /** "VAT" / "GST" / "Sales Tax", verbatim from the market. */
    label           : taxProfile.taxName ?? "Tax",
    /** Null when the country has set no standard rate: tax is not configured,
     *  which is not the same as zero. */
    standardRateBps : taxProfile.standardRateBps,
    /** Rated categories only. */
    categories      : rates.map((r) => ({
      id         : r.taxCategory.id,
      name       : r.taxCategory.name,
      description: r.taxCategory.description,
      rateBps    : r.rateBps,
      rateLabel  : formatRateBps(r.rateBps),
      isStandard : r.isStandard,
    })),
  }
  if (itemIds.length === 0) return { tax, items: [] }

  const [items, currency, clocksByMerchant, { offers: unsorted, merchantIsLive }] = await Promise.all([
    prisma.menuItem.findMany({
      where : { id: { in: [...itemIds] }, merchantId, deletedAt: null },
      select: {
        id: true, basePriceMinor: true, taxCategoryId: true,
        outletMeals: { where: { deletedAt: null }, select: { id: true, outletId: true, ...OUTLET_PRICE_SELECT } },
      },
    }),
    getCurrencyForCountry(merchant.countryId),
    loadOutletClocks([merchantId]),
    source(),
  ])
  const offers = sortOffersStable(unsorted)
  const clocks = new Map((clocksByMerchant.get(merchantId) ?? []).map((c) => [c.id, c]))
  const now    = new Date()

  return {
    tax,
    items: items.map((item) => {
      // Null when the country has set no rate: saying nothing is honest,
      // inventing a zero is not.
      const rateBps = resolveRateBps(taxProfile, item.taxCategoryId)
      // An outlet whose clock is unknown gets no offer rather than a guessed one.
      const itemClocks = item.outletMeals
        .map((m) => clocks.get(m.outletId))
        .filter((c): c is OutletClock => c !== undefined)
      return {
        id : item.id,
        tax: rateBps === null ? null : {
          ...computeTax(item.basePriceMinor, rateBps, taxProfile.pricesIncludeTax),
          rateLabel: formatRateBps(rateBps),
          label    : tax.label,
          inclusive: taxProfile.pricesIncludeTax,
        },
        /*
         * The offers ON this item, scheduled and paused ones included, so a
         * merchant knows one is coming or why it is not running. No price
         * here: what a customer pays differs by outlet, so it is on each
         * outlet below. Percentage offers only: an amount off the ORDER is a
         * basket rule with no price per item.
         */
        discounts: offers.filter((offer) => offerCoversItem(offer, item.id)).map((offer) => ({
          id        : offer.id,
          /** The merchant's own label for it. */
          name      : offer.name,
          /** What a CUSTOMER is told it is. */
          label     : offerLabel(offer, currency),
          /** After the platform ceiling: what it can actually take. */
          percentBps: effectivePercentBps(offer),
          state     : deriveDiscountState(offer, now, merchantIsLive),
          /** True when it takes money off at ANY of this item's outlets now. */
          appliesNow: offerAppliesAtAnyOutlet(offer, itemClocks, merchantIsLive, now),
        })),
        /** What a customer at each outlet pays right now. */
        outlets: item.outletMeals.map((m) => ({
          offeringId: m.id,
          outletId  : m.outletId,
          pricing   : priceAtOutlet({
            menuItemId        : item.id,
            basePriceMinor    : item.basePriceMinor,
            priceRule         : m,
            outlet            : clocks.get(m.outletId) ?? { id: m.outletId, timeZone: "UTC" },
            offers            : clocks.has(m.outletId) ? offers : [],
            merchantIsLive,
            now,
            currency,
          }),
        })),
      }
    }),
  }
}
