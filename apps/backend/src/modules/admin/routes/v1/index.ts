import { Router } from "express"
import authRouter from "./admin.auth.routes"
import merchantsRouter from "./admin.merchant.routes"
import customersRouter from "./admin.customer.routes"
import countriesRouter from "./admin.country.routes"
import kpiRouter from "./admin.kpi.routes"
import merchantTypesRouter from "./admin.merchantType.routes"
import auditRouter from "./admin.audit.routes"
import notificationsRouter from "./admin.notification.routes"
import paymentMethodsRouter from "./admin.paymentMethod.routes"
import financeRouter from "./admin.finance.routes"
import { financeAdminRouter } from "@/modules/finance"
import { taxAdminRouter } from "@/modules/tax"
import { marketingAdminRouter } from "@/modules/marketing"

/*
 * The /admin/v1 mount table — declared as DATA so the route-manifest test
 * (routes/v1/route-manifest.test.ts) walks exactly what ships. Order matters
 * and is preserved: the first matching mount wins.
 */
export const ADMIN_V1_MOUNTS: ReadonlyArray<readonly [path: string, router: Router]> = [

  ["/auth", authRouter],
  ["/merchants", merchantsRouter],
  ["/customers", customersRouter],
  ["/countries", countriesRouter],
  ["/merchant-types", merchantTypesRouter],
  ["/audit", auditRouter],
  ["/notifications", notificationsRouter],
  ["/payment-methods", paymentMethodsRouter],
// Two routers share the /finance mount, deliberately: `financeRouter`
// (admin.finance.*) holds the pre-existing revenue-reporting lookups
// (/finance/outlets, /finance/cities); `financeAdminRouter` (the new
// Finance module) owns platform financial configuration
// (/finance/providers, /finance/currencies). Non-overlapping paths. They
// converge into the Finance module in a later phase.
  ["/finance", financeRouter],
  ["/finance", financeAdminRouter],
//* Consumption tax — its own module, not nested under finance.
  ["/tax", taxAdminRouter],
/*
 * Storefront merchandising — its own module, mounted here so it inherits the
 * full adminAuthChain (token -> user -> active -> permissions -> scope) that
 * adminRouter applies before `/v1`, exactly like tax and finance.
 */
  ["/marketing", marketingAdminRouter],
  ["/kpis", kpiRouter],
]

const v1Router: Router = Router()
for (const [path, router] of ADMIN_V1_MOUNTS) v1Router.use(path, router)

export default v1Router