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

const MerchantNavContext = createContext<{ sellingReady: boolean; identity: MerchantIdentity }>({
  sellingReady: false,
  identity    : { businessName: null, email: null },
})

export function MerchantNavProvider({
  sellingReady,
  identity,
  children,
}: {
  sellingReady: boolean
  identity    : MerchantIdentity
  children    : React.ReactNode
}) {
  return <MerchantNavContext.Provider value={{ sellingReady, identity }}>{children}</MerchantNavContext.Provider>
}

export function useMerchantNav() {
  return useContext(MerchantNavContext)
}
