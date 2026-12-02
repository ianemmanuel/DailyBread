import { Router } from "express"
import { AdminPermissions } from "@repo/types/enums"
import { requirePermission } from "@/modules/admin/middleware"
import {
  handleListDocumentTypesForCountry,
  handleGetDocumentType,
  handleCreateDocumentType,
  handleUpdateDocumentType,
  handleActivateDocumentType,
  handleDeactivateDocumentType,
  handleSetDocumentTypeScope,
  handleAssignDocumentTypeToMerchantType,
  handleUpdateDocumentTypeMerchantTypeRequirement,
  handleRemoveDocumentTypeFromMerchantType,
  handleGetRequirementsForCountryAndMerchantType,
} from "../../controllers/admin.documentType.controller"

const documentTypeRouter: Router = Router()

const READ  = requirePermission(AdminPermissions.SETTINGS_DOCUMENTS_READ)
const WRITE = requirePermission(AdminPermissions.SETTINGS_DOCUMENTS_WRITE)

// "Given country X + merchant type Y, what documents are required" —
// same query the live merchant onboarding flow already uses.
documentTypeRouter.get("/requirements", READ, handleGetRequirementsForCountryAndMerchantType)

documentTypeRouter.get("/", READ, handleListDocumentTypesForCountry)
documentTypeRouter.post("/", WRITE, handleCreateDocumentType)
documentTypeRouter.get("/:documentTypeId", READ, handleGetDocumentType)
documentTypeRouter.patch("/:documentTypeId", WRITE, handleUpdateDocumentType)
documentTypeRouter.patch("/:documentTypeId/activate", WRITE, handleActivateDocumentType)
documentTypeRouter.patch("/:documentTypeId/deactivate", WRITE, handleDeactivateDocumentType)
documentTypeRouter.patch("/:documentTypeId/scope", WRITE, handleSetDocumentTypeScope)
documentTypeRouter.post("/:documentTypeId/merchant-types", WRITE, handleAssignDocumentTypeToMerchantType)

// Requirement rows (DocumentTypeMerchantType) are addressed by their own id —
// a document type can be linked to several merchant types, each a separate row.
documentTypeRouter.patch("/requirements/:requirementId", WRITE, handleUpdateDocumentTypeMerchantTypeRequirement)
documentTypeRouter.delete("/requirements/:requirementId", WRITE, handleRemoveDocumentTypeFromMerchantType)

export default documentTypeRouter
