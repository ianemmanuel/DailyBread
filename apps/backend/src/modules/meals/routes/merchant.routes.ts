import { Router } from "express"
import {
  type OfferPreview,
  menuPricingHandler,
  handlePresignMenuImage,
  handleDiscardMenuImage,
  handleListMenus,
  handleListOutletMealsForMenu,
  handleGetMenu,
  handleCreateMenu,
  handleUpdateMenu,
} from "../controllers/meals.merchant.controller"

/*
 * The merchant-facing menu API, mounted by the merchant module at
 * /merchant/v1/menu. Only an outlet's MENUS and their logos are left: items,
 * sections, groups, add-ons and availability are the Go backend's
 * (/merchant/v1/catalogue).
 *
 * Deliberately gate-free: the merchant module's auth chain, its
 * requireMerchantState("ACTIVE") and its role gate run at the mount, because
 * authentication and merchant lifecycle state are merchant concerns and meals
 * imports nothing from merchant.
 */
export function createMealsMerchantRouter(): Router {
  const menuRouter: Router = Router()

  //* Menu logos. Presign → PUT to R2 → submit the key; Express never sees the bytes.
  menuRouter.post  ("/images/presign", handlePresignMenuImage)
  menuRouter.delete("/images",         handleDiscardMenuImage)

  //* Menus — an outlet's named selection of the meals it already sells. Owned
  //* through the outlet; every handler checks ownership in the service. No
  //* delete yet (not requested); no customer route reads these.
  menuRouter.get ("/menus",              handleListMenus)
  menuRouter.post("/menus",              handleCreateMenu)
  //* Before /menus/:menuId, so the literal segment wins.
  menuRouter.get ("/menus/outlet-meals", handleListOutletMealsForMenu)
  menuRouter.get ("/menus/:menuId",      handleGetMenu)
  menuRouter.put ("/menus/:menuId",      handleUpdateMenu)

  return menuRouter
}

/** GET /merchant/v1/menu-pricing — tax settings, and what the items asked about
 *  cost at each outlet. `offerPreview` is the merchant module's own (OfferPreview). */
export function createMenuPricingRouter(deps: { offerPreview: OfferPreview }): Router {
  const r: Router = Router()
  r.get("/", menuPricingHandler(deps.offerPreview))
  return r
}
