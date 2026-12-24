import { Request, Response, Router } from "express"
import payoutRouter from "./merchant.payout.routes"
import discountRouter from './merchant.discount.routes'
import { requireMerchantState, NON_BANNED_STATES, requireMerchantPermission, requireReadOrManage, memberOutletFilter, requireAllOutlets } from "../../middlewares"
import { createMealsMerchantRouter, createMealsAvailabilityRouter } from "@/modules/meals"
import { getMerchantOfferSource } from "../../services/merchant.discount.service"

const v1Router: Router = Router()

// Every merchant route requires a non-banned identity (the session, which a
// banned one may still read, is the Go backend's). Beyond that, each service enforces what its state allows.
v1Router.use(requireMerchantState(...NON_BANNED_STATES))

//* /application* and /outlet-applications* are the Go backend's (merchant PLAN Part 2), and so are
//* /documents, /account-documents and an outlet's documents and inspections (Part 3), routed by the gateway.
/*
 * Role gates (merchant PLAN 1.3; the Go backend's table, access/permissions.ts).
 * /outlets and /operating-hours are the Go backend's (Part 4).
 */
v1Router.use('/payouts', requireMerchantPermission("finance.manage"), payoutRouter)
//* /profile (the merchant's public profile: read, save, media, publish, food tags) is the
//* Go backend's (merchant PLAN 1.7), routed there by the gateway.
/*
 * The menu API is owned by the meals module; the merchant module keeps what is
 * genuinely its own at this mount: the ACTIVE authoring gate (a merchant builds
 * their menu while banking is still being verified — authoring, not go-live),
 * and its offer preview, composed onto every dish response. Offers stay a
 * merchant concern until pricing (Phase 6) settles their home.
 */
//* 86-ing is not a menu edit: its own, narrower permission (OUTLET_MANAGER has it), mounted first.
v1Router.use('/menu', requireMerchantState("ACTIVE"), createMealsAvailabilityRouter({
  gate      : requireMerchantPermission("listings.availability.manage"),
  outletIds : memberOutletFilter,
  allOutlets: requireAllOutlets,
}))
v1Router.use('/menu', requireMerchantState("ACTIVE"), requireReadOrManage("outlets.read", "menu.manage"), createMealsMerchantRouter({ offerPreview: getMerchantOfferSource }))
//* Merchant-funded offers. Authoring tier, like the menu.
v1Router.use('/discounts', requireMerchantPermission("discounts.manage"), discountRouter)

// Merchant module info endpoint (optional)
v1Router.get('/', (req: Request, res: Response) => {
  res.json({
    module: 'merchant',
    version: 'v1',
  })
})

// V1 merchant health check
v1Router.get('/health', (req: Request, res: Response) => {
  res.json({
    module: 'merchant',
    version: 'v1',
    status: 'healthy',
    timestamp: new Date().toISOString()
  })
})

export default v1Router