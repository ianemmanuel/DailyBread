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

const outletRouter: Router = Router()

//* /api/merchants/v1/outlets

outletRouter.get("/",    handleListOutlets)
outletRouter.get("/cities", handleListOutletCities)
outletRouter.post("/",   handleCreateOutlet)

outletRouter.get("/:id",    handleGetOutlet)
outletRouter.patch("/:id",  handleUpdateOutlet)

//* Activation / closure
outletRouter.post("/:id/deactivate",         handleDeactivateOutlet)
outletRouter.post("/:id/reactivate",         handleReactivateOutlet)
outletRouter.post("/:id/close-temporarily",  handleCloseOutletTemporarily)
outletRouter.post("/:id/reopen",             handleReopenOutlet)

//* Other operations
outletRouter.post("/:id/set-primary",        handleSetPrimaryOutlet)
outletRouter.put("/:id/operating-hours",     handleSetOperatingHours)

//* OUTLET-scoped documents (health permit, etc.)
outletRouter.get("/:id/documents/status",             handleGetOutletDocumentStatus)
outletRouter.post("/:id/documents/presign",           handlePresignOutletDocumentUpload)
outletRouter.post("/:id/documents/upsert",            handleUpsertOutletDocument)
outletRouter.get("/:id/documents/:documentId/preview", handleGetOutletDocumentPreview)

//* Premises inspections (read-only for the merchant)
outletRouter.get("/:id/inspections", handleGetOutletInspections)

export default outletRouter