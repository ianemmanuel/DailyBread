import { Router } from 'express'
import merchantRoutes from '../modules/merchant/routes'
import metaRoutes from '@/modules/meta/routes'
import { merchantAuthChain } from '@/modules/merchant/middlewares'
import adminRoutes from '../modules/admin/routes'
import { customerRouter } from '@/modules/customer'
const router: Router = Router()


// merchantAuthChain (verifyMerchantToken + loadMerchantContext) is the sole
// merchant auth path — it already asserts app === "merchant" internally,
// making requireApp("merchant") redundant here, and it resolves
// req.merchant (incl. isDeleted/isActive/isBanned) so every merchant route
// sees current DB state on every request, not just identity.
router.use(
  '/merchant',
  ...merchantAuthChain,
  merchantRoutes
)
// /meta is merchant-app-scoped (onboarding country/merchant-type lookups)
// and its controllers call getMerchantUser(req), which now resolves off
// req.merchant — so it needs the same chain as /merchant, not the old
// clerkAuthMiddleware+requireApp pair.
router.use(
  '/meta',
  ...merchantAuthChain,
  metaRoutes
)
router.use("/admin", adminRoutes)

// The customer module applies its own auth per sub-router rather than one chain
// here, because most of it is deliberately PUBLIC — browsing, storefronts and
// cart pricing all work signed-out, and only the account half requires an
// identity. Mounting a required chain at this level and exempting routes below
// it is the shape that eventually leaks.
router.use('/customer', customerRouter)


router.get('/', (req, res) => {
  res.json({
    service: 'backend-service',
    description: 'DinnerPlate Backend API',
    versions: ['v1'],
    modules: {
      merchant: '/merchants',
      admin: '/admin',
      customer: '/customers'
    },
    health: '/health',
    info: '/info'
  })
})

//* Real liveness/readiness checks live at /health and /ready
//* (see src/routes/health.ts, mounted directly on the app — not
//* nested under /api). Removed the old /health here to avoid two
//* endpoints named /health with different meanings.

//* Service info
router.get('/info', (req, res) => {
  res.json({
    service: 'backend-service',
    version: '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString()
  })
})

export default router