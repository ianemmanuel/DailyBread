import { RequestHandler } from "express"
import type { MerchantRequest } from "@repo/types/backend"
import { sendSuccess } from "@/helpers/api-response/response"
import { buildMerchantSessionResponse } from "../services/merchant.session.service"
import { getMerchantGoLiveStatus } from "../services/merchant.profile.service"

/*
 * GET /api/merchants/v1/auth/session
 * Returns the merchant's current lifecycle state. Lifecycle data is already
 * loaded by merchantAuthChain (zero DB); for an ACTIVE merchant we additionally
 * attach the authoritative selling-readiness result so the dashboard can
 * render it without a second round-trip — same "one extra awaited call in
 * the controller, kept out of the pure session transform" pattern the admin
 * module uses for hasOpenComplianceIssues.
 */
export const getMerchantSession: RequestHandler = async (req, res, next) => {
  try {
    const { merchant } = req as unknown as MerchantRequest
    const session = buildMerchantSessionResponse(merchant)

    if (merchant.state === "ACTIVE" && merchant.account) {
      session.goLiveStatus = await getMerchantGoLiveStatus(merchant.account.id)
    }

    return sendSuccess(res, session, "Session fetched")
  } catch (err) { next(err) }
}
