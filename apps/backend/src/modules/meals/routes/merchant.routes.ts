import { Router, type Request, type RequestHandler } from "express"
import {
  menuItemHandlers,
  type OfferPreview,
  handleGetMenuContext,
  handleListMenuSections,
  handleCreateMenuSection,
  handlePresignMealImage,
  handleDiscardMealImage,
  handleSetMealAvailability,
  handleSetMenuItemArchived,
  handleDeleteMenuItem,
  handleListModifierGroups,
  handleGetModifierGroup,
  handleRetiredModifierGroupWrite,
  handleListMenus,
  handleListOutletMealsForMenu,
  handleGetMenu,
  handleCreateMenu,
  handleUpdateMenu,
  handleSetModifierOptionAvailability,
  handleRenameMenuSection,
  handleDeleteMenuSection,
  handleReorderMenuSections,
  handleReorderMenuItems,
} from "../controllers/meals.merchant.controller"

/*
 * The merchant-facing menu API, mounted by the merchant module at
 * /merchant/v1/menu — the URLs are unchanged by the move into this module.
 *
 * Deliberately gate-free: the merchant module's auth chain and its
 * requireMerchantState("ACTIVE") run at the mount, because authentication and
 * merchant lifecycle state are merchant concerns and meals imports nothing from
 * merchant. ACTIVE (authoring), not go-live: a merchant builds their menu while
 * banking is still being verified, and nothing here puts a dish in front of a
 * customer.
 *
 * `offerPreview` is the merchant module's own offer preview, composed onto every
 * dish response — see OfferPreview.
 */
export function createMealsMerchantRouter(deps: { offerPreview: OfferPreview }): Router {
  const menuRouter: Router = Router()
  const {
    handleListMenuItems, handleGetMenuItem, handleCreateMenuItem, handleUpdateMenuItem,
  } = menuItemHandlers(deps.offerPreview)

  //* Everything the meal form needs to render: currency, outlets, sections, tags.
  menuRouter.get("/context", handleGetMenuContext)

  menuRouter.get ("/sections", handleListMenuSections)
  menuRouter.post("/sections", handleCreateMenuSection)
  //* Registered BEFORE /sections/:sectionId so the literal segment wins — the
  //* same ordering rule /outlets/cities needed.
  menuRouter.put   ("/sections/order",       handleReorderMenuSections)
  menuRouter.patch ("/sections/:sectionId",  handleRenameMenuSection)
  menuRouter.delete("/sections/:sectionId",  handleDeleteMenuSection)

  //* Images. Same presign → PUT to R2 → submit the key pipeline as documents,
  //* payout proofs and profile media; the backend never sees the bytes.
  //* Registered before /items/:itemId is irrelevant here (different prefix), but
  //* both live above the parameterised meal routes for readability.
  menuRouter.post  ("/images/presign", handlePresignMealImage)
  menuRouter.delete("/images",         handleDiscardMealImage)

  menuRouter.get ("/items",         handleListMenuItems)
  menuRouter.post("/items",         handleCreateMenuItem)
  //* Before /items/:itemId, same reason as /sections/order above.
  menuRouter.put ("/items/order",   handleReorderMenuItems)
  menuRouter.get ("/items/:itemId", handleGetMenuItem)
  menuRouter.put ("/items/:itemId", handleUpdateMenuItem)
  //* Lifecycle. Archive is reversible and keeps the dish on the merchant's own
  //* menu; delete is soft and takes it off that too. Neither removes anything
  //* the dish references.
  menuRouter.patch ("/items/:itemId/archive", handleSetMenuItemArchived)
  menuRouter.delete("/items/:itemId",         handleDeleteMenuItem)

  //* Modifier groups — what a customer chooses ON a dish. Each belongs to one
  //* dish and is WRITTEN with it (PUT /items/:itemId, `modifierGroups`). These
  //* reads list them across the menu, which is what "copy an existing group"
  //* starts from.
  menuRouter.get   ("/modifier-groups",          handleListModifierGroups)
  menuRouter.get   ("/modifier-groups/:groupId", handleGetModifierGroup)
  menuRouter.post  ("/modifier-groups",          handleRetiredModifierGroupWrite)
  menuRouter.put   ("/modifier-groups/:groupId", handleRetiredModifierGroupWrite)
  menuRouter.delete("/modifier-groups/:groupId", handleRetiredModifierGroupWrite)

  //* Menus — an outlet's named selection of the meals it already sells. Owned
  //* through the outlet; every handler checks ownership in the service. No
  //* delete yet (not requested); no customer route reads these.
  menuRouter.get ("/menus",              handleListMenus)
  menuRouter.post("/menus",              handleCreateMenu)
  //* Before /menus/:menuId, so the literal segment wins.
  menuRouter.get ("/menus/outlet-meals", handleListOutletMealsForMenu)
  menuRouter.get ("/menus/:menuId",      handleGetMenu)
  menuRouter.put ("/menus/:menuId",      handleUpdateMenu)

  // 86-ing (meal and modifier-option availability) is a service action, not a
  // menu edit: it has its own router and its own, narrower gate below.

  return menuRouter
}

/*
 * 86-ing, mounted by the merchant module BEFORE the menu router with the
 * narrower "listings.availability.manage" gate (an OUTLET_MANAGER takes a dish
 * off at an outlet it manages, but may not edit the menu). Meals imports
 * nothing from merchant, so the gate and the member's outlet reach arrive as
 * deps. Anything else falls through to the menu router.
 *
 *  - a meal is one dish at ONE outlet: outside a RESTRICTED member's outlets it
 *    is 404, as someone else's meal is;
 *  - a modifier option belongs to a dish sold at every outlet, so only a member
 *    who reaches every outlet may 86 one.
 */
export function createMealsAvailabilityRouter(deps: {
  gate       : RequestHandler
  outletIds  : (req: Request) => string[] | null
  allOutlets : RequestHandler
}): Router {
  const r: Router = Router()
  r.patch("/modifier-options/:optionId/availability", deps.gate, deps.allOutlets, handleSetModifierOptionAvailability)
  r.patch("/meals/:mealId/availability", deps.gate, (req, res, next) => {
    ;(res.locals as { outletIds?: string[] | null }).outletIds = deps.outletIds(req)
    next()
  }, handleSetMealAvailability)
  return r
}
