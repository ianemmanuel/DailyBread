import type { Request, RequestHandler } from "express"
import { getMerchantAccount } from "@/helpers/auth/merchantAuth"
import { sendSuccess } from "@/helpers/api-response/response"
import { getMenuPricing, menuItemIdsFrom } from "../services/menuPricing.service"
import type { MerchantOffers } from "../lib/pricing/offers"

/*
 * Identity arrives ALREADY AUTHORIZED. The merchant module's auth chain and its
 * requireMerchantState("ACTIVE") gate run at the mount (merchant/routes/v1), so
 * nothing here re-checks who the caller is — every service call then scopes
 * by this merchant id, which is the domain's own ownership check.
 */

/** The merchant ACCOUNT id, resolved the same way every other merchant controller
 *  does it — a catalogue belongs to the business, not to one merchant user. */
async function merchantIdOf(req: Request): Promise<string> {
  const auth = await getMerchantAccount(req)
  return auth.merchantAccount.id
}

/*
 * Offers are MERCHANT data (authored in the merchant module) and meals imports
 * nothing from merchant, so the merchant module supplies this function when it
 * mounts the router: it hands over the merchant's offers, and meals prices them
 * with the same evaluator the storefront and cart use (lib/pricing/offers.ts).
 */
export type OfferPreview = (merchantId: string) => Promise<MerchantOffers>

//* GET /merchant/v1/menu-pricing?menuItemIds=a,b
export function menuPricingHandler(offerPreview: OfferPreview): RequestHandler {
  return async (req, res, next) => {
    try {
      const merchantId = await merchantIdOf(req)
      const pricing = await getMenuPricing(merchantId, menuItemIdsFrom(req.query.menuItemIds), () => offerPreview(merchantId))
      return sendSuccess(res, pricing, "Pricing fetched")
    } catch (err) { next(err) }
  }
}
