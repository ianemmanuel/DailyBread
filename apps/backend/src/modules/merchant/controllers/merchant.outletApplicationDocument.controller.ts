import { RequestHandler } from "express"
import { getMerchantAccount } from "@/helpers/auth/merchantAuth"
import { ApiError } from "@/errors/ApiError"
import { sendSuccess } from "@/helpers/api-response/response"
import {
  presignOutletApplicationDocument,
  upsertOutletApplicationDocument,
  deleteOutletApplicationDocument,
  getOutletApplicationDocumentUrl,
} from "../services/merchant.outletApplicationDocument.service"

export const handlePresignOutletApplicationDocument: RequestHandler = async (req, res, next) => {
  try {
    const { merchantAccount } = await getMerchantAccount(req)
    const { applicationId } = req.params as { applicationId: string }
    const { fileName, mimeType, fileType, documentTypeId } = req.body
    const type = mimeType || fileType
    if (!fileName || !type || !documentTypeId) {
      throw new ApiError(400, "fileName, fileType, and documentTypeId are required", "MISSING_FIELDS")
    }
    const result = await presignOutletApplicationDocument(merchantAccount.id, applicationId, { fileName, mimeType: type, documentTypeId })
    return sendSuccess(res, result, "Upload URL generated")
  } catch (err) { next(err) }
}

export const handleUpsertOutletApplicationDocument: RequestHandler = async (req, res, next) => {
  try {
    const { merchantAccount } = await getMerchantAccount(req)
    const { applicationId } = req.params as { applicationId: string }
    const { documentTypeId, storageKey, documentName, fileSize, mimeType, documentNumber, issueDate, expiryDate } = req.body
    if (!documentTypeId || !storageKey) throw new ApiError(400, "documentTypeId and storageKey are required", "MISSING_FIELDS")
    const doc = await upsertOutletApplicationDocument(merchantAccount.id, applicationId, {
      documentTypeId, storageKey, documentName, fileSize, mimeType, documentNumber, issueDate, expiryDate,
    })
    return sendSuccess(res, doc, doc.replaced ? "Document replaced successfully" : "Document uploaded successfully", doc.replaced ? 200 : 201)
  } catch (err) { next(err) }
}

export const handleDeleteOutletApplicationDocument: RequestHandler = async (req, res, next) => {
  try {
    const { merchantAccount } = await getMerchantAccount(req)
    const { applicationId, documentId } = req.params as { applicationId: string; documentId: string }
    await deleteOutletApplicationDocument(merchantAccount.id, applicationId, documentId)
    return sendSuccess(res, null, "Document deleted successfully")
  } catch (err) { next(err) }
}

export const handlePreviewOutletApplicationDocument: RequestHandler = async (req, res, next) => {
  try {
    const { merchantAccount } = await getMerchantAccount(req)
    const { applicationId, documentId } = req.params as { applicationId: string; documentId: string }
    return sendSuccess(res, await getOutletApplicationDocumentUrl(merchantAccount.id, applicationId, documentId), "Preview URL generated")
  } catch (err) { next(err) }
}
