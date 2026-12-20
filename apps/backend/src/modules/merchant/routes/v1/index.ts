import { Request, Response, Router } from "express"
import applicationRouter from './merchant.application.routes'
import documentRouter from './merchant.documents.routes'
import accountDocumentRouter from './merchant.accountDocuments.routes'
import outletRouter from "./merchant.outlet.routes"
import payoutRouter from "./merchant.payout.routes"
import profileRouter from "./merchant.profile.routes"
import discountRouter from './merchant.discount.routes'
import authRouter from "../merchant.auth.routes"
import { requireMerchantState, NON_BANNED_STATES, requireMerchantPermission, requireReadOrManage, memberOutletFilter, requireAllOutlets } from "../../middlewares"
import { createMealsMerchantRouter, createMealsAvailabilityRouter } from "@/modules/meals"
import { getMerchantOfferSource } from "../../services/merchant.discount.service"

const v1Router: Router = Router()

// Session must stay reachable even for a banned merchant, so it's
// mounted before the ban gate below, not after.
v1Router.use('/auth', authRouter)

// Every other merchant route requires a non-banned identity. Beyond
// that, state-appropriateness for application/document mutations is
// already enforced at the service layer (ensureApplicationEditable).
v1Router.use(requireMerchantState(...NON_BANNED_STATES))

v1Router.use('/application', applicationRouter)
v1Router.use('/documents', documentRouter)
/*
 * Role gates (merchant PLAN 1.3; the Go backend's table, access/permissions.ts).
 * /application and /documents are the applicant's own and take none; the
 * outlet routes gate per route, with the member's outlet scope.
 */
v1Router.use('/account-documents', requireMerchantPermission("documents.manage"), accountDocumentRouter)
v1Router.use('/outlets',outletRouter)
v1Router.use('/payouts', requireMerchantPermission("finance.manage"), payoutRouter)
v1Router.use('/profile', requireReadOrManage("merchant.profile.read", "merchant.profile.manage"), profileRouter)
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
    endpoints: {
      applications: {
        GET: '/applications',
        POST: '/applications',
        submit: 'POST /applications/submit'
      },
      documents: {
        POST: '/documents',
        DELETE: '/documents/:id'
      },
      outlets: {
        GET: '/outlets',
        POST: '/outlets'
      }
    }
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