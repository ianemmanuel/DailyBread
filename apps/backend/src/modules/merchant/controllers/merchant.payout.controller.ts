import { Request, Response, NextFunction } from "express"
import { getMerchantAccount } from "@/helpers/auth/merchantAuth"
import { ApiError } from "@/middleware/error"
import { sendSuccess } from "@/helpers/api-response/response"
import {
  addPayoutAccount,
  removePayoutAccount,
  setDefaultPayoutAccount,
  listPayoutAccounts,
  getPayoutAccount,
  getAvailablePayoutMethods,
  listSupportedBanks,
  getMerchantPayoutVerificationRequirement,
  presignMerchantPayoutProof,
} from "../services/merchant.payout.service"
import type { AddPayoutAccountRequest, idParam } from "@repo/types/backend"


//* GET available payout methods for the merchant's country
export const handleGetAvailablePayoutMethods = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)

    const methods = await getAvailablePayoutMethods(auth.merchantAccount.id)
    return sendSuccess(res, methods, "Available payout methods fetched")
  } catch (err) { next(err) }
}


//* GET how this merchant's country verifies bank payout accounts, and (in
//* MANUAL mode) which proof document to upload. Drives which variant of the
//* payout form the merchant app renders.
export const handleGetPayoutVerificationRequirement = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)

    const requirement = await getMerchantPayoutVerificationRequirement(auth.merchantAccount.id)
    return sendSuccess(res, requirement, "Payout verification requirement fetched")
  } catch (err) { next(err) }
}


//* POST presign an upload for a payout proof document (MANUAL mode only)
export const handlePresignPayoutProof = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)
    // The merchant app's shared PresignUploadRequest sends `fileType`; some
    // callers send `mimeType`. Accept either, same as every other presign
    // controller in this module.
    const { countryPaymentMethodId, documentTypeId, fileName, mimeType, fileType } = req.body ?? {}
    const resolvedType = mimeType || fileType

    if (typeof countryPaymentMethodId !== "string" || typeof documentTypeId !== "string" || typeof fileName !== "string" || typeof resolvedType !== "string") {
      throw new ApiError(400, "countryPaymentMethodId, documentTypeId, fileName and fileType are required", "MISSING_FIELDS")
    }

    const result = await presignMerchantPayoutProof(auth.merchantAccount.id, {
      countryPaymentMethodId, documentTypeId, fileName, mimeType: resolvedType,
    })
    return sendSuccess(res, result, "Upload URL generated")
  } catch (err) { next(err) }
}


//* GET the supported bank list for the merchant's own country/provider (Merchant 1E)
export const handleListSupportedBanks = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)
    // The bank directory is PAYMENT_METHOD-routed (it comes from the payout
    // provider), so the method the merchant is adding an account for is
    // required routing context — never guessed.
    const methodId = req.query.methodId
    if (typeof methodId !== "string" || !methodId.trim()) {
      throw new ApiError(400, "methodId is required", "MISSING_FIELDS")
    }

    const result = await listSupportedBanks(auth.merchantAccount.id, methodId)
    return sendSuccess(res, result, "Supported banks fetched")
  } catch (err) { next(err) }
}


//* GET all payout accounts for the merchant
export const handleListPayoutAccounts = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)

    const accounts = await listPayoutAccounts(auth.merchantAccount.id)
    return sendSuccess(res, accounts, "Payout accounts fetched")
  } catch (err) { next(err) }
}


//* GET a single payout account
export const handleGetPayoutAccount = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)

    const { id } = req.params as idParam
    const account = await getPayoutAccount(auth.merchantAccount.id, id)
    return sendSuccess(res, account, "Payout account fetched")
  } catch (err) { next(err) }
}


//* ADD a payout account
export const handleAddPayoutAccount = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)

    const {
      countryPaymentMethodId, accountHolderName,
      mobileNetwork, mobileNumber,
      bankName, branchName, bankCode, branchCode, accountNumber, swiftCode, iban, routingNumber,
      paypalEmail, stripeAccountId, proofDocument,
    } = req.body

    if (!countryPaymentMethodId || !accountHolderName) {
      throw new ApiError(400, "countryPaymentMethodId and accountHolderName are required", "MISSING_FIELDS")
    }

    const input: AddPayoutAccountRequest = {
      countryPaymentMethodId, accountHolderName,
      mobileNetwork, mobileNumber,
      bankName, branchName, bankCode, branchCode, accountNumber, swiftCode, iban, routingNumber,
      paypalEmail, stripeAccountId,
      // MANUAL-verification countries send proof of bank-account
      // ownership alongside the account. The service validates it against
      // the country's requirement and rejects it outright in a PROVIDER
      // country — the two paths never mix.
      proofDocument,
    }

    const account = await addPayoutAccount(auth.merchantAccount.id, input)
    return sendSuccess(res, account, "Payout account added successfully", 201)
  } catch (err) { next(err) }
}


//* SET default payout account
export const handleSetDefaultPayoutAccount = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)

    const { id } = req.params as idParam
    const result = await setDefaultPayoutAccount(auth.merchantAccount.id, id)
    return sendSuccess(res, result, "Default payout account updated")
  } catch (err) { next(err) }
}


//* REMOVE a payout account
export const handleRemovePayoutAccount = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)

    const { id } = req.params as idParam
    const result = await removePayoutAccount(auth.merchantAccount.id, id)
    return sendSuccess(res, result, "Payout account removed")
  } catch (err) { next(err) }
}