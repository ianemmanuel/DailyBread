import { Router } from "express"
import {
  handleListCities,
  handleGetCityCoverage,
  handleGetOutletPlacement,
} from "../../controllers/merchant.city.controller"

const cityRouter: Router = Router()

//* /merchant/v1/cities — read-only geography reference for the outlet create form
cityRouter.get("/", handleListCities)

//* Operational geography for the location picker. Both are scoped to the
//* merchant's own country and to ACTIVE cities inside the service.
cityRouter.get("/:cityId/coverage",  handleGetCityCoverage)
cityRouter.get("/:cityId/placement", handleGetOutletPlacement)

export default cityRouter
