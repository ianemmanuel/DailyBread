import { verifyCustomerToken } from "./verifyCustomerToken"
import { loadCustomerContext } from "./loadCustomerContext"

export { verifyCustomerToken } from "./verifyCustomerToken"
export { loadCustomerContext } from "./loadCustomerContext"

/*
 * The REQUIRED customer chain — identity, then the account row.
 *
 *   router.use("/addresses", ...customerAuthChain, addressRouter)
 */
export const customerAuthChain = [
  verifyCustomerToken,
  loadCustomerContext,
] as const
