import { Router } from "express"
import { AdminPermissions } from "@repo/types/enums"
import { requirePermission } from "@/modules/admin/middleware"
import {
  handleListMerchantTypes,
  handleGetMerchantType,
  handleCreateMerchantType,
  handleUpdateMerchantType,
  handleActivateMerchantType,
  handleDeactivateMerchantType,
  handleGetMerchantTypeStats,
  handleGetMerchantTypeAdoption,
} from "../../controllers/admin.merchantType.controller"

const merchantTypeRouter: Router = Router()

const READ  = requirePermission(AdminPermissions.SETTINGS_MERCHANT_TYPES_READ)
const WRITE = requirePermission(AdminPermissions.SETTINGS_MERCHANT_TYPES_WRITE)

merchantTypeRouter.get("/", READ, handleListMerchantTypes)
merchantTypeRouter.post("/", WRITE, handleCreateMerchantType)
// Registered before /:merchantTypeId — "adoption" would otherwise be parsed
// as a merchantTypeId (and 404 or resolve as a slug), same ordering rule as
// admin.country.routes.ts's /insights/onboarding.
merchantTypeRouter.get("/adoption", READ, handleGetMerchantTypeAdoption)
merchantTypeRouter.get("/:merchantTypeId", READ, handleGetMerchantType)
merchantTypeRouter.get("/:merchantTypeId/stats", READ, handleGetMerchantTypeStats)
merchantTypeRouter.patch("/:merchantTypeId", WRITE, handleUpdateMerchantType)
merchantTypeRouter.patch("/:merchantTypeId/activate", WRITE, handleActivateMerchantType)
merchantTypeRouter.patch("/:merchantTypeId/deactivate", WRITE, handleDeactivateMerchantType)

export default merchantTypeRouter
