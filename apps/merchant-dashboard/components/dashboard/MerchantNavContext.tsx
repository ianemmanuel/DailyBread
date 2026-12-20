"use client"

import { createContext, useContext } from "react"

/*
 * Carries what the client sidebar needs from the server-resolved session
 * ((dashboard)/layout.tsx, one getMerchantSession per request): the
 * selling-ready flag (from the authoritative getMerchantGoLiveStatus) and who
 * is signed in. No nav component fetches the session itself.
 */
export interface MerchantIdentity {
  businessName: string | null
  email       : string | null
}

const MerchantNavContext = createContext<{
  sellingReady: boolean
  identity    : MerchantIdentity
  /** The member's permission codes; undefined = not known (every link shown), null = none. */
  permissions : readonly string[] | null | undefined
}>({
  sellingReady: false,
  identity    : { businessName: null, email: null },
  permissions : undefined,
})

export function MerchantNavProvider({
  sellingReady,
  identity,
  permissions,
  children,
}: {
  sellingReady: boolean
  identity    : MerchantIdentity
  permissions?: readonly string[] | null
  children    : React.ReactNode
}) {
  return <MerchantNavContext.Provider value={{ sellingReady, identity, permissions }}>{children}</MerchantNavContext.Provider>
}

export function useMerchantNav() {
  return useContext(MerchantNavContext)
}
