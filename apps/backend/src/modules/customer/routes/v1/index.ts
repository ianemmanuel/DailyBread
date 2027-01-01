import { Router } from "express"
import marketingRoutes from "./customer.marketing.routes"

/*
 * /customer/v1: what is left of it here, with no identity at all. Everything that
 * knows a customer, and all they browse and are quoted, is the Go backend's, routed
 * there by the gateway.
 */
const v1Router: Router = Router()

v1Router.use(marketingRoutes)

export default v1Router
