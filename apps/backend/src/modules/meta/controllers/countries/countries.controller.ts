import { Request, Response, NextFunction } from "express"
import { prisma, GeoStatus, MerchantTypeStatus } from "@repo/db"
import { sendSuccess } from "@/helpers/api-response/response"
import { getMerchantUser } from "@/helpers/auth/merchantAuth"

/**
 * GET /api/v1/meta/onboarding/countries
 *
 * Returns only countries:
 * - ACTIVE
 * - That have at least one ACTIVE merchant type
 */
export const getOnboardingCountries = async (
  req: Request,
  res: Response, 
  next: NextFunction
) => {
  try {

    await getMerchantUser(req)

    const countries = await prisma.country.findMany({
      where: {
        status: GeoStatus.ACTIVE,
        merchantTypes: {
          some: {
            status: GeoStatus.ACTIVE,
            merchantType: {
              status: MerchantTypeStatus.ACTIVE,
              deletedAt: null,
            },
          },
        },
      },
      select: {
        id: true,
        name: true,
        code: true,
        currency: true,
        phoneCode: true,
        currencySymbol: true,
      },
      orderBy: { name: "asc" },
    })

    return sendSuccess(res, { countries })
  } catch (err) {
    next(err)
  }
}

