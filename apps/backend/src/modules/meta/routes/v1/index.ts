import { Request, Response, Router } from "express"
import merchantTypeRouter from "./merchantTypes.routes"

const v1Router: Router = Router()


// GET /countries (the onboarding country list) is the Go backend's since
// geography slice 3.
v1Router.use('/merchant-types', merchantTypeRouter)

export default v1Router