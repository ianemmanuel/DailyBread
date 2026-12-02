import type { RequestHandler } from "express"
import { DocumentTypeStatus, type DocumentScope } from "@repo/db"
import type { AdminRequest } from "@repo/types/backend"
import { sendSuccess } from "@/helpers/api-response/response"
import { ApiError } from "@/middleware/error"
import {
  listDocumentTypesForCountry,
  getDocumentType,
  createDocumentType,
  updateDocumentType,
  setDocumentTypeStatus,
  setDocumentTypeScope,
  assignDocumentTypeToMerchantType,
  updateDocumentTypeMerchantTypeRequirement,
  removeDocumentTypeFromMerchantType,
  getRequirementsForCountryAndMerchantType,
} from "../services/admin.documentType.service"

export const handleListDocumentTypesForCountry: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    const { countryId, page, pageSize, search, isRequired, scope: docScope, status } = req.query as {
      countryId?: string; page?: string; pageSize?: string; search?: string
      isRequired?: string; scope?: DocumentScope; status?: "ACTIVE" | "INACTIVE" | "DEPRECATED" | "ARCHIVED"
    }

    if (!countryId?.trim()) throw new ApiError(400, "countryId is required", "MISSING_FIELDS")

    const data = await listDocumentTypesForCountry(countryId, adminScope, {
      page      : page ? Number(page) : undefined,
      pageSize  : pageSize ? Number(pageSize) : undefined,
      search,
      isRequired: isRequired === undefined ? undefined : isRequired === "true",
      docScope,
      status,
    })
    return sendSuccess(res, data, "Document types fetched")
  } catch (err) { next(err) }
}

export const handleGetDocumentType: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    const { documentTypeId } = req.params as { documentTypeId: string }
    const data = await getDocumentType(documentTypeId, adminScope)
    return sendSuccess(res, data, "Document type fetched")
  } catch (err) { next(err) }
}

export const handleCreateDocumentType: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const {
      name, description, scope, countryId, cityId,
      isRequired, requiresExpiry, expiryWarningDays, instructions, sampleUrl,
      complianceSeverity, gracePeriodDays, enforcedFrom,
    } = req.body as {
      name?: string; description?: string
      scope?: DocumentScope; countryId?: string; cityId?: string
      isRequired?: boolean; requiresExpiry?: boolean; expiryWarningDays?: number
      instructions?: string; sampleUrl?: string
      complianceSeverity?: "LOW" | "MEDIUM" | "CRITICAL"; gracePeriodDays?: number; enforcedFrom?: string
    }

    if (!name?.trim())      throw new ApiError(400, "name is required", "MISSING_FIELDS")
    if (!countryId?.trim()) throw new ApiError(400, "countryId is required", "MISSING_FIELDS")
    if (scope !== "MERCHANT" && scope !== "OUTLET" && scope !== "CITY") {
      throw new ApiError(400, "scope must be 'MERCHANT', 'OUTLET', or 'CITY'", "INVALID_SCOPE")
    }

    const data = await createDocumentType(
      { name, description, scope, countryId, cityId, isRequired, requiresExpiry, expiryWarningDays, instructions, sampleUrl, complianceSeverity, gracePeriodDays, enforcedFrom },
      adminUser.id,
      adminScope,
    )
    return sendSuccess(res, data, "Document type created", 201)
  } catch (err) { next(err) }
}

export const handleUpdateDocumentType: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { documentTypeId } = req.params as { documentTypeId: string }
    const {
      name, description, scope: docScope, cityId, isRequired, requiresExpiry, expiryWarningDays, instructions, sampleUrl,
      complianceSeverity, gracePeriodDays, enforcedFrom,
    } = req.body as {
      name?: string; description?: string
      scope?: DocumentScope; cityId?: string
      isRequired?: boolean; requiresExpiry?: boolean; expiryWarningDays?: number; instructions?: string; sampleUrl?: string
      complianceSeverity?: "LOW" | "MEDIUM" | "CRITICAL"; gracePeriodDays?: number; enforcedFrom?: string
    }

    const data = await updateDocumentType(
      documentTypeId,
      { name, description, scope: docScope, cityId, isRequired, requiresExpiry, expiryWarningDays, instructions, sampleUrl, complianceSeverity, gracePeriodDays, enforcedFrom },
      adminUser.id,
      adminScope,
    )
    return sendSuccess(res, data, "Document type updated")
  } catch (err) { next(err) }
}

export const handleActivateDocumentType: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { documentTypeId } = req.params as { documentTypeId: string }
    const data = await setDocumentTypeStatus(documentTypeId, DocumentTypeStatus.ACTIVE, adminUser.id, adminScope)
    return sendSuccess(res, data, "Document type activated")
  } catch (err) { next(err) }
}

export const handleDeactivateDocumentType: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { documentTypeId } = req.params as { documentTypeId: string }
    const { reason } = req.body as { reason?: string }
    const data = await setDocumentTypeStatus(documentTypeId, DocumentTypeStatus.INACTIVE, adminUser.id, adminScope, reason)
    return sendSuccess(res, data, "Document type deactivated")
  } catch (err) { next(err) }
}

export const handleSetDocumentTypeScope: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { documentTypeId } = req.params as { documentTypeId: string }
    const { scope: docScope } = req.body as { scope?: "MERCHANT" | "OUTLET" }

    if (docScope !== "MERCHANT" && docScope !== "OUTLET") {
      throw new ApiError(400, "scope must be MERCHANT or OUTLET", "MISSING_FIELDS")
    }

    const data = await setDocumentTypeScope(documentTypeId, docScope, adminUser.id, adminScope)
    return sendSuccess(res, data, "Document scope updated")
  } catch (err) { next(err) }
}

//* ─── Merchant type requirements ───────────────────────────────────────────

export const handleAssignDocumentTypeToMerchantType: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { documentTypeId } = req.params as { documentTypeId: string }
    const { merchantTypeId, isRequired } = req.body as { merchantTypeId?: string; isRequired?: boolean }

    if (!merchantTypeId?.trim()) throw new ApiError(400, "merchantTypeId is required", "MISSING_FIELDS")

    const data = await assignDocumentTypeToMerchantType(documentTypeId, merchantTypeId, isRequired, adminUser.id, adminScope)
    return sendSuccess(res, data, "Document type assigned to merchant type", 201)
  } catch (err) { next(err) }
}

export const handleUpdateDocumentTypeMerchantTypeRequirement: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { requirementId } = req.params as { requirementId: string }
    const { isRequired } = req.body as { isRequired?: boolean }

    if (typeof isRequired !== "boolean") throw new ApiError(400, "isRequired must be a boolean", "MISSING_FIELDS")

    const data = await updateDocumentTypeMerchantTypeRequirement(requirementId, isRequired, adminUser.id, adminScope)
    return sendSuccess(res, data, "Requirement updated")
  } catch (err) { next(err) }
}

export const handleRemoveDocumentTypeFromMerchantType: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { requirementId } = req.params as { requirementId: string }

    const data = await removeDocumentTypeFromMerchantType(requirementId, adminUser.id, adminScope)
    return sendSuccess(res, data, "Requirement removed")
  } catch (err) { next(err) }
}

export const handleGetRequirementsForCountryAndMerchantType: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    const { countryId, merchantTypeId } = req.query as { countryId?: string; merchantTypeId?: string }

    if (!countryId?.trim())    throw new ApiError(400, "countryId is required", "MISSING_FIELDS")
    if (!merchantTypeId?.trim()) throw new ApiError(400, "merchantTypeId is required", "MISSING_FIELDS")

    const data = await getRequirementsForCountryAndMerchantType(countryId, merchantTypeId, adminScope)
    return sendSuccess(res, data, "Requirements fetched")
  } catch (err) { next(err) }
}
