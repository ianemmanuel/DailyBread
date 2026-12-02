import { Router } from "express"
import { getMerchantSession } from "../controllers/merchant.session.controller"

const authRouter: Router = Router()

//* GET /api/merchants/v1/auth/session
authRouter.get("/session", getMerchantSession)

export default authRouter