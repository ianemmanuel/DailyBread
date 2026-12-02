import { Router } from "express"
import {
  handleUpsertDocument,
  handleDeleteDocument,
  handleGetApplicationDocuments,
  handlePreviewDocument,
  handlePresignUpload,
} from "../../controllers/merchant.document.controller"

const documentRouter: Router = Router()

//* /api/merchants/v1/documents
documentRouter.post("/presign", handlePresignUpload)
documentRouter.post("/upsert", handleUpsertDocument)
documentRouter.delete("/delete/:id", handleDeleteDocument) 
documentRouter.get("/:id/preview", handlePreviewDocument)
documentRouter.get("/requirements", handleGetApplicationDocuments)

export default documentRouter