import { Router }       from "express"
import adminWebhookRoutes    from "./admin/admin.clerk.webhook.routes"

const router: Router = Router()

/*
 * Clerk webhook sub-routes. Mounted at /webhooks/clerk in bootstrap/app.ts.
 *
 * /webhooks/clerk/admin  ← Admin Clerk app (moves to the Go backend with 8F)
 *
 * The merchant and customer webhooks are served by the Go backend since the
 * 8E cutover (Go ADR-0002 §5): the local gateway routes them to Go, and their
 * Express code was deleted. Nothing new is added here.
 */
router.use("/admin",    adminWebhookRoutes)

export default router