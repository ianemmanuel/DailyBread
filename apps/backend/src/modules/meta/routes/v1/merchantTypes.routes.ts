import { Router } from "express"
import {
  getOnboardingMerchantTypes,

} from "../../controllers/merchantTypes"

const merchantTypeRouter: Router = Router()

//* /api/meta/v1/merchant-types
merchantTypeRouter.get("/", getOnboardingMerchantTypes)


export default merchantTypeRouter