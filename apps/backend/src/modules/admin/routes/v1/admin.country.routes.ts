
import { Router } from "express"
import { AdminPermissions } from "@repo/types/enums"
import { requirePermission } from "@/modules/admin/middleware"
import {
    handleListCities,
    handleGetCountryMerchantSnapshot,
    handleGetMerchantOnboardingLeaderboard,
    handleGetCityOutletLeaderboard,
} from "../../controllers/admin.country.controller"
import { handleCreateCity } from "../../controllers/admin.city.controller"
import {
    handleListMerchantTypesForCountry,
    handleAssignMerchantTypeToCountry,
    handleRemoveMerchantTypeFromCountry,
} from "../../controllers/admin.merchantType.controller"


const countryRouter: Router = Router()

const READ   = requirePermission(AdminPermissions.SETTINGS_GEOGRAPHY_READ)
const WRITE  = requirePermission(AdminPermissions.SETTINGS_GEOGRAPHY_WRITE)


// GET / and GET /:countryRef (the country list and detail) are the Go
// backend's since geography slice 3, and the seven country writes (PATCH
// /:countryRef/activate, deactivate, [not-]ready-for-merchants,
// [not-]ready-for-customers, inspection-policy) since slice 4: the gateway
// sends it exactly those. The routes below stay here.
countryRouter.get("/insights/onboarding", READ, handleGetMerchantOnboardingLeaderboard)
countryRouter.get ("/:countryRef/cities", READ, handleListCities)
countryRouter.get ("/:countryRef/cities/leaderboard", READ, handleGetCityOutletLeaderboard)
countryRouter.post ("/:countryRef/cities", WRITE, handleCreateCity)
countryRouter.get("/:countryRef/merchants", READ, handleGetCountryMerchantSnapshot)

// Merchant types available in this country (MerchantTypeCountry) — :countryRef
// is UUID-or-slug, resolved in admin.merchantType.service.ts, same convention
// as every other :countryRef route on this router.
countryRouter.get("/:countryRef/merchant-types", READ, handleListMerchantTypesForCountry)
countryRouter.post("/:countryRef/merchant-types", WRITE, handleAssignMerchantTypeToCountry)
countryRouter.delete("/:countryRef/merchant-types/:merchantTypeId", WRITE, handleRemoveMerchantTypeFromCountry)

export default countryRouter