import type { NextRequest } from "next/server"
import type { CustomerAccount } from "@repo/types/customer-app"

import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/proxy"

/*
 * PATCH /api/account/profile — the customer's own names and phone.
 *
 * Whose they are comes from the token, never from here. Field by field, never a
 * spread: JSON.stringify drops what was not sent, and the backend leaves what it
 * is not sent alone.
 */
export async function PATCH(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>

  return proxyBackendCall(() =>
    backendFetch<CustomerAccount>("/api/customer/v1/me", {
      method: "PATCH",
      body  : JSON.stringify({
        firstName        : body.firstName,
        lastName         : body.lastName,
        phone            : body.phone,
        expectedUpdatedAt: body.expectedUpdatedAt,
      }),
    }),
  )
}
