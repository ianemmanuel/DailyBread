import { Router } from "express"
import { AdminPermissions } from "@repo/types/enums"
import { requirePermission, requireAnyPermission } from "@/modules/admin/middleware"
import {
  handleListMenusForAdmin,
  handleGetMenuForAdmin,
  handleReasonsForAction,
  handleReasonLibrary,
  handleReasonDetail,
} from "../controllers/meals.admin.controller"

/*
 * What the ERP still reads here, mounted by the admin v1 router at
 * /admin/v1/merchants/meals: outlets' menus and the reason library. Items,
 * listings, groups, add-ons, their review, sanctions and escalations are the Go
 * backend's (/admin/v1/catalogue).
 *
 * The admin module runs its full auth chain (token → user → active →
 * permissions → scope) before `/v1`, so every route here arrives with
 * req.adminPermissions and req.adminScope already derived. The permission gate
 * is per route; the geographic scope is enforced in the service, per call.
 */
const mealsAdminRouter: Router = Router()

const MEALS_READ = requirePermission(AdminPermissions.MERCHANTS_MEALS_READ)

// Merchant menus are READ-ONLY to the ERP: the service has no admin write
// function, so a POST/PUT/DELETE here matches no route.
mealsAdminRouter.get("/menus",         MEALS_READ, handleListMenusForAdmin)
mealsAdminRouter.get("/menus/:menuId", MEALS_READ, handleGetMenuForAdmin)

mealsAdminRouter.get("/reasons/library",     MEALS_READ, handleReasonLibrary)
mealsAdminRouter.get("/reasons/library/:id", MEALS_READ, handleReasonDetail)
// Reasons for an action are what an ACTING admin needs: a moderator (send back,
// hide) or an enforcer (suspend, ban). The service then requires the key that
// governs the requested action (lib/reasons/reason-actions.ts).
mealsAdminRouter.get("/reasons", requireAnyPermission([AdminPermissions.MERCHANTS_MEALS_MODERATE, AdminPermissions.MERCHANTS_MEALS_ENFORCE]), handleReasonsForAction)

export default mealsAdminRouter
