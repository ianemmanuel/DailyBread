import { Router } from "express"
import {
  handleListOutlets,
  handleListOutletCities,
  handleGetOutlet,
  handleDeactivateOutlet,
  handleReactivateOutlet,
  handleCloseOutletTemporarily,
  handleReopenOutlet,
  handleSetOperatingHours,
} from "../../controllers/merchant.outlet.controller"
import { requireMerchantPermission, requireOutletPermission } from "../../middlewares"

const outletRouter: Router = Router()

//* /api/merchants/v1/outlets

outletRouter.get("/",    requireMerchantPermission("outlets.read"), handleListOutlets)
outletRouter.get("/cities", requireMerchantPermission("outlets.read"), handleListOutletCities)
//* POST /, PATCH /:id and POST /:id/set-primary are the Go backend's (merchant PLAN 1.8), routed by the gateway.

outletRouter.get("/:id",    requireOutletPermission("outlets.read"), handleGetOutlet)

//* Activation / closure
outletRouter.post("/:id/deactivate",         requireOutletPermission("outlets.availability.manage"), handleDeactivateOutlet)
outletRouter.post("/:id/reactivate",         requireOutletPermission("outlets.availability.manage"), handleReactivateOutlet)
outletRouter.post("/:id/close-temporarily",  requireOutletPermission("outlets.availability.manage"), handleCloseOutletTemporarily)
outletRouter.post("/:id/reopen",             requireOutletPermission("outlets.availability.manage"), handleReopenOutlet)

//* Other operations
outletRouter.put("/:id/operating-hours",     requireOutletPermission("outlets.hours.manage"), handleSetOperatingHours)

//* An outlet's documents and inspections are the Go backend's (merchant PLAN Part 3), routed by the gateway.

export default outletRouter