import { Request, Response, NextFunction } from "express"
import { getMerchantUser, getMerchantApplication } from "@/helpers/auth/merchantAuth"
import { sendSuccess } from "@/helpers/api-response/response"
import {
  getApplication,
  createApplication,
  updateApplication,
  previewApplication,
  submitApplication,
  changeApplicationScope,
} from "../services/merchant.application.service"
import {
  createApplicationSchema,
  updateApplicationSchema,
  changeApplicationScopeSchema,
} from "../schemas/merchant.application.schema"

//* GET merchant application (full, with country/merchantType/documents)

export const handleGetApplication = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const merchantUser = await getMerchantUser(req)
    const application = await getApplication(merchantUser.id)
    return sendSuccess(res, application, "Application fetched successfully")
  } catch (err) { next(err) }
}

//* CREATE merchant application (draft)

export const handleCreateApplication = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const merchantUser = await getMerchantUser(req)
    const input = createApplicationSchema.parse(req.body)
    const { application, created } = await createApplication(merchantUser, input)

    return sendSuccess(
      res,
      application,
      created ? "Application started" : "Application already exists",
      created ? 201 : 200,
    )
  } catch (err) { next(err) }
}

//* UPDATE merchant application (partial — one form page at a time)

export const handleUpdateApplication = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { application } = await getMerchantApplication(req)
    const input = updateApplicationSchema.parse(req.body)
    const updated = await updateApplication(application, input)

    return sendSuccess(res, updated, "Application updated successfully")
  } catch (err) { next(err) }
}

//* CHANGE country / merchant type — separate, deliberate, DRAFT-only action

export const handleChangeApplicationScope = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { application } = await getMerchantApplication(req)
    const input = changeApplicationScopeSchema.parse(req.body)
    const { application: updated, documentsCleared } = await changeApplicationScope(application, input)

    return sendSuccess(
      res,
      updated,
      documentsCleared
        ? "Application scope updated — previously uploaded documents were cleared"
        : "Application scope updated",
    )
  } catch (err) { next(err) }
}

//* PREVIEW merchant application (review page) — operates on "my
//* application", no :id needed since a merchant only ever has one.
export const handlePreviewApplication = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { application } = await getMerchantApplication(req)
    const preview = await previewApplication(application.id)
    return sendSuccess(res, preview, "Preview fetched successfully")
  } catch (err) { next(err) }
}

//* SUBMIT merchant application
export const handleSubmitApplication = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { merchantUser, application } = await getMerchantApplication(req)
    // Roadmap Phase 2 (CLAUDE.md) — optional today; merchant-dashboard
    // sending it is a separate, later piece of work.
    const { termsVersion } = req.body as { termsVersion?: string }
    const updated = await submitApplication(merchantUser, application, termsVersion)
    return sendSuccess(res, { id: updated.id, status: updated.status }, "Application submitted successfully")
  } catch (err) { next(err) }
}