import { Request, Response, Router } from "express"
import countryRouter from './countries.routes'
import merchantTypeRouter from "./merchantTypes.routes"

const v1Router: Router = Router()


v1Router.use('/countries', countryRouter)
v1Router.use('/merchant-types', merchantTypeRouter)

export default v1Router