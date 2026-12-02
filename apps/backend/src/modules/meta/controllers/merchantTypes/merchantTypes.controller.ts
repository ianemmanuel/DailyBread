import { Request, Response, NextFunction } from "express"
import { prisma, GeoStatus, MerchantTypeStatus } from "@repo/db"
import { sendSuccess } from "@/helpers/api-response/response"
import { getMerchantUser } from "@/helpers/auth/merchantAuth"


/**
 * GET /api/v1/meta/onboarding/merchant-types?countryId=xxx
 *
 * Returns merchant types:
 * - ACTIVE
 * - Enabled for the selected country
 */
export const getOnboardingMerchantTypes = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {

    await getMerchantUser(req)

    const { countryId } = req.query

    if (!countryId || typeof countryId !== "string") {
      return sendSuccess(res, { merchantTypes: [] })
    }

    const merchantTypes = await prisma.merchantTypeCountry.findMany({
      where: {
        countryId,
        status: GeoStatus.ACTIVE,
        merchantType: {
          status: MerchantTypeStatus.ACTIVE,
          deletedAt: null,
        },
      },
      select: {
        merchantType: {
          select: {
            id: true,
            name: true,
            description: true,
          },
        },
      },
      orderBy: {
        merchantType: {
          name: "asc",
        },
      },
    })

    return sendSuccess(res, {
      merchantTypes: merchantTypes.map((v) => v.merchantType),
    })
  } catch (err) {
    next(err)
  }
}
