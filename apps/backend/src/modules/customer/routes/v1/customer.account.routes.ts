import { Router } from "express"
import { customerAuthChain } from "../../middlewares"
import {
  handleListAddresses,
  handleCreateAddress,
  handleUpdateAddress,
  handleSetDefaultAddress,
  handleDeleteAddress,
  handleSelectMarket,
} from "../../controllers/customer.account.controller"

/*
 * SIGNED IN. The customer's address book and chosen markets. Who they are (the
 * session and /me) is the Go backend's.
 *
 * The REQUIRED chain, unlike the discovery routes: this is the customer's own
 * data, so there is no anonymous reading of it.
 */
const accountRouter: Router = Router()

accountRouter.use(...customerAuthChain)

accountRouter.get ("/addresses", handleListAddresses)
accountRouter.post("/addresses", handleCreateAddress)
//* Registered before /addresses/:addressId so the literal segment wins — the
//* same ordering rule /outlets/cities and /menu/items/order needed.
accountRouter.patch ("/addresses/:addressId/default", handleSetDefaultAddress)
accountRouter.put   ("/addresses/:addressId",         handleUpdateAddress)
accountRouter.delete("/addresses/:addressId",         handleDeleteAddress)

//* "Your cities". Records that the customer chose a city (and, only when
//* asked, makes it the default city signing in lands on). Idempotent: PUT.
accountRouter.put("/markets/:slug", handleSelectMarket)

export default accountRouter
