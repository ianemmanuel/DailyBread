import type { Request, RequestHandler } from "express"
import { getMerchantAccount } from "@/helpers/auth/merchantAuth"
import { sendSuccess } from "@/helpers/api-response/response"
import { presignMenuImage, discardMenuImage } from "../services/images.service"
import { getMenuPricing, menuItemIdsFrom } from "../services/menuPricing.service"
import {
  listMenus, listOutletMealsForMenu, getMenu, createMenu, updateMenu,
} from "../services/menus.service"
import type { MerchantOffers } from "../lib/pricing/offers"

/*
 * Every handler destructures the body field by field rather than spreading it
 * (principle 7).
 *
 * Identity arrives ALREADY AUTHORIZED. The merchant module's auth chain and its
 * requireMerchantState("ACTIVE") gate run at the mount (merchant/routes/v1), so
 * nothing here re-checks who the caller is — every service call then scopes
 * by this merchant id, which is the domain's own ownership check.
 */

/** The merchant ACCOUNT id, resolved the same way every other merchant controller
 *  does it — a menu belongs to the business, not to one merchant user. */
async function merchantIdOf(req: Request): Promise<string> {
  const auth = await getMerchantAccount(req)
  return auth.merchantAccount.id
}

// ─── Pricing ─────────────────────────────────────────────────────────────────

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

// ─── Menu logos ──────────────────────────────────────────────────────────────

//* POST /merchant/v1/menu/images/presign
export const handlePresignMenuImage: RequestHandler = async (req, res, next) => {
  try {
    const result = await presignMenuImage(await merchantIdOf(req), {
      contentType: req.body?.contentType,
      fileSize   : req.body?.fileSize,
    })
    return sendSuccess(res, result, "Upload URL created")
  } catch (err) { next(err) }
}

//* DELETE /merchant/v1/menu/images
export const handleDiscardMenuImage: RequestHandler = async (req, res, next) => {
  try {
    const result = await discardMenuImage(await merchantIdOf(req), req.body?.storageKey)
    return sendSuccess(res, result, "Image discarded")
  } catch (err) { next(err) }
}

// ─── Menus ───────────────────────────────────────────────────────────────────

/*
 * Field by field, never spread (principle 7). `outletId` is mapped on update
 * too — only so the service can REFUSE a change, rather than a dropped field
 * letting a client believe the menu moved (bug class #1).
 */
function menuInputFrom(body: Record<string, unknown> | undefined) {
  return {
    outletId   : body?.outletId,
    name       : body?.name,
    description: body?.description,
    imageKey   : body?.imageKey,
    mealIds    : body?.mealIds,
  }
}

//* GET /merchant/v1/menu/menus?outletId=
export const handleListMenus: RequestHandler = async (req, res, next) => {
  try {
    const menus = await listMenus(await merchantIdOf(req), { outletId: req.query.outletId })
    return sendSuccess(res, menus, "Menus fetched")
  } catch (err) { next(err) }
}

//* GET /merchant/v1/menu/menus/outlet-meals?outletId= — what a menu there may list
export const handleListOutletMealsForMenu: RequestHandler = async (req, res, next) => {
  try {
    const result = await listOutletMealsForMenu(await merchantIdOf(req), req.query.outletId)
    return sendSuccess(res, result, "Meals fetched")
  } catch (err) { next(err) }
}

//* GET /merchant/v1/menu/menus/:menuId
export const handleGetMenu: RequestHandler = async (req, res, next) => {
  try {
    return sendSuccess(res, await getMenu(await merchantIdOf(req), req.params.menuId!), "Menu fetched")
  } catch (err) { next(err) }
}

//* POST /merchant/v1/menu/menus
export const handleCreateMenu: RequestHandler = async (req, res, next) => {
  try {
    const menu = await createMenu(await merchantIdOf(req), menuInputFrom(req.body))
    return sendSuccess(res, menu, "Menu created", 201)
  } catch (err) { next(err) }
}

//* PUT /merchant/v1/menu/menus/:menuId
export const handleUpdateMenu: RequestHandler = async (req, res, next) => {
  try {
    const menu = await updateMenu(await merchantIdOf(req), req.params.menuId!, menuInputFrom(req.body))
    return sendSuccess(res, menu, "Menu updated")
  } catch (err) { next(err) }
}
