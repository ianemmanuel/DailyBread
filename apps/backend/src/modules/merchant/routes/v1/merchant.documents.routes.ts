import { Router } from "express"
import {
  handleUpsertDocument,
  handleDeleteDocument,
  handleGetApplicationDocuments,
  handlePreviewDocument,
  handlePresignUpload,
} from "../../controllers/merchant.document.controller"
import {
  handlePresignOutletApplicationDocument,
  handleUpsertOutletApplicationDocument,
  handleDeleteOutletApplicationDocument,
  handlePreviewOutletApplicationDocument,
} from "../../controllers/merchant.outletApplicationDocument.controller"
import { requireMerchantPermission } from "../../middlewares"

const documentRouter: Router = Router()

//* An outlet application's documents (merchant PLAN 2.5): whoever may apply for an outlet
//* (outlets.manage, the Go backend's gate) uploads what it needs.
const ofOutletApplication = requireMerchantPermission("outlets.manage")
documentRouter.post("/outlet-applications/:applicationId/presign", ofOutletApplication, handlePresignOutletApplicationDocument)
documentRouter.post("/outlet-applications/:applicationId/upsert", ofOutletApplication, handleUpsertOutletApplicationDocument)
documentRouter.get("/outlet-applications/:applicationId/:documentId/preview", ofOutletApplication, handlePreviewOutletApplicationDocument)
documentRouter.delete("/outlet-applications/:applicationId/:documentId", ofOutletApplication, handleDeleteOutletApplicationDocument)

//* The applicant's merchant application: /api/merchant/v1/documents
documentRouter.post("/presign", handlePresignUpload)
documentRouter.post("/upsert", handleUpsertDocument)
documentRouter.delete("/delete/:id", handleDeleteDocument) 
documentRouter.get("/:id/preview", handlePreviewDocument)
documentRouter.get("/requirements", handleGetApplicationDocuments)

export default documentRouter