import { Router } from "express"
import {
  handleListOutlets,
  handleListOutletCities,
  handleGetOutlet,
  handleCreateOutlet,
  handleUpdateOutlet,
  handleDeactivateOutlet,
  handleReactivateOutlet,
  handleCloseOutletTemporarily,
  handleReopenOutlet,
  handleSetPrimaryOutlet,
  handleSetOperatingHours,
} from "../../controllers/merchant.outlet.controller"
import {
  handleGetOutletDocumentStatus,
  handlePresignOutletDocumentUpload,
  handleUpsertOutletDocument,
  handleGetOutletDocumentPreview,
  handleGetOutletInspections,
} from "../../controllers/merchant.outletDocument.controller"

import { requireMerchantPermission, requireOutletPermission } from "../../middlewares"

const outletRouter: Router = Router()

//* /api/merchants/v1/outlets

outletRouter.get("/",    requireMerchantPermission("outlets.read"), handleListOutlets)
outletRouter.get("/cities", requireMerchantPermission("outlets.read"), handleListOutletCities)
outletRouter.post("/",   requireMerchantPermission("outlets.manage"), handleCreateOutlet)

outletRouter.get("/:id",    requireOutletPermission("outlets.read"), handleGetOutlet)
outletRouter.patch("/:id",  requireOutletPermission("outlets.manage"), handleUpdateOutlet)

//* Activation / closure
outletRouter.post("/:id/deactivate",         requireOutletPermission("outlets.availability.manage"), handleDeactivateOutlet)
outletRouter.post("/:id/reactivate",         requireOutletPermission("outlets.availability.manage"), handleReactivateOutlet)
outletRouter.post("/:id/close-temporarily",  requireOutletPermission("outlets.availability.manage"), handleCloseOutletTemporarily)
outletRouter.post("/:id/reopen",             requireOutletPermission("outlets.availability.manage"), handleReopenOutlet)

//* Other operations
outletRouter.post("/:id/set-primary",        requireOutletPermission("outlets.manage"), handleSetPrimaryOutlet)
outletRouter.put("/:id/operating-hours",     requireOutletPermission("outlets.hours.manage"), handleSetOperatingHours)

//* OUTLET-scoped documents (health permit, etc.)
outletRouter.get("/:id/documents/status",             requireOutletPermission("documents.manage"), handleGetOutletDocumentStatus)
outletRouter.post("/:id/documents/presign",           requireOutletPermission("documents.manage"), handlePresignOutletDocumentUpload)
outletRouter.post("/:id/documents/upsert",            requireOutletPermission("documents.manage"), handleUpsertOutletDocument)
outletRouter.get("/:id/documents/:documentId/preview", requireOutletPermission("documents.manage"), handleGetOutletDocumentPreview)

//* Premises inspections (read-only for the merchant)
outletRouter.get("/:id/inspections", requireOutletPermission("outlets.read"), handleGetOutletInspections)

export default outletRouter