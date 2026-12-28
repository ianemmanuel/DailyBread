import { Router } from "express"
import { type OfferPreview, menuPricingHandler } from "../controllers/meals.merchant.controller"

/*
 * The one merchant-facing route left here, mounted by the merchant module:
 * items, menus and everything else of the catalogue are the Go backend's
 * (/merchant/v1/catalogue).
 *
 * Deliberately gate-free: the merchant module's auth chain, its
 * requireMerchantState("ACTIVE") and its role gate run at the mount, because
 * authentication and merchant lifecycle state are merchant concerns and meals
 * imports nothing from merchant.
 */

/** GET /merchant/v1/menu-pricing — tax settings, and what the items asked about
 *  cost at each outlet. `offerPreview` is the merchant module's own (OfferPreview). */
export function createMenuPricingRouter(deps: { offerPreview: OfferPreview }): Router {
  const r: Router = Router()
  r.get("/", menuPricingHandler(deps.offerPreview))
  return r
}
